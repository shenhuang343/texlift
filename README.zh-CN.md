<div align="center">
  <img alt="" src="web/icon.svg" width="58" height="58">
  <h1>TeXLift</h1>
  <p><strong>把现有 Word 文档里的 LaTeX 批量转成可编辑的原生公式。</strong><br>
  也可以粘贴 Markdown、从网页复制公式，或用命令行一次处理多个文件。</p>
  <p>
    <a href="https://shenhuang343.github.io/texlift/?example=worksheet&amp;lang=zh"><strong>在线试用 Word 示例</strong></a> ·
    <a href="https://shenhuang343.github.io/texlift/demo-zh.mp4">看 17 秒演示</a> ·
    <a href="https://shenhuang343.github.io/texlift/TeXLift-1.0.0.zip"><strong>下载离线包</strong></a> ·
    <a href="#命令行">命令行</a> ·
    <a href="README.md">English</a>
  </p>
  <a href="https://github.com/shenhuang343/texlift/actions/workflows/ci.yml"><img alt="自动化测试结果" src="https://github.com/shenhuang343/texlift/actions/workflows/ci.yml/badge.svg"></a>
</div>

[![左侧是高斯积分的 Markdown 原文，右侧可逐条检查生成的公式](docs/preview-zh.png)](https://shenhuang343.github.io/texlift/?lang=zh)

## 修复已有的 Word 文档

练习题的标题、表格和编号已经排好了，公式却还是 `$\Delta=b^2-4ac$` 这样的文字。TeXLift 会在原文档中查找公式。即使 Word 在复制粘贴时把同一个表达式拆成多个文字片段，也能合并识别。

1. 打开[中文版网页](https://shenhuang343.github.io/texlift/?lang=zh)，拖入 `.docx`。如需断网使用，下载并解压[离线包](https://shenhuang343.github.io/texlift/TeXLift-1.0.0.zip)，用新版浏览器打开 `TeXLift.html` 即可。也可以在网页底部点击「下载离线版」，单独保存 HTML 文件。
2. 逐条预览。点击铅笔修正 LaTeX，取消勾选即可保留原文。无法转换的公式会按原文保留。
3. 点击「下载 .docx」。在 Word 中打开新副本，点击公式就能继续编辑分子、分母、上下标等内容。

**对照示例** · [原始练习题](https://github.com/shenhuang343/texlift/raw/refs/heads/main/examples/worksheet.zh-CN.docx) · [转换后的练习题](https://github.com/shenhuang343/texlift/raw/refs/heads/main/examples/worksheet.zh-CN.fixed.docx) · [在线试试这 16 个公式](https://shenhuang343.github.io/texlift/?example=worksheet&lang=zh)

打开示例，滚动到**第 10 个公式**。取消勾选会显示 LaTeX 原文，重新勾选就能看到求根公式。下载后，可以在 Word 里试着修改分子。

<details>
<summary>并排查看两份 Word 文档的实际效果</summary>

| 转换前 | 转换后 |
| :---: | :---: |
| ![正文、表格和求根公式中的 LaTeX 原文](docs/before-zh.png) | ![转换后的 16 个原生公式，保留表格和练习题编号](docs/after-zh.png) |

两张图均由上方的 Word 文件经 LibreOffice 渲染。

</details>

<details>
<summary>查看原文和公式逐行对照的界面</summary>

![Word 文档的原文片段与对应的公式预览](docs/word-zh.png)

</details>

## 粘贴内容生成新文档

- **Markdown** 支持 `$...$`、`$$...$$`、`\(...\)`、`\[...\]` 和 `math` 围栏代码块。标题、列表、简单表格、加粗、斜体、代码和网页链接会转成 Word 对应的格式。普通代码区内的公式示例保留原样。
- **从网页复制**。部分 KaTeX 或 MathML 网页会把原始 LaTeX 放进剪贴板的隐藏标注。直接粘贴到编辑器，工具会尝试提取这部分内容。不同网站和浏览器提供的信息不同，转换前请核对公式附近的文字。
- **单个公式**。直接输入 `\frac{-b\pm\sqrt{b^2-4ac}}{2a}` 即可，无需添加定界符。每条转换成功的公式都可以单独复制为 LaTeX、MathML 或 Office Math XML。

从 ChatGPT、Claude 或 DeepSeek 整理含公式的回答时，可以先用回答自带的复制按钮，确认粘贴后原文保留了 LaTeX 定界符。若只得到重复的符号，可以试试直接框选网页内容复制。

还可以试试[高斯积分](https://shenhuang343.github.io/texlift/?lang=zh&example=gaussian)、[旋转矩阵](https://shenhuang343.github.io/texlift/?lang=zh&example=matrices)和[修正拼写错误](https://shenhuang343.github.io/texlift/?lang=zh&example=broken)。

## 命令行

从[离线包](https://shenhuang343.github.io/texlift/TeXLift-1.0.0.zip)中解压出 `texlift.mjs`，用 Node.js 20 或更新版本运行。无需执行 `npm install`，也无需安装 Word、Pandoc 或 TeX 发行版。

```sh
# 只列出匹配到的公式和位置，不写出文件
node texlift.mjs --check draft.docx

# 生成 draft.fixed.docx，保留第 2 和第 5 个公式的原文
node texlift.mjs draft.docx --skip 2,5

# 从 Markdown 生成一份讲义
node texlift.mjs notes.md -o handout.docx

# 批量处理多个章节
node texlift.mjs --out-dir converted chapter1.docx chapter2.docx

# 在支持此语法的终端里，用管道传入单个公式
echo '\sqrt{x^2+y^2}' | node texlift.mjs --formula - -o norm.docx
```

命令行不会覆盖已有文件。文档内含有价格时，可用 `--no-dollar` 关闭单美元符号识别。`--json` 输出中包含公式原文和位置信息，请留意报告中的隐私。

`--strict` 会阻止写出包含不支持公式的文件，其余文件仍会继续处理。退出码 `0` 表示完成，`1` 表示文件或参数出错，`2` 表示严格模式检测到无法转换的公式。没有定界符、定界符不成对的文字不在检测范围内。使用 `node texlift.mjs --help` 查看全部参数。

## JavaScript 接口

按[开发指南](CONTRIBUTING.md)克隆源码并运行 `npm ci`，即可导入 ES 模块。一次扫描的结果可以用不同选项导出多个独立副本。

```js
import { readFile, writeFile } from 'node:fs/promises';
import { inspectDocx, inspectMarkdown, convertLatex } from './src/index.js';

const plan = inspectDocx(await readFile('examples/worksheet.zh-CN.docx'));
console.table(plan.equations.map(({ id, paragraph, latex, error }) =>
  ({ id, paragraph, latex, error })
));
const output = plan.render({ skip: [2], edits: { 3: String.raw`\Delta = b^2 - 4ac` } });
await writeFile('reviewed.docx', output, { flag: 'wx' });

const note = inspectMarkdown('向量的模为 $\\sqrt{x^2+y^2}$。');
const { mathml, omml } = convertLatex(String.raw`\int_0^1 x^2\,dx`);
```

## 支持范围和限制

| 范围 | 说明 |
| --- | --- |
| 原生公式 | 分数、根式、上下标、求和、积分、极限、重音、矩阵、分段函数和常见对齐公式会转成 Word 的 OMML 结构。浏览器用 MathML 预览，实际字体、间距和分页以 Word 为准。 |
| 已有文档 | 扫描正文、表格、页眉、页脚、脚注和尾注里的普通文字。保留已有公式、图片、批注和不涉及转换的文档部件。没有任何替换时直接返回原文件内容。 |
| 跨段识别 | 支持跨相邻文字片段的公式。独立公式的起止定界符若分别占一段，可合并中间的简单段落。跳过域、内容控件、修订、超链接和复杂文字片段。 |
| 文件类型 | 支持 XML 编码为 UTF-8 的标准未加密 `.docx`。不支持旧版 `.doc`、签名文件、启用宏的文档或图片公式识别。 |
| Markdown 与 TeX | 接受数学表达式，不解析完整的 TeX 工程。暂不支持自定义宏、编号命令和部分样式。Markdown 图片只保留替代文字，不加载远程资源。 |
| 容量 | `.docx` 最大 32 MiB，文本最大 2 MiB，每份文档最多匹配 2,500 个公式，单个公式最多 8,192 个字符。另有解压后文件大小和 XML 大小限制。 |

**隐私**　文档解析、公式预览和导出均在本机完成。工具无统计脚本和文档上传接口。网页版由 GitHub Pages 提供，断网时可使用下载的 HTML 文件。输出文档可能保留原有元数据、外部链接和附件，请只打开可信文件。

## 参与项目

[开发指南](CONTRIBUTING.md)介绍了构建、测试和转换流程。遇到无法转换的公式，可以[提交 Issue](https://github.com/shenhuang343/texlift/issues/new/choose)，附上能复现问题的最小示例即可。请先删去私人信息。

[MIT 许可证](LICENSE) · 使用 [Temml](https://github.com/ronkok/Temml)、[markdown-it](https://github.com/markdown-it/markdown-it)、[xmldom](https://github.com/xmldom/xmldom) 和 [fflate](https://github.com/101arrowz/fflate)。发行文件内含第三方许可声明。

如果 TeXLift 帮你省下了重新录入公式的时间，欢迎给项目点一颗 Star。
