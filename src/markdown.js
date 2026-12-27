import MarkdownIt from 'markdown-it';
import { mathAt } from './delimiters.js';
import { MAX_TEXT } from './archive.js';
import { makeReview, resolve } from './review.js';
import { buildDocument } from './document.js';

// Register before Markdown's backslash escapes. Code spans and fenced code
// keep their normal precedence, so examples such as `$x$` remain literal.
function parser(options) {
  const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
  md.inline.ruler.before('escape', 'texlift', (state, silent) => {
    const { src, pos } = state;
    const span = mathAt(src, pos, options);
    if (!span || span.end > state.posMax) return false;
    if (span.open === '$' && span.latex.startsWith('`') && span.latex.endsWith('`')) {
      span.latex = span.latex.slice(1, -1).trim();
    }
    if (!silent) {
      const token = state.push('tex_math', 'math', 0);
      token.meta = span;
      token.content = span.raw;
    }
    state.pos = span.end;
    return true;
  });
  md.block.ruler.before(
    'fence',
    'texlift_block',
    (state, start, end, silent) => {
      if (state.sCount[start] - state.blkIndent >= 4) return false;
      const pos = state.bMarks[start] + state.tShift[start];
      const open = state.src.slice(pos, pos + 2);
      if (open !== '$$' && open !== '\\[') return false;
      const span = mathAt(state.src, pos, options);
      if (!span || !span.display) return false;
      let last = start;
      while (last < end && state.eMarks[last] < span.end) last++;
      if (last >= end || state.src.slice(span.end, state.eMarks[last]).trim()) return false;
      if (silent) return true;
      const token = state.push('tex_block', 'math', 0);
      token.map = [start, last + 1];
      token.meta = span;
      token.content = span.raw;
      state.line = last + 1;
      return true;
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] },
  );
  return md;
}

function translateInline(tokens, add, links, place, header) {
  const out = [];
  const fmt = {};
  for (const token of tokens) {
    const t = token.type;
    if (t === 'softbreak' || t === 'hardbreak') place.line++;
    if (t === 'strong_open' || t === 'strong_close') fmt.bold = t === 'strong_open';
    else if (t === 'em_open' || t === 'em_close') fmt.italic = t === 'em_open';
    else if (t === 's_open' || t === 's_close') fmt.strike = t === 's_open';
    else if (t === 'link_open') {
      const href = token.attrGet('href');
      if (/^(?:https?:\/\/|mailto:)/i.test(href)) fmt.link = links.push(href) + 2;
    } else if (t === 'link_close') delete fmt.link;
    else if (t === 'tex_math') out.push({ ...fmt, equation: add(token.meta, { ...place }) });
    else {
      let text = token.content;
      if (t === 'image') text = token.content || '[image]';
      if (t === 'hardbreak') text = '\n';
      if (t === 'softbreak') text = ' ';
      if (text) out.push({ ...fmt, text, bold: header || fmt.bold, code: t === 'code_inline' });
    }
  }
  for (let i = 0; i < out.length; i++) {
    const eq = out[i].equation;
    if (eq) {
      eq.before = (out[i - 1]?.text || '').slice(-60).trimStart();
      eq.after = (out[i + 1]?.text || '').slice(0, 60).trimEnd();
    }
  }
  return out;
}

function blocksFrom(tokens, add) {
  const blocks = [];
  const links = [];
  const lists = [];
  const stack = [];
  let heading = null;
  let quotes = 0;
  let rows;
  let align;
  let line = 1;
  for (const token of tokens) {
    const kind = token.type;
    if (token.map) line = token.map[0] + 1;
    const place = { part: 'markdown', line, before: '', after: '' };
    const list = stack.at(-1);
    const push = (children, style) => {
      const entry = { children, style, num: list?.next, depth: stack.length };
      if (list) list.next = 0;
      if (rows) rows.at(-1).push({ ...entry, style: 'TableText', align });
      else blocks.push(entry);
    };
    if (kind === 'heading_open') {
      heading = !blocks.length && token.tag === 'h1' ? 'Title' : 'Heading' + token.tag.slice(1);
    } else if (kind === 'heading_close') heading = null;
    else if (kind === 'blockquote_open') quotes++;
    else if (kind === 'blockquote_close') quotes--;
    else if (kind === 'bullet_list_open' || kind === 'ordered_list_open') {
      const id = lists.push({
        ordered: kind === 'ordered_list_open',
        start: Number(token.attrGet('start') ?? 1),
      });
      stack.push({ id, next: 0 });
    } else if (kind === 'list_item_open') list.next = list.id;
    else if (kind === 'ordered_list_close' || kind === 'bullet_list_close') stack.pop();
    else if (kind === 'table_open') {
      rows = [];
      blocks.push({ rows });
    } else if (kind === 'tr_open') rows.push([]);
    else if (kind === 'td_open' || kind === 'th_open') {
      align = /text-align:\s*(left|center|right)/.exec(token.attrGet('style'))?.[1];
    } else if (kind === 'table_close') rows = null;
    else if (kind === 'inline') {
      push(
        translateInline(token.children, add, links, place, rows?.length === 1),
        heading || (quotes ? 'Quote' : 'Normal'),
      );
    } else if (kind === 'tex_block') {
      push([{ equation: add(token.meta, place) }]);
    } else if (kind === 'fence' && token.info.trim() === 'math') {
      const latex = token.content.trim();
      push([{ equation: add({ raw: latex, latex, display: true }, place) }]);
    } else if (kind === 'fence' || kind === 'code_block') {
      push([{ text: token.content.replace(/\n$/, '') }], 'Code');
    } else if (kind === 'hr') push([]);
  }
  return { blocks, lists, links };
}

/** Build a new DOCX from Markdown. Set formula:true for bare LaTeX. */
export function inspectMarkdown(source, options = {}) {
  if (typeof source !== 'string') throw new TypeError('Expected a string of Markdown.');
  if (new TextEncoder().encode(source).length > MAX_TEXT)
    throw new Error('Text input exceeds 2 MiB.');
  const { equations, add } = makeReview();
  let model;
  if (options.formula && source.trim()) {
    const raw = source.trim();
    const span = mathAt(raw, 0);
    const latex = span?.end === raw.length ? span.latex : raw;
    const equation = add(
      { raw, latex, display: true },
      { part: 'formula', line: 1, before: '', after: '' },
    );
    model = { blocks: [{ children: [{ equation }] }], links: [], lists: [] };
  } else {
    model = blocksFrom(parser(options).parse(source, {}), add);
  }
  return {
    kind: options.formula ? 'formula' : 'markdown',
    existing: 0,
    equations,
    render(selection) {
      return buildDocument(model, resolve(equations, selection));
    },
  };
}
