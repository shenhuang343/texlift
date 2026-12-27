import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { inspectMarkdown, inspectDocx } from '../src/index.js';
import { readDocx, decodeText } from '../src/archive.js';
import { W, M, parseXML } from '../src/xml.js';

const doc = (input) => parseXML(decodeText(readDocx(input).files['word/document.xml']));
const allText = (document) =>
  Array.from(document.getElementsByTagNameNS(W, 't'), (el) => el.textContent).join('');

test('Markdown preserves headings, lists, tables, emphasis and supported links', () => {
  const draft = inspectMarkdown(
    '# My notes\n\n**Bold** and *italics* with [link](https://example.com).\n\n1. One\n2. Two\n\n| Symbol | Value |\n| --- | --- |\n| $x$ | $\\frac12$ |',
  );
  const data = draft.render();
  const document = doc(data);
  assert.match(document.toString(), /w:val="Title"/);
  for (const tag of ['b', 'i', 'hyperlink', 'numPr', 'tbl'])
    assert.ok(document.getElementsByTagNameNS(W, tag).length);
  assert.equal(document.getElementsByTagNameNS(W, 'tr').length, 2);
  assert.equal(document.getElementsByTagNameNS(M, 'oMath').length, 2);
  const rels = decodeText(readDocx(data).files['word/_rels/document.xml.rels']);
  assert.match(rels, /Target="https:\/\/example.com\/?" TargetMode="External"/);
});

test('code is literal, including after a second DOCX pass', () => {
  const input =
    'A `$literal$` and $math$.\n\n```js\nconst code = "$value$";\n```\n\n    $indented$\n';
  const draft = inspectMarkdown(input);
  assert.deepEqual(
    draft.equations.map((x) => x.latex),
    ['math'],
  );
  const bytes = draft.render();
  assert.equal(inspectDocx(bytes).equations.length, 0);
  assert.match(allText(doc(bytes)), /\$literal\$/);
  assert.match(allText(doc(bytes)), /\$value\$/);
});

test('GitHub math fence and special inline syntax', () => {
  const draft = inspectMarkdown('Inline $`a_b`$\n\n```math\n\\sum_i x_i\n```');
  assert.deepEqual(
    draft.equations.map((x) => x.latex),
    ['a_b', '\\sum_i x_i'],
  );
  assert.equal(doc(draft.render()).getElementsByTagNameNS(M, 'oMathPara').length, 1);
});

test('block delimiters consume multiple lines and preserve surrounding paragraphs', () => {
  const input = String.raw`Start $x$.
\[
\begin{aligned}
a&=b\\
 &=c
\end{aligned}
\]
End.`;
  const plan = inspectMarkdown(input);
  assert.equal(plan.equations.length, 2);
  assert.ok(plan.equations[1].display);
  assert.equal(plan.equations[1].line, 2);
  assert.match(plan.equations[1].omml, /<m:m>/);
  assert.equal(allText(doc(plan.render())), 'Start .End.');
});

test('soft and hard breaks report correct lines for inline math', () => {
  const input = 'First line\nThen $a$  \nTwo $b$ and $c$.\n\nEnd $d$.';
  assert.deepEqual(
    inspectMarkdown(input).equations.map((x) => x.line),
    [2, 3, 3, 5],
  );
});

test('Markdown does not load remote assets or execute raw HTML', () => {
  const plan = inspectMarkdown(
    '![diagram](https://example.com/image.png)\n\n<b>literal</b> & $1<2$',
  );
  const files = readDocx(plan.render()).files;
  assert.ok(!Object.keys(files).some((name) => name.startsWith('word/media/')));
  assert.doesNotMatch(decodeText(files['word/_rels/document.xml.rels']), /image\.png/);
  assert.match(allText(doc(plan.render())), /diagram<b>literal<\/b> & /);
});

test('text failures, skips and edits have the same behavior as DOCX', () => {
  const report = inspectMarkdown('$\\nonesuch{z}$ and $\\alpha$.');
  assert.equal(report.equations.length, 2);
  assert.ok(report.equations[0].error);
  assert.match(allText(doc(report.render())), /\\nonesuch/);
  const updated = report.render({ skip: [2], edits: { 1: 'z^3' } });
  assert.equal(allText(doc(updated)), ' and $\\alpha$.');
  assert.equal(doc(updated).getElementsByTagNameNS(M, 'sSup').length, 1);
});

test('single-formula input accepts bare and delimited variants', () => {
  for (const source of ['a+b', '$a+b$', '\\[a+b\\]', '$$a+b$$', '\\(a+b\\)']) {
    const plan = inspectMarkdown(source, { formula: true });
    assert.equal(plan.equations[0].latex, 'a+b');
    assert.equal(plan.equations[0].display, true);
    assert.equal(inspectDocx(plan.render()).existing, 1);
  }
  assert.deepEqual(inspectMarkdown('', { formula: true }).equations, []);
});

test('Unicode, math, and Markdown survive in the bilingual examples', () => {
  for (const file of ['gaussian', 'matrices', 'gaussian.zh-CN', 'matrices.zh-CN']) {
    const bytes = inspectMarkdown(readFileSync('examples/' + file + '.md', 'utf8')).render();
    const check = inspectDocx(bytes);
    assert.equal(check.existing, 4);
    assert.equal(check.equations.length, 0);
    if (file.includes('zh-CN')) assert.match(allText(doc(bytes)), /[\u4E00-\u9FFF]/);
  }
});

test('input limits are enforced before rendering', () => {
  assert.throws(() => inspectMarkdown('a'.repeat(2 * 1024 * 1024 + 1)), /2 MiB/);
  assert.throws(() => inspectMarkdown(null), /string/);
  assert.throws(() => inspectMarkdown('$a$ '.repeat(2501)), /2,500/);
});
