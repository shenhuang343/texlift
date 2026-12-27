<div align="center">
  <img alt="" src="web/icon.svg" width="58" height="58">
  <h1>TeXLift</h1>
  <p><strong>Turn LaTeX inside an existing .docx into editable Word equations.</strong><br>
  You can also paste Markdown, copy math from a web page, or convert a whole folder with the CLI.</p>
  <p>
    <a href="https://shenhuang343.github.io/texlift/?example=worksheet&amp;lang=en"><strong>Try the Word demo</strong></a> ·
    <a href="https://shenhuang343.github.io/texlift/demo-en.mp4">17-second video</a> ·
    <a href="https://shenhuang343.github.io/texlift/TeXLift-1.0.0.zip"><strong>Download offline ZIP</strong></a> ·
    <a href="#command-line">CLI</a> ·
    <a href="README.zh-CN.md">简体中文</a>
  </p>
  <a href="https://github.com/shenhuang343/texlift/actions/workflows/ci.yml"><img alt="Test status" src="https://github.com/shenhuang343/texlift/actions/workflows/ci.yml/badge.svg"></a>
</div>

[![TeXLift showing four LaTeX expressions in a Markdown note beside their editable equation previews](docs/preview.png)](https://shenhuang343.github.io/texlift/?lang=en)

## Repair a Word document

You have a finished worksheet. The headings, table and numbering look right, but the formulas still say `$\Delta=b^2-4ac$`. TeXLift finds those expressions, even when Word has split the source across multiple formatting runs.

1. [Open TeXLift](https://shenhuang343.github.io/texlift/), then drop in your `.docx`. To work offline, extract the [offline ZIP](https://shenhuang343.github.io/texlift/TeXLift-1.0.0.zip) and open `TeXLift.html` in a modern browser. You can also save the HTML alone from the web app’s footer.
2. Review each match. Use the pencil to fix a typo, or uncheck a formula to keep its source. Unsupported expressions stay in the document as text.
3. Click **Download .docx**. Open the new file in Word and click a converted equation to edit the fraction, exponent or other individual parts.

**See the difference** · [Original worksheet](https://github.com/shenhuang343/texlift/raw/refs/heads/main/examples/worksheet.docx) · [Converted worksheet](https://github.com/shenhuang343/texlift/raw/refs/heads/main/examples/worksheet.fixed.docx) · [Try the same 16 equations online](https://shenhuang343.github.io/texlift/?example=worksheet&lang=en)

In the demo, scroll to **#10**. Uncheck it to see the literal LaTeX, then check it again to get the quadratic formula. Download the result to try editing the numerator in Word.

<details>
<summary>Compare the two Word files side by side</summary>

| Before | After |
| :---: | :---: |
| ![Worksheet with literal LaTeX in the prose, table and quadratic formula](docs/before.png) | ![The same worksheet with 16 editable equations, retaining the table and numbered exercises](docs/after.png) |

Both pages were rendered from the linked files in LibreOffice.

</details>

<details>
<summary>See the original Word text alongside each match</summary>

![TeXLift showing the original worksheet excerpts aligned with their equation previews](docs/word.png)

</details>

## Paste math into a new document

- **Markdown** supports `$...$`, `$$...$$`, `\(...\)`, `\[...\]` and fenced `math` blocks. Headings, lists, simple tables, emphasis, code and web links become Word content. Ordinary code spans and fences stay literal.
- **Web selections** can include a hidden TeX annotation. Paste a selection from a KaTeX page to recover its source when available. Check nearby text, since clipboard formatting varies by browser and site.
- **Single formula** accepts bare LaTeX such as `\frac{-b\pm\sqrt{b^2-4ac}}{2a}`. Use the copy button for the LaTeX, MathML or Office Math XML of any successful match.

For a math-heavy answer from ChatGPT, Claude or DeepSeek, try the answer’s Copy button first. Check that the pasted text contains the LaTeX delimiters. If the math comes through as duplicated symbols, try selecting the rendered answer and copying that instead.

Try the [Gaussian integral](https://shenhuang343.github.io/texlift/?example=gaussian&lang=en), a [rotation matrix](https://shenhuang343.github.io/texlift/?example=matrices&lang=en) or [a formula with a typo](https://shenhuang343.github.io/texlift/?example=broken&lang=en).

## Command line

Extract `texlift.mjs` from the [offline ZIP](https://shenhuang343.github.io/texlift/TeXLift-1.0.0.zip). The bundled CLI needs Node.js 20 or newer. No npm install, Word, Pandoc or TeX distribution is required.

```sh
# List matches and their locations without writing a document
node texlift.mjs --check draft.docx

# Write draft.fixed.docx and leave equations 2 and 5 as text
node texlift.mjs draft.docx --skip 2,5

# Create a document from Markdown
node texlift.mjs notes.md -o handout.docx

# Batch repair. Your shell expands the wildcard.
node texlift.mjs --out-dir converted chapters/*.docx

# Pipe one expression into a new document
echo '\sqrt{x^2+y^2}' | node texlift.mjs --formula - -o norm.docx
```

The CLI refuses to overwrite existing files. `--no-dollar` turns off single-dollar detection for documents with prices. `--json` includes the equation sources and locations, so treat reports as private.

`--strict` prevents writing each file with unsupported matches. Other inputs in the batch still run. Exit status `0` means completion, `1` indicates a file or usage error, and `2` signals a strict-mode failure. Undelimited or unmatched text is outside the scan. Run `node texlift.mjs --help` for all options.

## JavaScript API

From a [source checkout](CONTRIBUTING.md), run `npm ci` and import the ES module. A review plan can produce multiple independent exports.

```js
import { readFile, writeFile } from 'node:fs/promises';
import { inspectDocx, inspectMarkdown, convertLatex } from './src/index.js';

const plan = inspectDocx(await readFile('examples/worksheet.docx'));
console.table(plan.equations.map(({ id, paragraph, latex, error }) =>
  ({ id, paragraph, latex, error })
));
const output = plan.render({ skip: [2], edits: { 3: String.raw`\Delta = b^2 - 4ac` } });
await writeFile('reviewed.docx', output, { flag: 'wx' });

const note = inspectMarkdown('The norm is $\\sqrt{x^2+y^2}$.');
const { mathml, omml } = convertLatex(String.raw`\int_0^1 x^2\,dx`);
```

## Coverage and limits

| Area | Behavior |
| --- | --- |
| Native equations | Fractions, roots, scripts, sums, integrals, limits, accents, matrices, cases and common aligned expressions use Word's Office Math (OMML) structures. Preview uses MathML. Spacing, fonts and page breaks may differ in Word. |
| Existing documents | Scans ordinary text in the body, tables, headers, footers and notes. Existing equations, pictures, comments and unrelated package parts are retained. A no-op returns the original bytes. |
| Boundaries | A match may cross adjacent text runs. A standalone display can span simple paragraphs with the fences on separate lines. Fields, content controls, tracked revisions, hyperlinks and complex runs are skipped. |
| Document types | Standard unencrypted `.docx` files with UTF-8 XML. No binary `.doc`, signed files, macro-enabled documents, OCR, or conversion of equation images. |
| Markdown and TeX | Math fragments only. Custom macro definitions, numbering commands and some styling commands are unsupported. Markdown images become alt text. Remote assets are never fetched. |
| Limits | Up to 32 MiB per `.docx`, 2 MiB of text, 2,500 matches per document and 8,192 characters per formula. Additional limits apply to expanded ZIP and XML size. |

**Privacy.** Parsing, previews and exports run on your device. The app has no analytics or document upload endpoint. The hosted page is served by GitHub Pages. Keep the offline HTML for use without network access. Documents may still contain their original metadata, external links and attachments. Only open files you trust.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for the build, tests and a map of the conversion pipeline. If a formula fails, [open an issue](https://github.com/shenhuang343/texlift/issues/new/choose) with a minimal example and remove private information first.

[MIT](LICENSE) · Built with [Temml](https://github.com/ronkok/Temml), [markdown-it](https://github.com/markdown-it/markdown-it), [xmldom](https://github.com/xmldom/xmldom) and [fflate](https://github.com/101arrowz/fflate). Bundles include the applicable third-party licenses.

If TeXLift saved you a round of retyping, consider giving the project a star.
