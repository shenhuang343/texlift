import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectDocx, inspectMarkdown, convertLatex } from '../src/index.js';
import { readDocx, pack, decodeText } from '../src/archive.js';
import { W, M, NS, xml, parseXML } from '../src/xml.js';

const path = 'word/document.xml';
const base = readDocx(inspectMarkdown('Test').render()).files;
function docx(body, more = {}) {
  return pack({
    ...base,
    [path]: `<w:document ${NS}><w:body>${body}</w:body></w:document>`,
    ...more,
  });
}
const run = (text, props = '') =>
  `<w:r>${props && '<w:rPr>' + props + '</w:rPr>'}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
const p = (text) => `<w:p>${run(text)}</w:p>`;
const markup = (data, name = path) => decodeText(readDocx(data).files[name]);
const text = (data) =>
  Array.from(
    parseXML(markup(data)).getElementsByTagNameNS(W, 't'),
    (node) => node.textContent,
  ).join('');

test('split runs retain surrounding properties, whitespace and tabs', () => {
  const raw = docx(`<w:p>${run('中文 🦊 $\\fr', '<w:b/>')}
    <w:proofErr w:type="spellStart"/>${run('ac{1}')}
    <w:proofErr w:type="spellEnd"/>${run('{2}$ end', '<w:i/>')}
    <w:r><w:tab/><w:t>$x_1$</w:t><w:br/><w:t>Next</w:t></w:r></w:p>`);
  const plan = inspectDocx(raw);
  assert.deepEqual(
    plan.equations.map((e) => e.latex),
    ['\\frac{1}{2}', 'x_1'],
  );
  const result = plan.render();
  assert.equal(text(result), '中文 🦊  endNext');
  const s = markup(result);
  for (const tag of ['b', 'i', 'br', 'tab']) assert.match(s, new RegExp(`<w:${tag}/>`));
  assert.match(s, /<m:f>/);
  assert.match(s, /<m:sSub>/);
  assert.match(s, /xml:space="preserve"> end/);
});

test('random run boundaries produce identical visible text', () => {
  const original = String.raw`The $a^2$ and \(b_1\) terms give $\frac{1}{2}+x$. 中文`;
  for (let width = 1; width <= 21; width++) {
    const runs = [];
    for (let i = 0; i < original.length; i += width)
      runs.push(run(original.slice(i, i + width), i % 2 ? '<w:b/>' : ''));
    const result = inspectDocx(docx('<w:p>' + runs.join('') + '</w:p>')).render();
    assert.equal(text(result), 'The  and  terms give . 中文', 'width ' + width);
    assert.equal(inspectDocx(result).existing, 3);
  }
});

test('several matches sharing a run can be independently skipped and edited', () => {
  const raw = docx(p('[$a$] [$a$] [$x^2$]'));
  const draft = inspectDocx(raw);
  const partial = draft.render({ skip: [2], edits: { 3: '\\sqrt{y}' } });
  assert.equal(text(partial), '[] [$a$] []');
  assert.match(markup(partial), /<m:rad>/);
  assert.equal(inspectDocx(partial).existing, 2);
  assert.equal(inspectDocx(draft.render()).existing, 3);
  assert.deepEqual(draft.render({ skip: [1, 2, 3] }), raw);
  assert.throws(() => draft.render({ edits: { 1: '\\badcommand' } }));
});

test('display fences in three adjacent paragraphs become one equation', () => {
  for (const [open, close] of [
    ['$$', '$$'],
    ['\\[', '\\]'],
  ]) {
    const original = docx([open, ' \\frac{1}{2} ', close, 'next'].map(p).join(''));
    const plan = inspectDocx(original);
    assert.equal(plan.equations.length, 1);
    const doc = parseXML(markup(plan.render()));
    assert.equal(doc.getElementsByTagNameNS(W, 'p').length, 2);
    assert.equal(doc.getElementsByTagNameNS(M, 'oMathPara').length, 1);
    assert.deepEqual(plan.render({ skip: [1] }), original);
  }
});

test('a table cell, bookmark or section boundary prevents paragraph joins', () => {
  const body =
    p('$$') +
    '<w:p><w:pPr><w:sectPr/></w:pPr>' +
    run('x') +
    '</w:p>' +
    p('$$') +
    '<w:tbl><w:tr><w:tc>' +
    p('\\[') +
    '</w:tc><w:tc>' +
    p('y') +
    p('\\]') +
    '</w:tc></w:tr></w:tbl>' +
    '<w:p>' +
    run('$z') +
    '<w:bookmarkStart w:id="1" w:name="Test"/>' +
    run('$') +
    '<w:bookmarkEnd w:id="1"/></w:p>';
  const original = docx(body);
  assert.equal(inspectDocx(original).equations.length, 0);
  assert.deepEqual(inspectDocx(original).render(), original);
});

test('existing native math, code, hidden runs, revision text and fields are left alone', () => {
  const native = convertLatex('x^2').omml;
  const raw = docx(`<w:p>${native}<w:ins>${run('$ins$')}</w:ins><w:del>${run('$del$')}</w:del>
    <w:hyperlink>${run('$link$')}</w:hyperlink>${run('$hidden$', '<w:vanish/>')}
    ${run('$code$', '<w:rStyle w:val="InlineCode"/>')}<w:r><w:fldChar w:fldCharType="begin"/></w:r></w:p>
    ${p('$field$')}<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r>${run('$yes$')}</w:p>
    <w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr>${run('$skip$')}</w:p>
    <w:sdt><w:sdtContent>${p('$control$')}</w:sdtContent></w:sdt>`);
  const plan = inspectDocx(raw);
  assert.equal(plan.existing, 1);
  assert.deepEqual(
    plan.equations.map((e) => e.latex),
    ['yes'],
  );
  const result = plan.render();
  assert.equal(inspectDocx(result).existing, 2);
  assert.equal(text(result), '$ins$$del$$link$$hidden$$code$$field$$skip$$control$');
  assert.deepEqual(inspectDocx(result).render(), result);
});

test('headers, footers, footnotes, endnotes and table cells are visited', () => {
  const parts = {
    'word/header1.xml': `<w:hdr ${NS}>${p('$h$')}</w:hdr>`,
    'word/footer2.xml': `<w:ftr ${NS}>${p('$f$')}</w:ftr>`,
    'word/footnotes.xml': `<w:footnotes ${NS}><w:footnote w:id="1">${p('$n$')}</w:footnote></w:footnotes>`,
    'word/endnotes.xml': `<w:endnotes ${NS}><w:endnote w:id="1">${p('$e$')}</w:endnote></w:endnotes>`,
  };
  const bytes = docx(`<w:tbl><w:tr><w:tc>${p('$t$')}</w:tc></w:tr></w:tbl>`, parts);
  const plan = inspectDocx(bytes);
  assert.deepEqual(
    plan.equations.map((e) => e.latex),
    ['t', 'e', 'f', 'n', 'h'],
  );
  const result = plan.render({ skip: [3] });
  assert.equal(markup(result, 'word/footer2.xml'), parts['word/footer2.xml']);
  assert.equal(inspectDocx(result).existing, 4);
});

test('media, comments, relationships, styles and custom XML are byte-preserved', () => {
  const raw = docx(p('area $A$'), {
    'word/media/image1.png': new Uint8Array([137, 80, 78, 71, 0, 3, 255]),
    'word/comments.xml': `<w:comments ${NS}>${p('unchanged $x$')}</w:comments>`,
    'customXml/item1.xml': '<data> hello </data>',
    'word/header2.xml': `<w:hdr ${NS}>${p('not touched')}</w:hdr>`,
  });
  const original = readDocx(raw).files;
  const result = readDocx(inspectDocx(raw).render()).files;
  assert.deepEqual(Object.keys(result), Object.keys(original));
  for (const key of Object.keys(original))
    if (key !== path) assert.deepEqual(result[key], original[key], key);
});

test('ordinary no-op and unsupported-only reports return exactly the input archive', () => {
  for (const content of ['No equations', '$\\unknown{x}$', '$10 and $20', '`$x$`']) {
    const raw = docx(p(content));
    assert.deepEqual(inspectDocx(raw).render(), raw);
  }
});

test('mixed valid and invalid equations preserve failed source', () => {
  const plan = inspectDocx(docx(p('$\\sqrtt{3}$ and $x$')));
  assert.ok(plan.equations[0].error);
  assert.equal(text(plan.render()), '$\\sqrtt{3}$ and ');
  const fixed = plan.render({ edits: { 1: '\\sqrt{3}' } });
  assert.equal(inspectDocx(fixed).existing, 2);
  assert.equal(text(fixed), ' and ');
});

test('XML namespace prefixes are not assumed', () => {
  const body = `<alt:document xmlns:alt="${W}"><alt:body><alt:p><alt:r><alt:t>Title $x$.</alt:t></alt:r></alt:p></alt:body></alt:document>`;
  const result = inspectDocx(pack({ ...base, [path]: body })).render();
  assert.equal(text(result), 'Title .');
  assert.equal(inspectDocx(result).existing, 1);
});

test('rejects unsafe or non-Word archives before conversion', () => {
  assert.throws(() => inspectDocx(new Uint8Array(6)), /unencrypted/);
  assert.throws(() => inspectDocx(pack({ 'word/document.xml': 'abc' })), /Missing/);
  for (const extra of ['_xmlsignatures/sig1.xml', 'word/vbaProject.bin', '../out', '/abs']) {
    assert.throws(() => inspectDocx(docx(p('text'), { [extra]: 'data' })), /Signed|Invalid/);
  }
  assert.throws(() => inspectDocx(pack({ ...base, [path]: '<!DOCTYPE root><root/>' })), /DTD/);
  assert.throws(
    () => inspectDocx(pack({ ...base, [path]: '<w:document xmlns:w="urn:other"/>' })),
    /Unsupported/,
  );
  assert.throws(() => inspectDocx(new Uint8Array(32 * 1024 * 1024 + 1)), /32 MiB/);
});

test('checked-in Word example is reproducible and fully repairable', () => {
  const input = readFileSync('examples/worksheet.docx');
  const expected = readFileSync('examples/worksheet.fixed.docx');
  const plan = inspectDocx(input);
  assert.equal(plan.equations.length, 16);
  assert.deepEqual(Buffer.from(plan.render()), expected);
  assert.equal(inspectDocx(expected).equations.length, 0);
  assert.equal(inspectDocx(expected).existing, 16);
});
