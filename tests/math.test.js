import assert from 'node:assert/strict';
import test from 'node:test';
import { convertLatex, findMath, inspectMarkdown } from '../src/index.js';
import { M, parseXML } from '../src/xml.js';

const tex = String.raw;
const formulas = [
  [tex`\frac{1}{\sqrt[3]{x^2+1}}`, ['f', 'num', 'den', 'rad', 'deg', 'sSup']],
  [tex`a_{ij}^2+b_j`, ['sSubSup', 'sub', 'sup', 'sSub']],
  [tex`\int_{-\infty}^\infty e^{-x^2}\,dx=\sqrt{\pi}`, ['nary', 'sSup', 'rad']],
  [tex`\sum_{k=0}^n \binom{n}{k} x^k`, ['nary', 'd', 'f']],
  [tex`\lim_{h\to0}\frac{f(x+h)-f(x)}{h}`, ['limLow', 'f']],
  [tex`\left\langle x, y \right\rangle`, ['d', 'begChr', 'endChr']],
  [tex`\overline{AB}+\vec{v}+\hat{x}+\dot y`, ['bar', 'acc']],
  [tex`\underbrace{1+2+3}_{6}`, ['groupChr', 'limLow']],
  [tex`\overbrace{1+2+3}^{6}`, ['groupChr', 'limUpp']],
  [tex`\begin{pmatrix}a&b\\c&d\end{pmatrix}`, ['d', 'm', 'mr', 'mc']],
  [tex`\begin{cases}x&x\ge0\\-x&x<0\end{cases}`, ['d', 'm', 'mr']],
  [tex`\begin{aligned}a&=b+c\\&=d\end{aligned}`, ['m', 'mr', 'mcJc']],
  [tex`\begin{align*}a&=b\\c&=d\end{align*}`, ['m', 'mr']],
  [tex`\boxed{\text{R\&D} \quad x<3}`, ['borderBox', 'nor']],
  [tex`\sqrt{\frac{x^y}{y}}-1\ge F(x)-F(y)`, ['rad', 'f', 'sSup']],
];

for (const [input, tags] of formulas) {
  test('native structures for ' + input, () => {
    const { mathml, omml } = convertLatex(input, { display: true });
    const doc = parseXML(omml);
    assert.equal(parseXML(mathml).documentElement.localName, 'math');
    assert.equal(doc.documentElement.namespaceURI, M);
    assert.equal(doc.documentElement.localName, 'oMath');
    for (const tag of tags) assert.ok(doc.getElementsByTagNameNS(M, tag).length, tag);
    assert.doesNotMatch(omml, /<w:drawing|<w:pict|<img|[\\][$]/i);
  });
}

test('sum has a real operand and separate lower and upper limits', () => {
  const { omml } = convertLatex(tex`\sum_{j=1}^n x_j=42`, { display: true });
  const op = parseXML(omml).getElementsByTagNameNS(M, 'nary')[0];
  assert.equal(op.textContent, 'j=1nxj');
  assert.match(omml, /limLoc m:val="undOvr"/);
  assert.match(omml, /m:chr m:val="∑"/);
  assert.doesNotMatch(op.textContent, /42/);
});

test('matrix columns, braces and empty cells survive', () => {
  const { omml } = convertLatex(tex`\begin{cases}1&x>0\\0&\text{otherwise}\end{cases}`);
  assert.match(omml, /<m:begChr m:val="\{"\/>/);
  assert.match(omml, /<m:endChr m:val=""\/>/);
  assert.equal(omml.match(/<m:mr>/g).length, 2);
  assert.equal(omml.match(/<m:mc>/g).length, 2);
});

test('Unicode and XML-sensitive text are encoded once', () => {
  const { omml } = convertLatex(tex`\text{A \& B 中文} \quad 1<x \leq 3 \text{ or }50\%`);
  const text = parseXML(omml).documentElement.textContent;
  assert.match(text, /A & B 中文/);
  assert.match(text, /1<x≤3/);
  assert.match(text, /50%/);
});

test('macros, markup commands, malformed TeX and comments are reviewable failures', () => {
  for (const source of [
    tex`\url{https://example.org}`,
    tex`\gdef\p{5}\p`,
    tex`\href{file}{a}`,
    tex`\unknown{a}`,
    tex`\frac{1}{`,
    '10% + 23',
    tex`\color{red}x`,
    tex`\cancel{x}`,
    'x'.repeat(8193),
    '',
  ])
    assert.throws(() => convertLatex(source), undefined, source);
  assert.throws(() => convertLatex(tex`\p`));
});

test('four delimiter styles, Unicode positions and escaped dollars', () => {
  const text = tex`🦊 中文 $x$ then \(y+1\), \[z\], $$b^2$$ and \$6`;
  const spans = findMath(text);
  assert.deepEqual(
    spans.map(({ latex, display }) => [latex, display]),
    [
      ['x', false],
      ['y+1', false],
      ['z', true],
      ['b^2', true],
    ],
  );
  for (const { start, end, raw } of spans) assert.equal(text.slice(start, end), raw);
});

test('unclosed math, prose prices and literal code are not consumed', () => {
  const strings = [
    'Costs $5 or $10.',
    'Pay $9.50 to $10.75.',
    '`$foo$` and ``$code$``',
    'missing $x',
    'a $ test $',
    'cost is \\$13 and \\$25',
  ];
  for (const text of strings) assert.deepEqual(findMath(text), [], text);
  const mixed = 'Price $2.50, coefficient $x^2$ and $3.25.';
  assert.deepEqual(
    findMath(mixed).map((s) => s.latex),
    ['x^2'],
  );
});

test('single-dollar toggle does not affect double dollars or brackets', () => {
  const input = tex`Price $a$ and $$b$$, \(c\), \[d\]`;
  const settings = { singleDollar: false };
  assert.deepEqual(
    findMath(input, settings).map((span) => span.latex),
    ['b', 'c', 'd'],
  );
  assert.deepEqual(
    inspectMarkdown(input, settings).equations.map((span) => span.latex),
    ['b', 'c', 'd'],
  );
});

test('inline and display style are independent on repeated calls', () => {
  assert.match(convertLatex(tex`\sum_{i=1}^N y_i`).omml, /limLoc m:val="subSup"/);
  assert.match(
    convertLatex(tex`\sum_{i=1}^N y_i`, { display: true }).omml,
    /limLoc m:val="undOvr"/,
  );
  assert.match(convertLatex(tex`\sum_{i=1}^N y_i`).omml, /limLoc m:val="subSup"/);
});

test('blank aligned cells have an invisible text run so the row stays readable', () => {
  const { omml } = convertLatex(tex`\begin{aligned}S&=1+2\\&=\frac{6}{2}\end{aligned}`, {
    display: true,
  });
  const cells = parseXML(omml).getElementsByTagNameNS(M, 'mr')[1].getElementsByTagNameNS(M, 'e');
  assert.equal(cells[0].textContent, '\u200b');
  assert.equal(cells[0].getElementsByTagNameNS(M, 'nor').length, 1);
  assert.equal(cells[1].getElementsByTagNameNS(M, 'f').length, 1);
});

test('normal text runs protect operator spacing before fractions and explicit quads', () => {
  const { omml } = convertLatex(tex`\lim_{x\to 0}\frac{\sin x}{x}\quad 50\%`, { display: true });
  assert.match(
    omml,
    /<\/m:limLow><m:r><m:rPr><m:nor\/><\/m:rPr><m:t xml:space="preserve">\u2009<\/m:t><\/m:r><m:f>/,
  );
  assert.match(omml, /<m:nor\/><\/m:rPr><m:t xml:space="preserve">\u2003<\/m:t>/);
});
