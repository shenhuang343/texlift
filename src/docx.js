import { decodeText, pack, readDocx } from './archive.js';
import { context, makeReview, resolve } from './review.js';
import { displayEquation } from './office-math.js';
import { findMath } from './delimiters.js';
import { elements, isWord, M, W, parseXML, serialize, wordChild } from './xml.js';

const XML = 'http://www.w3.org/XML/1998/namespace';
const excluded = new Set([
  'ins',
  'del',
  'moveTo',
  'moveFrom',
  'sdt',
  'fldSimple',
  'hyperlink',
  'txbxContent',
]);
const mainParents = new Set(['body', 'hdr', 'ftr', 'footnote', 'endnote', 'tc']);
const codeStyle = /(?:sourcecode|code|verbatim|preformatted|htmlpre|代码)/i;
const value = (el) => el?.getAttributeNS(W, 'val') || '';

function eligible(p) {
  if (codeStyle.test(value(wordChild(wordChild(p, 'pPr'), 'pStyle')))) return false;
  if (!mainParents.has(p.parentNode.localName)) return false;
  for (let node = p.parentNode; node?.nodeType === 1; node = node.parentNode) {
    if (node.namespaceURI !== W || excluded.has(node.localName)) return false;
  }
  return true;
}

// A run is atomic unless every child is safe to split and reproduce.
function readRun(run, start) {
  if (!isWord(run, 'r')) return null;
  const props = wordChild(run, 'rPr');
  if (
    props &&
    (wordChild(props, 'vanish') ||
      wordChild(props, 'webHidden') ||
      wordChild(props, 'rPrChange') ||
      codeStyle.test(value(wordChild(props, 'rStyle'))))
  )
    return null;
  let text = '';
  const pieces = [];
  for (const child of elements(run)) {
    if (isWord(child, 'rPr')) continue;
    let str;
    if (isWord(child, 't')) str = child.textContent;
    else if (isWord(child, 'tab')) str = '\t';
    else if (
      isWord(child, 'cr') ||
      (isWord(child, 'br') && ['', 'textWrapping'].includes(child.getAttributeNS(W, 'type') || ''))
    )
      str = '\n';
    else return null;
    pieces.push({ child, start: start + text.length, text: str });
    text += str;
  }
  return { el: run, props, pieces, start, end: start + text.length, text };
}

function paragraphIslands(p, fields) {
  const groups = [];
  const allowed = eligible(p);
  let current;
  for (const child of elements(p)) {
    if (isWord(child, 'pPr') || isWord(child, 'proofErr')) continue;
    const markers = child.getElementsByTagNameNS(W, 'fldChar');
    if (markers.length) {
      for (const mark of Array.from(markers)) {
        const kind = mark.getAttributeNS(W, 'fldCharType');
        if (kind === 'begin') fields.depth++;
        if (kind === 'end') fields.depth = Math.max(0, fields.depth - 1);
      }
      current = null;
      continue;
    }
    const run = allowed && fields.depth === 0 && readRun(child, current?.text.length || 0);
    if (!run) {
      current = null;
      continue;
    }
    if (!current) {
      current = { text: '', runs: [] };
      groups.push(current);
    }
    current.runs.push(run);
    current.text += run.text;
  }
  return groups;
}

// Only join isolated display fences in plain, adjacent paragraphs. Never move
// bookmarks, fields, revisions, list numbering, section boundaries, or images.
function plainBlock(p, groups) {
  if (groups.length !== 1) return false;
  if (elements(p).some((el) => !isWord(el, 'pPr') && !isWord(el, 'r'))) return false;
  if (groups[0].runs.length !== elements(p).filter((el) => isWord(el, 'r')).length) return false;
  const props = wordChild(p, 'pPr');
  return (
    !props ||
    elements(props).every(
      (pr) =>
        ['spacing', 'ind', 'jc', 'rPr', 'widowControl', 'contextualSpacing'].includes(
          pr.localName,
        ) ||
        (isWord(pr, 'pStyle') && ['Normal', 'BodyText', 'TextBody'].includes(value(pr))),
    )
  );
}

function nextElement(node) {
  do {
    node = node.nextSibling;
  } while (node && node.nodeType !== 1);
  return node;
}

function displayBlock(paragraphs, start) {
  const first = paragraphs[start];
  const open = first.groups[0]?.text.trim();
  if (open !== '$$' && open !== '\\[') return null;
  if (!plainBlock(first.p, first.groups)) return null;
  const close = open === '$$' ? '$$' : '\\]';
  const lines = [];
  for (let i = start + 1; i < Math.min(start + 66, paragraphs.length); i++) {
    const { p, groups } = paragraphs[i];
    if (nextElement(paragraphs[i - 1].p) !== p || !plainBlock(p, groups)) break;
    const line = groups[0].text;
    if (line.trim() === close) {
      const latex = lines.join('\n').trim();
      if (!latex) return null;
      return { last: i, span: { display: true, latex, raw: [open, ...lines, close].join('\n') } };
    }
    if (line.includes(open) || line.includes(close)) break;
    lines.push(line);
  }
  return null;
}

function copySlice(run, from, to) {
  const clone = run.el.cloneNode(false);
  if (run.props) clone.appendChild(run.props.cloneNode(true));
  for (const part of run.pieces) {
    const lo = Math.max(0, from - part.start);
    const hi = Math.min(part.text.length, to - part.start);
    if (lo >= hi) continue;
    const piece = part.child.cloneNode(true);
    if (isWord(piece, 't')) {
      piece.textContent = part.text.slice(lo, hi);
      if (/^\s|\s$/u.test(piece.textContent)) piece.setAttributeNS(XML, 'xml:space', 'preserve');
    }
    clone.appendChild(piece);
  }
  return clone;
}

function mathNode(doc, omml, ownLine) {
  const xml = ownLine ? displayEquation(omml) : omml;
  return doc.importNode(parseXML(xml).documentElement, true);
}

function replaceSpans(group, changes) {
  let first = 0;
  for (const run of group.runs) {
    while (first < changes.length && changes[first].end <= run.start) first++;
    if (first === changes.length) break;
    if (changes[first].start >= run.end || run.start === run.end) continue;

    const parent = run.el.parentNode;
    let cursor = run.start;
    for (let j = first; j < changes.length && changes[j].start < run.end; j++) {
      const change = changes[j];
      if (cursor < change.start) parent.insertBefore(copySlice(run, cursor, change.start), run.el);
      if (change.start >= run.start) {
        parent.insertBefore(mathNode(parent.ownerDocument, change.omml, change.ownLine), run.el);
      }
      cursor = change.end;
    }
    if (cursor < run.end) parent.insertBefore(copySlice(run, cursor, run.end), run.el);
    parent.removeChild(run.el);
  }
}

function visitStory(doc, name, options, visit) {
  if (doc.documentElement.namespaceURI !== W)
    throw new Error('Unsupported Word XML. Save the file as a standard .docx.');
  const fields = { depth: 0 };
  const paragraphs = Array.from(doc.getElementsByTagNameNS(W, 'p'), (p) => ({
    p,
    groups: paragraphIslands(p, fields),
  }));
  let dirty = false;
  for (let i = 0; i < paragraphs.length; i++) {
    const { p, groups } = paragraphs[i];
    const place = { part: name, paragraph: i + 1 };
    const block = displayBlock(paragraphs, i);
    if (block) {
      const omml = visit(block.span, { ...place, before: '', after: '' });
      if (omml) {
        for (const run of groups[0].runs) p.removeChild(run.el);
        p.appendChild(mathNode(doc, omml, true));
        for (let j = i + 1; j <= block.last; j++) p.parentNode.removeChild(paragraphs[j].p);
        dirty = true;
      }
      i = block.last;
      continue;
    }
    for (const group of groups) {
      const changes = [];
      for (const span of findMath(group.text, options)) {
        const omml = visit(span, { ...place, ...context(group.text, span) });
        if (!omml) continue;
        const ownLine =
          span.display &&
          groups.length === 1 &&
          group.text.trim() === span.raw &&
          elements(p).every(
            (el) => isWord(el, 'r') || isWord(el, 'pPr') || isWord(el, 'proofErr'),
          ) &&
          elements(p).filter((el) => isWord(el, 'r')).length === group.runs.length;
        changes.push({ ...span, omml, ownLine });
      }
      if (changes.length) {
        replaceSpans(group, changes);
        dirty = true;
      }
    }
  }
  return dirty;
}

/** Inspect a DOCX without mutating it. Each render starts from the original. */
export function inspectDocx(bytes, options = {}) {
  const { files, stories } = readDocx(bytes);
  const settings = { singleDollar: options.singleDollar !== false };
  const { equations, add } = makeReview();
  let existing = 0;
  const needed = [];
  for (const name of stories) {
    const doc = parseXML(decodeText(files[name]));
    existing += doc.getElementsByTagNameNS(M, 'oMath').length;
    const start = equations.length;
    visitStory(doc, name, settings, (span, loc) => {
      add(span, loc);
    });
    if (equations.length > start) needed.push({ name, start, count: equations.length - start });
  }

  function render(selection) {
    const changes = resolve(equations, selection);
    if (!changes.size) return new Uint8Array(bytes);
    const out = { ...files };
    for (const { name, start, count } of needed) {
      let index = start;
      const doc = parseXML(decodeText(files[name]));
      const dirty = visitStory(doc, name, settings, () => changes.get(++index));
      if (index !== start + count) throw new Error('The document changed during conversion.');
      if (dirty) out[name] = serialize(doc);
    }
    return pack(out);
  }

  return { kind: 'docx', equations, existing, render };
}
