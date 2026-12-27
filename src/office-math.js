import { elements, xml, M } from './xml.js';

// This is a structural mapping of the Presentation MathML emitted by Temml.
// Unsupported elements stop conversion of that equation, never the whole file.
const accents = new Map(
  Object.entries({
    ˆ: '\u0302',
    '^': '\u0302',
    '˜': '\u0303',
    '~': '\u0303',
    '→': '\u20d7',
    '←': '\u20d6',
    '↔': '\u20e1',
    '˙': '\u0307',
    '¨': '\u0308',
    '⃛': '\u20db',
    '⃜': '\u20dc',
    ˇ: '\u030c',
    '˘': '\u0306',
    '´': '\u0301',
    '`': '\u0300',
    '˚': '\u030a',
    '¯': '\u0305',
    '‾': '\u0305',
  }),
);

const wrap = (tag, contents) => `<m:${tag}>${contents}</m:${tag}>`;
const prop = (key, val) => `<m:${key} m:val="${xml(val)}"/>`;
const hasClass = (el, name) => el.getAttribute('class')?.split(/\s+/).includes(name);

function run(text, style = '') {
  const chars = text.replace(/[\u2061-\u2064]/gu, '');
  if (!chars) return '';
  const properties = style ? wrap('rPr', style === 'text' ? '<m:nor/>' : prop('sty', style)) : '';
  const preserve = /^\s|\s$/u.test(chars) ? ' xml:space="preserve"' : '';
  return wrap('r', properties + `<m:t${preserve}>${xml(chars)}</m:t>`);
}

function space(el) {
  const width = parseFloat(el.getAttribute('width'));
  if (!(width > 0)) return '';
  // LibreOffice drops whitespace in math runs. A normal-text run also keeps
  // a preceding limit from being absorbed into the following numerator.
  if (width <= 0.2) return run('\u2009', 'text');
  if (width < 0.5) return run('\u2005', 'text');
  const halves = Math.min(12, Math.round(2 * width));
  return run('\u2003'.repeat(Math.floor(halves / 2)) + (halves % 2 ? '\u2002' : ''), 'text');
}

function operator(node) {
  // A display sum is often wrapped in a one-child mrow.
  while (node?.localName === 'mrow' && elements(node).length === 1) node = elements(node)[0];
  const tag = node?.localName;
  const scripted = ['msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover'].includes(tag);
  const [base, first, second] = scripted ? elements(node) : [node];
  if (base?.localName !== 'mo' || !/^[∑∏∐∫∬∭∮∯∰⋃⋂⋁⋀⨁⨂⨀⨄⨆]$/u.test(base.textContent)) return null;
  const upperOnly = tag === 'msup' || tag === 'mover';
  return {
    char: base.textContent,
    low: upperOnly ? null : first,
    high: upperOnly ? first : second,
    under: ['munder', 'mover', 'munderover'].includes(tag),
  };
}

function nary(op, argument) {
  const props =
    prop('chr', op.char) +
    prop('limLoc', op.under ? 'undOvr' : 'subSup') +
    prop('subHide', op.low ? 0 : 1) +
    prop('supHide', op.high ? 0 : 1);
  return wrap(
    'nary',
    wrap('naryPr', props) +
      wrap('sub', emit(op.low)) +
      wrap('sup', emit(op.high)) +
      wrap('e', argument),
  );
}

function row(nodes) {
  const first = nodes[0];
  const last = nodes.at(-1);
  const fence = (node) => node.localName === 'mo' && node.getAttribute('fence') === 'true';
  if (
    nodes.length >= 2 &&
    fence(first) &&
    fence(last) &&
    first.getAttribute('stretchy') !== 'false' &&
    last.getAttribute('stretchy') !== 'false'
  ) {
    return wrap(
      'd',
      wrap('dPr', prop('begChr', first.textContent) + prop('endChr', last.textContent)) +
        wrap('e', row(nodes.slice(1, -1))),
    );
  }

  let result = '';
  for (let i = 0; i < nodes.length; i++) {
    const op = operator(nodes[i]);
    if (!op) {
      result += emit(nodes[i]);
      continue;
    }
    // Keep the following term inside the editable operand slot. Stop at a
    // top-level relation or additive operator, never split a nested row.
    let end = i + 1;
    while (end < nodes.length) {
      const next = nodes[end];
      if (
        next.localName === 'mo' &&
        /^[=<>≤≥≈≠≡±∓∈∉,+−;:]$/u.test(next.textContent) &&
        next.getAttribute('form') !== 'prefix'
      )
        break;
      end++;
    }
    result += nary(op, row(nodes.slice(i + 1, end)));
    i = end - 1;
  }
  return result;
}

function matrix(rows) {
  const grid = rows.map((tr) => elements(tr));
  const width = Math.max(...grid.map((cells) => cells.length));
  if (!width || width > 64 || grid.length > 256) throw new Error('Unsupported matrix size.');
  let columns = '';
  for (let i = 0; i < width; i++) {
    const cell = grid.find((r) => r[i])[i];
    const side = hasClass(cell, 'tml-left')
      ? 'left'
      : hasClass(cell, 'tml-right')
        ? 'right'
        : 'center';
    columns += wrap('mc', wrap('mcPr', prop('count', '1') + prop('mcJc', side)));
  }
  const props = wrap('mPr', prop('plcHide', 1) + wrap('mcs', columns));
  // A completely empty m:e makes LibreOffice discard a whole aligned row.
  // A zero-width normal-text run keeps the cell blank in both editors.
  const cell = (node) => wrap('e', emit(node) || run('\u200b', 'text'));
  return wrap(
    'm',
    props +
      grid
        .map((cells) =>
          wrap('mr', Array.from({ length: width }, (_, i) => cell(cells[i])).join('')),
        )
        .join(''),
  );
}

function limit(tag, base, arg) {
  return wrap(tag, wrap('e', base) + wrap('lim', emit(arg)));
}

function accentOrLimit(element, base, mark) {
  const above = element.localName === 'mover';
  const glyph = mark.textContent;
  if (mark.localName === 'mo') {
    if (hasClass(element, 'tml-overline') || hasClass(element, 'tml-underline')) {
      return wrap('bar', wrap('barPr', prop('pos', above ? 'top' : 'bot')) + wrap('e', emit(base)));
    }
    if (glyph === '⏞' || glyph === '⏟') {
      const props =
        prop('chr', glyph) +
        prop('pos', above ? 'top' : 'bot') +
        prop('vertJc', above ? 'bot' : 'top');
      return wrap('groupChr', wrap('groupChrPr', props) + wrap('e', emit(base)));
    }
    if (above && accents.has(glyph)) {
      return wrap('acc', wrap('accPr', prop('chr', accents.get(glyph))) + wrap('e', emit(base)));
    }
  }
  return limit(above ? 'limUpp' : 'limLow', emit(base), mark);
}

function emit(el) {
  if (!el) return '';
  const children = elements(el);
  const [a, b, c] = children;
  const tag = el.localName;
  const op = operator(el);
  if (op) return nary(op, '');
  switch (tag) {
    case 'math':
    case 'mstyle':
    case 'mtd':
    case 'mrow': {
      const body = row(children);
      if (/border:\s*1px solid/.test(el.getAttribute('style')))
        return wrap('borderBox', wrap('e', body));
      return body;
    }
    case 'mi': {
      const plain = el.getAttribute('mathvariant') === 'normal' || [...el.textContent].length > 1;
      return run(el.textContent, plain ? 'p' : '');
    }
    case 'mn':
    case 'mo':
      return run(el.textContent);
    case 'mtext':
      return run(el.textContent.replaceAll('\u00a0', ' '), 'text');
    case 'mspace':
      return space(el);
    case 'mfrac': {
      const line = parseFloat(el.getAttribute('linethickness'));
      const type = line === 0 ? 'noBar' : el.getAttribute('bevelled') === 'true' ? 'skw' : 'bar';
      return wrap(
        'f',
        wrap('fPr', prop('type', type)) + wrap('num', emit(a)) + wrap('den', emit(b)),
      );
    }
    case 'msqrt':
    case 'mroot': {
      const square = tag === 'msqrt';
      return wrap(
        'rad',
        wrap('radPr', prop('degHide', square ? 1 : 0)) +
          wrap('deg', square ? '' : emit(b)) +
          wrap('e', square ? row(children) : emit(a)),
      );
    }
    case 'msup':
      return wrap('sSup', wrap('e', emit(a)) + wrap('sup', emit(b)));
    case 'msub':
      return wrap('sSub', wrap('e', emit(a)) + wrap('sub', emit(b)));
    case 'msubsup':
      return wrap('sSubSup', wrap('e', emit(a)) + wrap('sub', emit(b)) + wrap('sup', emit(c)));
    case 'munderover':
      return limit('limUpp', limit('limLow', emit(a), b), c);
    case 'mover':
    case 'munder':
      return accentOrLimit(el, a, b);
    case 'mtable':
      return matrix(children);
    default:
      throw new Error(`Word conversion does not support <${tag}>.`);
  }
}

/** Produce one native Office Math equation, ready to embed in a Word paragraph. */
export function toOfficeMath(math) {
  const body = emit(math);
  if (!body) throw new Error('Empty equation.');
  return `<m:oMath xmlns:m="${M}">${body}</m:oMath>`;
}

export function displayEquation(omml) {
  return `<m:oMathPara xmlns:m="${M}"><m:oMathParaPr><m:jc m:val="center"/></m:oMathParaPr>${omml}</m:oMathPara>`;
}
