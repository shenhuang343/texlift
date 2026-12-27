# TeXLift

Convert LaTeX in **existing Word documents** or pasted Markdown into editable Word equations. Runs locally. No Word installation, API key or cloud converter required.

将 Word 文档里的 LaTeX 批量转换为可编辑的原生公式。支持保留原有段落、表格以及公式前后的文字样式，也可以从 Markdown 新建文档。

## Command line

Use Node.js 20 or newer.

```sh
git clone https://github.com/shenhuang343/texlift.git
cd texlift
npm ci
node src/cli.js --check draft.docx
node src/cli.js draft.docx
node src/cli.js notes.md -o report.docx
```

TeXLift writes a new file and never overwrites an existing one. Unsupported expressions stay in the text. Inspect the result before sharing. Run `node src/cli.js --help` for all options.

[MIT license](LICENSE)
