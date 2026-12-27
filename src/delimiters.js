// Work in UTF-16 indices so a match can be spliced into Word runs without
// re-encoding the surrounding text (which can contain emoji and CJK).
const pairs = [
  ['$$', '$$', true],
  ['\\[', '\\]', true],
  ['\\(', '\\)', false],
  ['$', '$', false],
];

function escaped(text, pos) {
  let slashes = 0;
  while (pos > 0 && text[--pos] === '\\') slashes++;
  return slashes % 2 === 1;
}

/** Read a delimited equation at a single position, or return null for prose. */
export function mathAt(text, start, { singleDollar = true } = {}) {
  if (text[start] !== '$' && text[start] !== '\\') return null;
  const pair = pairs.find(([open]) => text.startsWith(open, start));
  if (!pair || escaped(text, start)) return null;
  const [open, close, display] = pair;
  const from = start + open.length;
  const single = open === '$';
  if (single && (!singleDollar || /\s/.test(text[from]) || text[start - 1] === '$')) return null;

  // Do not pair two prices, or eat an unrelated formula after a stray "$".
  // Delimiters inside braced LaTeX still close the span so broken braces can
  // be reviewed, corrected, or left exactly as they were.
  for (let i = from; i < text.length && i - from <= 16384; i++) {
    if (text[i] === '\n' && !display) break;
    if (text[i] !== close[0] && text[i] !== open[0]) continue;
    if (escaped(text, i)) continue;
    if (open !== close && text.startsWith(open, i)) return null;
    if (!text.startsWith(close, i)) continue;
    const end = i + close.length;
    const latex = text.slice(from, i).trim();
    if (!latex) return null;
    if (single && (/\s/.test(text[i - 1]) || /[\d$]/.test(text[end]))) return null;
    if (single && /^\d[\d.,]*\s+\p{L}{2,}\b/u.test(latex)) return null;
    return { start, end, raw: text.slice(start, end), latex, display, open, close };
  }
  return null;
}

/** Find formulas in a Word text island, excluding Markdown-style code spans. */
export function findMath(text, options) {
  const matches = [];
  for (let i = 0; i < text.length;) {
    if (text[i] === '`' && !escaped(text, i)) {
      let j = i + 1;
      while (text[j] === '`') j++;
      const stop = text.indexOf(text.slice(i, j), j);
      i = stop === -1 ? j : stop + (j - i);
      continue;
    }
    const span = mathAt(text, i, options);
    if (span) {
      matches.push(span);
      i = span.end;
    } else {
      i += text.startsWith('$$', i) ? 2 : 1;
    }
  }
  return matches;
}
