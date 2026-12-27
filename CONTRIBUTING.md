# Contributing to TeXLift

Bug reports, small fixes and examples are welcome in English or Chinese. 欢迎用中文提交问题和改进建议。

## Show a failing example

Use the [issue form](https://github.com/shenhuang343/texlift/issues/new/choose). Include the delimiters and say whether the problem occurs in the source scan, the browser preview, or the exported document. For an export issue, include the editor and version you used to open the file.

Try reproducing the issue in a new document with invented text. Word files may retain authors, comments, tracked changes, links and embedded objects. A few lines of source are often enough. Please keep personal documents and private reports out of public issues and commits.

## Build locally

Use Node.js 20 or newer with npm. CI runs on Node.js 24.

```sh
git clone https://github.com/shenhuang343/texlift.git
cd texlift
npm ci --ignore-scripts
npm test
npm run build
node dist/texlift.mjs --strict --check examples/worksheet.docx
```

Open `dist/TeXLift.html` directly in a browser. Rebuild after changing web or conversion code. The web worker, fonts, sample documents and license notices are bundled at build time. The command-line bundle is `dist/texlift.mjs`. The versioned ZIP combines both bundles, quick-start instructions, the license and checksums. Build artifacts stay out of the main branch.

## Test a change

```sh
npx --no-install playwright-core install chromium
npm run check
```

`npm run check` runs the Node tests, builds the standalone bundles, then opens the offline HTML in Chromium. Set `TEXLIFT_BROWSERS=chromium,firefox,webkit` to use all three engines after installing them with Playwright. On Linux the browser may also need system libraries. See [the CI workflow](.github/workflows/ci.yml) for the full setup.

- For a new TeX mapping, add a minimal case in `tests/math.test.js` and assert the corresponding Office Math element and its contents. Include a case for the part that previously failed.
- For document changes, check the surrounding text and formatting and run the output through `inspectDocx` again. See `tests/docx.test.js` and `tests/markdown.test.js`.
- Run `npm run examples` when document output changes. Inspect both language versions of the worksheet before committing regenerated fixtures. Check the table, list numbering and both display equations in a document editor.
- For UI changes, check a narrow and a wide screen in both languages. Set `TEXLIFT_CAPTURE=.artifacts` to keep screenshots from the browser test.
- For command-line changes, exercise `--check`, `--strict` and refusal to overwrite existing files. See `tests/cli.test.js`.

## Where to look

| Code | What it does |
| --- | --- |
| `src/delimiters.js`, `src/markdown.js` | Match delimited expressions, preserve code and turn Markdown tokens into document blocks. |
| `src/latex.js`, `src/office-math.js` | Parse with Temml, validate the MathML, then emit native Office Math structures. |
| `src/archive.js`, `src/docx.js` | Read the Word package, find safe runs and apply selected replacements to a fresh copy. |
| `src/review.js`, `src/document.js` | Track editable matches and write new Word documents. |
| `src/index.js`, `src/cli.js` | Expose the library and command-line interface. |
| `web/` | Run conversions in a worker, recover annotated math from clipboard selections and review matches. |

Keep processing local. The standalone application must work without fetches, remote fonts or analytics. Unsupported expressions should stay readable in the output. In a pull request, describe the user-visible change and how you tested it.
