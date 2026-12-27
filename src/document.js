import { pack } from './archive.js';
import { xml, NS, W, R, PKG } from './xml.js';
import { displayEquation } from './office-math.js';

const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const contentTypes =
  decl +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="${type}document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="${type}styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="${type}numbering+xml"/>
</Types>`;

function relationships(entries) {
  return (
    decl +
    `<Relationships xmlns="${PKG}">` +
    entries
      .map(
        ([kind, target], i) =>
          `<Relationship Id="rId${i + 1}" Type="${R}/${kind}" Target="${xml(target)}"${kind === 'hyperlink' ? ' TargetMode="External"' : ''}/>`,
      )
      .join('') +
    '</Relationships>'
  );
}

function style(id, name, pPr, rPr) {
  return `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>
    <w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
    <w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;
}

const mono = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="Microsoft YaHei"/>';
const headings = [36, 30, 26, 24, 23, 22]
  .map((size, i) =>
    style(
      `Heading${i + 1}`,
      `heading ${i + 1}`,
      `<w:keepNext/><w:keepLines/><w:spacing w:before="${i ? 220 : 280}" w:after="100"/><w:outlineLvl w:val="${i}"/>`,
      `<w:b/><w:color w:val="000000"/><w:sz w:val="${size}"/>`,
    ),
  )
  .join('');

const styles =
  decl +
  `<w:styles xmlns:w="${W}">
  <w:docDefaults><w:rPrDefault><w:rPr>
    <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Arial"/>
    <w:color w:val="151921"/><w:sz w:val="23"/><w:szCs w:val="23"/>
  </w:rPr></w:rPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/><w:qFormat/>
    <w:pPr><w:widowControl/><w:spacing w:after="140" w:line="290" w:lineRule="auto"/></w:pPr>
  </w:style>
  ${style('Title', 'Title', '<w:keepNext/><w:spacing w:after="240"/>', '<w:b/><w:color w:val="000000"/><w:sz w:val="48"/>')}
  ${headings}
  ${style('Equation', 'Equation', '<w:spacing w:before="90" w:after="200"/><w:jc w:val="center"/>', '<w:sz w:val="26"/>')}
  ${style('Quote', 'Quote', '<w:ind w:left="360" w:right="360"/>', '<w:color w:val="374455"/>')}
  ${style('Code', 'Code', '<w:spacing w:before="60" w:after="120" w:line="270" w:lineRule="auto"/>', mono + '<w:sz w:val="20"/>')}
  ${style('TableText', 'Table Text', '<w:spacing w:before="55" w:after="55" w:line="270" w:lineRule="auto"/>', '<w:sz w:val="21"/>')}
  <w:style w:type="character" w:styleId="InlineCode"><w:name w:val="Inline Code"/><w:rPr>${mono}<w:sz w:val="20"/></w:rPr></w:style>
</w:styles>`;

function numbering(lists) {
  const templates = ['bullet', 'decimal'].map(
    (format, i) =>
      `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="singleLevel"/>
      <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${format}"/>
      <w:lvlText w:val="${i ? '%1.' : '•'}"/><w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="420" w:hanging="360"/></w:pPr></w:lvl>
    </w:abstractNum>`,
  );
  const instances = lists.map(
    ({ ordered, start }, i) =>
      `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${ordered ? 1 : 0}"/>
    <w:lvlOverride w:ilvl="0"><w:startOverride w:val="${start}"/></w:lvlOverride></w:num>`,
  );
  return (
    decl + `<w:numbering xmlns:w="${W}">${templates.join('')}${instances.join('')}</w:numbering>`
  );
}

function textRun({ text, bold, italic, strike, code, link }) {
  if (!text) return '';
  const props =
    (code ? '<w:rStyle w:val="InlineCode"/>' : '') +
    (bold ? '<w:b/>' : '') +
    (italic ? '<w:i/>' : '') +
    (strike ? '<w:strike/>' : '') +
    (link ? '<w:color w:val="166457"/><w:u w:val="single"/>' : '') +
    (code ? '<w:shd w:val="clear" w:fill="EEF1F4"/>' : '');
  const body = text
    .split(/(\n|\t)/)
    .map((part) => {
      if (part === '\n') return '<w:br/>';
      if (part === '\t') return '<w:tab/>';
      return part ? `<w:t xml:space="preserve">${xml(part)}</w:t>` : '';
    })
    .join('');
  const run = `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${body}</w:r>`;
  return link ? `<w:hyperlink r:id="rId${link}">${run}</w:hyperlink>` : run;
}

function paragraph(block, changes) {
  const { children, num, depth, align } = block;
  const single = children.length === 1 && children[0].equation;
  const centered = single?.display && changes.has(single.id) && !depth;
  const id = centered ? 'Equation' : block.style || 'Normal';
  const pPr =
    `<w:pStyle w:val="${id}"/>` +
    (num ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${num}"/></w:numPr>` : '') +
    (depth ? `<w:ind w:left="${depth * 420}"${num ? ' w:hanging="360"' : ''}/>` : '') +
    (align && !centered ? `<w:jc w:val="${align}"/>` : '');
  const body = children
    .map((item) => {
      const omml = item.equation && changes.get(item.equation.id);
      if (omml) return centered ? displayEquation(omml) : omml;
      return textRun({ ...item, text: item.equation?.raw || item.text });
    })
    .join('');
  return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
}

function table(rows, changes) {
  const count = Math.max(...rows.map((row) => row.length));
  const width = Math.floor(9360 / count);
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="single" w:sz="5" w:color="D9D9D9"/>`)
    .join('');
  const grid = `<w:gridCol w:w="${width}"/>`.repeat(count);
  const body = rows
    .map((row, i) => {
      const cells = row
        .map(
          (cell) => `<w:tc><w:tcPr>
      <w:tcW w:w="${width}" w:type="dxa"/><w:shd w:val="clear" w:fill="${i === 0 ? 'E2EBF4' : i % 2 ? 'FFFFFF' : 'F6F8FA'}"/>
      <w:vAlign w:val="center"/></w:tcPr>${paragraph(cell, changes)}</w:tc>`,
        )
        .join('');
      return `<w:tr><w:trPr>${i === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${cells}</w:tr>`;
    })
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders>
    <w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="125" w:type="dxa"/>
    <w:bottom w:w="45" w:type="dxa"/><w:right w:w="125" w:type="dxa"/></w:tblCellMar>
  </w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`;
}

export function buildDocument({ blocks, lists, links }, changes) {
  const body = blocks
    .map((block) => (block.rows ? table(block.rows, changes) : paragraph(block, changes)))
    .join('');
  const document =
    decl +
    `<w:document ${NS}><w:body>${body || '<w:p/>'}
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/>
    <w:pgMar w:top="1260" w:right="1440" w:bottom="1260" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr></w:body></w:document>`;
  return pack({
    '[Content_Types].xml': contentTypes,
    '_rels/.rels': relationships([['officeDocument', 'word/document.xml']]),
    'word/document.xml': document,
    'word/styles.xml': styles,
    'word/numbering.xml': numbering(lists),
    'word/_rels/document.xml.rels': relationships([
      ['styles', 'styles.xml'],
      ['numbering', 'numbering.xml'],
      ...links.map((url) => ['hyperlink', url]),
    ]),
  });
}
