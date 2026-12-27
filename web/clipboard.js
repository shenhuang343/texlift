// A selection from KaTeX often contains both hidden accessibility text and
// visible glyphs. Prefer the original TeX annotation when one is available.
// The template stays inert. Only a plain string ever reaches the editor.
const formulaRoots = '.katex-display, .katex, math, [data-latex], [data-tex]';
const ignored = 'script, style, noscript, svg, iframe, template, [hidden], [aria-hidden="true"]';

function source(el) {
  return (
    el.getAttribute('data-latex') ||
    el.getAttribute('data-tex') ||
    el.querySelector(
      'annotation[encoding="application/x-tex" i], annotation[encoding="application/tex" i]',
    )?.textContent ||
    (el.localName === 'math' ? el.getAttribute('alttext') : null)
  )?.trim();
}

export function recover(formatted, plain, single) {
  if (
    !formatted ||
    formatted.length > 4 * 1024 ** 2 ||
    !/application\/(?:x-)?tex|data-latex|data-tex|<math\b/i.test(formatted)
  )
    return null;

  const template = document.createElement('template');
  template.innerHTML = formatted;
  const root = template.content;
  const math = [];
  let visited = 0;
  function walk(node, depth = 0) {
    if (++visited > 100000 || depth > 100) throw new Error('Large clipboard');
    if (node.nodeType === 3) return node.data.replace(/\s+/gu, ' ');
    if (node.nodeType !== 1) return '';
    if (node.matches(ignored)) return '';
    const tag = node.localName;
    if (tag === 'br') return '\n';
    if (tag === 'pre') return '\n\n```\n' + node.textContent + '\n```\n\n';
    if (tag === 'code') return '`' + node.textContent + '`';
    if (node.matches(formulaRoots)) {
      const latex = source(node);
      if (latex) {
        math.push(latex);
        const display =
          node.matches('.katex-display, [display="block"], [data-display="block"]') ||
          node.querySelector('math[display="block"]');
        return display ? '\n\n\\[' + latex + '\\]\n\n' : '\\(' + latex + '\\)';
      }
    }
    const text = Array.from(node.childNodes, (child) => walk(child, depth + 1)).join('');
    if (/^h[1-6]$/.test(tag))
      return '\n\n' + '#'.repeat(Number(tag[1])) + ' ' + text.trim() + '\n\n';
    if (tag === 'li') return '\n- ' + text.trim() + '\n';
    if (['div', 'section', 'article', 'p', 'blockquote', 'tr'].includes(tag))
      return '\n\n' + text.trim() + '\n\n';
    if (['th', 'td'].includes(tag)) return text + '  ';
    if (tag === 'strong' || tag === 'b') return '**' + text + '**';
    if (tag === 'i' || tag === 'em') return '*' + text + '*';
    return text;
  }

  try {
    const result = Array.from(root.childNodes, (node) => walk(node)).join('');
    if (!math.length) return null;
    if (single) return math.length === 1 ? math[0] : null;
    // Preserve Markdown from a site's own "copy" button if already delimited.
    if (
      plain &&
      math.every(
        (latex) =>
          plain.includes('$' + latex + '$') ||
          plain.includes('\\(' + latex + '\\)') ||
          plain.includes('\\[' + latex + '\\]'),
      )
    )
      return null;
    return result
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch {
    return null;
  }
}

export async function readClipboard(single) {
  if (navigator.clipboard?.read) {
    const entries = await navigator.clipboard.read();
    for (const item of entries) {
      const get = async (mime) =>
        item.types.includes(mime) ? (await item.getType(mime)).text() : '';
      const [html, text] = await Promise.all([get('text/html'), get('text/plain')]);
      const recovered = recover(html, text, single);
      if (text || recovered) return { text, recovered };
    }
  }
  return { text: await navigator.clipboard.readText() };
}
