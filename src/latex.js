import temml from 'temml';
import { parseXML, elements, serialize } from './xml.js';
import { toOfficeMath } from './office-math.js';

const allowed = new Set([
  'math',
  'mrow',
  'mfrac',
  'msqrt',
  'mroot',
  'mi',
  'mn',
  'mo',
  'mtext',
  'mspace',
  'msub',
  'msup',
  'msubsup',
  'munder',
  'mover',
  'munderover',
  'mstyle',
  'mtable',
  'mtr',
  'mtd',
]);
const attributes = new Set([
  'xmlns',
  'display',
  'class',
  'mathvariant',
  'lspace',
  'rspace',
  'stretchy',
  'fence',
  'form',
  'separator',
  'movablelimits',
  'linethickness',
  'accent',
  'accentunder',
  'displaystyle',
  'scriptlevel',
  'width',
  'height',
  'depth',
  'minsize',
  'maxsize',
  'symmetric',
  'largeop',
  'bevelled',
]);

// Preview is built from this validated tree. No HTML, links, or remote assets.
function checkMath(el, depth = 0) {
  if (depth > 80) throw new Error('This equation is nested too deeply.');
  if (!allowed.has(el.localName) || el.namespaceURI !== 'http://www.w3.org/1998/Math/MathML') {
    throw new Error(`Word conversion does not support <${el.localName}>.`);
  }
  for (const attr of Array.from(el.attributes)) {
    if (attr.name === 'style') {
      // Temml uses CSS for matrix spacing, font sizing, and boxes.
      const styles = attr.value
        .split(';')
        .filter((item) =>
          /^(?:padding(?:-left|-right)?|margin-(?:left|right)|math-depth|width|height|font-size|border):[0-9a-z. +%-]+$/i.test(
            item,
          ),
        );
      if (styles.length) el.setAttribute('style', styles.join(';'));
      else el.removeAttribute(attr.name);
    } else if (!attributes.has(attr.name)) {
      el.removeAttribute(attr.name);
    }
  }
  for (const node of elements(el)) checkMath(node, depth + 1);
}

/** Convert a TeX math fragment without delimiters. Throws on unsupported math. */
export function convertLatex(latex, { display = false } = {}) {
  if (typeof latex !== 'string' || !latex.trim()) throw new Error('Enter an equation.');
  if (latex.length > 8192) throw new Error('The equation exceeds 8,192 characters.');
  if (/(?:^|[^\\])(?:\\\\)*%/.test(latex))
    throw new Error('Write \\% for a percent sign. TeX comments are not supported.');
  if (
    /\\(?:def|gdef|edef|let|newcommand|renewcommand|providecommand|catcode|href|url|includegraphics|html\w+|tag|label|ref|eqref|notag|nonumber|color|textcolor|colorbox|class|style)\b/i.test(
      latex,
    )
  ) {
    throw new Error('This command cannot be represented safely in a Word equation.');
  }
  const src = latex
    .trim()
    .replace(/^\\begin\{equation\*?\}([\s\S]+)\\end\{equation\*?\}$/, '$1')
    .replace(/^(\\begin\{)align\*?\}([\s\S]+)\\end\{align\*?\}$/, '$1aligned}$2\\end{aligned}');
  const markup = temml.renderToString(src, {
    displayMode: display,
    xml: true,
    trust: false,
    throwOnError: true,
    maxSize: [12, 12],
    maxExpand: 500,
  });
  if (markup.length > 400000) throw new Error('The typeset equation is too large.');
  const math = parseXML(markup).documentElement;
  checkMath(math);
  return { mathml: serialize(math), omml: toOfficeMath(math) };
}

/** One shared review model for the browser, CLI, and library. */
export function reviewEquation(span, location, id) {
  const { raw, latex, display } = span;
  const result = { id, raw, latex, display, ...location };
  try {
    return { ...result, ...convertLatex(latex, { display }), error: null };
  } catch (error) {
    return { ...result, error: error.message.trim().split('\n')[0].slice(0, 240) };
  }
}
