const copy = {
  title: ['LaTeX to ', '将 LaTeX 转为 '],
  word: ['Word equations', 'Word 公式'],
  end: ['', ''],
  intro: [
    'Drop a .docx or paste Markdown. Choose which formulas to make editable.',
    '拖入 .docx 或粘贴 Markdown，选择要转换成可编辑公式的内容。',
  ],
  open: ['Open file', '打开文件'],
  download: ['Download .docx', '下载 .docx'],
  working: ['Converting…', '转换中…'],
  help: ['How it works', '使用说明'],
  otherLanguage: ['中文', 'English'],
  star: ['Star on GitHub', 'GitHub 加星'],
  source: ['Source text', '原文'],
  examples: ['Examples', '示例'],
  worksheet: ['Word worksheet', 'Word 练习题'],
  gaussian: ['Gaussian integral', '高斯积分'],
  matrices: ['Rotation matrix', '旋转矩阵'],
  broken: ['Fix a typo', '修正拼写错误'],
  formula: ['Single formula', '单个公式'],
  bare: ['Delimiters optional', '无需添加定界符'],
  detect: ['Detect $…$', '识别 $…$'],
  original: ['Original', '原文件'],
  paste: ['Paste', '粘贴'],
  clear: ['Clear', '清空'],
  review: ['Equation preview', '公式预览'],
  none: ['Deselect all', '全不选'],
  all: ['Select all', '全选'],
  privacy: ['Files stay on your device. No uploads.', '文档在本机处理，不会上传。'],
  offline: ['Offline HTML', '下载离线版'],
  cli: ['Use the CLI', '命令行版'],
  drop: ['Drop a document here', '松开以打开文件'],
  close: ['Close', '关闭'],
  copy: ['Copy', '复制'],
  copyAs: ['Copy equation as', '复制公式'],
  edit: ['Edit equation', '编辑公式'],
  noDelim: ['LaTeX without delimiters', 'LaTeX 公式，无需定界符'],
  editNote: [
    'This change applies to the exported copy. The source stays intact.',
    '修改只用于导出的副本，原文保持不变。',
  ],
  apply: ['Apply edit', '应用修改'],
  cancel: ['Cancel', '取消'],
  reset: ['Reset', '还原'],
  guideTitle: ['How to use TeXLift', '如何使用 TeXLift'],
  docs: ['Read the documentation ↗', '阅读文档 ↗'],
  done: ['Got it', '知道了'],
  credits: ['Open-source software and font licenses', '开源软件和字体许可'],
  selected: [
    (n, total) => `${n} of ${total} selected`,
    (n, total) => `已选 ${n} / ${total} 个公式`,
  ],
  existing: [(n) => `${n} already editable`, (n) => `已有 ${n} 个原生公式`],
  issueCount: [(n) => `Review ${n} ${n === 1 ? 'issue' : 'issues'}`, (n) => `查看 ${n} 个问题`],
  showAll: ['Show all', '显示全部'],
  edited: ['Edited', '已修改'],
  skipped: ['Keep source', '保留原文'],
  inline: ['Inline', '行内'],
  display: ['Display', '独立'],
  fix: ['Needs review', '待修正'],
  empty: ['No LaTeX detected', '未检测到 LaTeX'],
  emptyMd: [
    'Try $x^2$ in a sentence, or use Single formula for an expression without delimiters.',
    '可以在句子中输入 $x^2$，也可以切换到「单个公式」输入无定界符的表达式。',
  ],
  emptyDocx: [
    'Only delimited LaTeX in ordinary text can be converted. Images and existing equations are left alone.',
    '仅转换普通文字中带定界符的 LaTeX。图片和已有的公式不会被替换。',
  ],
  mdHint: [
    'Paste Markdown with $inline$ or $$display$$ math…',
    '粘贴含 $行内公式$ 或 $$独立公式$$ 的 Markdown…',
  ],
  formulaHint: ['Enter LaTeX, e.g. \\frac{a}{b}', '输入 LaTeX，例如 \\frac{a}{b}'],
  wait: ['Reading…', '读取中…'],
  more: ['Show more', '加载更多'],
  recovered: [
    'Recovered LaTeX from the copied selection. Check the surrounding text.',
    '已提取复制内容中的 LaTeX，请检查周围的文字。',
  ],
  copied: ['Copied to clipboard', '已复制到剪贴板'],
  manualCopy: [
    'Press Ctrl/Cmd + C to copy the selected text.',
    '请按 Ctrl / Cmd + C 复制选中的文字。',
  ],
  manualPaste: [
    'Paste directly into the editor with Ctrl/Cmd + V.',
    '请在左侧编辑器中按 Ctrl / Cmd + V 粘贴。',
  ],
  saved: [
    'Download started. Open the new file to check the equations.',
    '已开始下载。请打开新文档检查公式。',
  ],
  invalidFile: [
    'Open one .docx, .md, .markdown or .txt file.',
    '请选择一个 .docx、.md、.markdown 或 .txt 文件。',
  ],
  fileSize: [
    'The size limit is 32 MiB for DOCX and 2 MiB for text.',
    'DOCX 最大 32 MiB，文本最大 2 MiB。',
  ],
  loadingFail: ['Could not open this file.', '无法打开此文件。'],
  timeout: [
    'Processing stopped. Try a smaller file or reload TeXLift.',
    '处理已停止。请尝试较小的文件，或重新打开 TeXLift。',
  ],
  replace: [
    'Replace your current work? Download a copy first if you need it.',
    '要替换当前内容吗？如需保留，请先下载副本。',
  ],
  line: [(n) => `Line ${n}`, (n) => `第 ${n} 行`],
  para: [(n) => `Paragraph ${n}`, (n) => `第 ${n} 段`],
  select: [(n) => `Convert equation ${n}`, (n) => `转换第 ${n} 个公式`],
  list: ['Matched text', '匹配的原文'],
  guide: [
    [
      [
        'Repair a Word file',
        'Drop a .docx here or use Open file. The left pane lists matching text from the document. The original file stays intact.',
      ],
      [
        'Paste Markdown or one formula',
        'Use $...$, $$...$$, \\(...\\) or \\[...\\]. Turn off single dollars for documents with prices. Single formula mode also accepts bare LaTeX.',
      ],
      [
        'Review the matches',
        'Uncheck an item to keep its original text. Use the pencil to correct LaTeX. Unrecognized equations stay as text. The preview uses MathML and may look different in Word.',
      ],
      [
        'Save a new document',
        'Open the download in Word and click a converted equation to edit it. No uploads or telemetry. TeXLift does not remove links, metadata or attachments already in the file. Only open documents you trust.',
      ],
    ],
    [
      [
        '修复 Word 文档',
        '拖入 .docx 或点击「打开文件」。左侧显示匹配到的原文片段，原文件保持不变。',
      ],
      [
        '粘贴 Markdown 或单个公式',
        '支持 $...$、$$...$$、\\(...\\) 和 \\[...\\]。含有价格的文档可以关闭单美元符号识别。「单个公式」模式也支持无定界符的 LaTeX。',
      ],
      [
        '逐条预览',
        '取消勾选即可保留原文。用铅笔按钮修正 LaTeX。无法转换的公式会保留为文字。这里用 MathML 预览，和 Word 排版可能略有差异。',
      ],
      [
        '另存为新文档',
        '在 Word 中打开下载的副本，点击公式即可编辑。工具不会上传文档或发送统计数据，也不会清除文档中已有的链接、元数据或附件。请只打开来自可信来源的文档。',
      ],
    ],
  ],
};

const lang = new URLSearchParams(location.search).get('lang');
let index =
  lang === 'zh' ? 1 : lang === 'en' ? 0 : navigator.language.toLowerCase().startsWith('zh') ? 1 : 0;
export const isChinese = () => index === 1;
export function t(key, ...args) {
  const entry = copy[key][index];
  return typeof entry === 'function' ? entry(...args) : entry;
}
export function localize(toggle = false) {
  if (toggle) index = 1 - index;
  document.documentElement.lang = index ? 'zh-CN' : 'en';
  document.getElementById('language').lang = index ? 'en' : 'zh-CN';
  document.title = index
    ? 'TeXLift · LaTeX 转可编辑 Word 公式'
    : 'TeXLift — LaTeX to editable Word equations';
  document.querySelectorAll('[data-t]').forEach((el) => {
    el.textContent = t(el.dataset.t);
  });
  document.querySelectorAll('[data-a]').forEach((el) => {
    el.title = t(el.dataset.a);
    el.setAttribute('aria-label', el.title);
  });
  for (const id of ['guide', 'language'])
    document
      .getElementById(id)
      .setAttribute('aria-label', t(id === 'guide' ? 'help' : 'otherLanguage'));
  document.querySelector('.github').setAttribute('aria-label', t('star'));
  const body = document.getElementById('guideBody');
  body.replaceChildren();
  for (const [title, detail] of t('guide')) {
    const h = document.createElement('h3');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = detail;
    body.append(h, p);
  }
  const docs =
    'https://github.com/shenhuang343/texlift' + (index ? '/blob/main/README.zh-CN.md' : '');
  document.getElementById('docs').href = docs;
  document.getElementById('cli').href = docs + (index ? '#命令行' : '#command-line');
}
