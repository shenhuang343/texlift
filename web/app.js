import { request, stop } from './bridge.js';
import { recover, readClipboard } from './clipboard.js';
import { highlight } from './editor.js';
import { drawIcons } from './icons.js';
import { localize, t, isChinese } from './strings.js';
import { excerpt, showMath, originalItem, editedItem, renderReview } from './review.js';

const $ = (name) => document.getElementById(name);
const input = $('input');
const pageSize = 36;
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const samples = EXAMPLES;
const blank = (kind = 'markdown') => ({
  kind,
  name: '',
  text: '',
  bytes: null,
  sample: '',
  dirty: false,
  equations: [],
  existing: 0,
  skip: new Set(),
  edits: new Map(),
  limit: pageSize,
  problemsOnly: false,
  busy: false,
  failed: false,
  exporting: false,
});
let state = blank();
const drafts = new Map();
let epoch = 0;
let timer;
let toastTimeout;
let currentId;
let editNumber = 0;
let preview;
let inFlight = false;

function toast(message) {
  clearTimeout(toastTimeout);
  $('toast').hidden = false;
  $('toast').textContent = message;
  toastTimeout = setTimeout(() => {
    $('toast').hidden = true;
  }, 3400);
}

function report(error) {
  $('error').hidden = false;
  $('error').querySelector('span').textContent =
    error.message === 'WORKER_STOP' ? t('timeout') : error.message;
}

function paintSource() {
  const word = state.kind === 'docx';
  const formula = state.kind === 'formula';
  for (const id of ['types', 'editor', 'paste']) $(id).hidden = word;
  for (const id of ['docxName', 'occurrences', 'original']) $(id).hidden = !word;
  $('docxName').querySelector('strong').textContent = state.name;
  for (const kind of ['markdown', 'formula'])
    $(kind).setAttribute('aria-pressed', String(kind === state.kind));
  $('dollarLabel').hidden = formula;
  $('formulaHint').hidden = !formula;
  if (input.value !== state.text) input.value = state.text;
  input.placeholder = t(formula ? 'formulaHint' : 'mdHint');
  highlight(formula);
}

async function read(next, currentEpoch, newFile) {
  inFlight = true;
  try {
    const response = await request('read', {
      kind: next.kind,
      bytes: next.bytes,
      text: next.text,
      singleDollar: $('dollar').checked,
    });
    if (currentEpoch !== epoch) return;
    for (const id of [...next.edits.keys(), ...next.skip]) {
      if (response.equations[id - 1]?.raw !== next.equations[id - 1]?.raw) {
        next.edits.delete(id);
        next.skip.delete(id);
      }
    }
    if (newFile) {
      drafts.clear();
      $('results').scrollTop = $('occurrences').scrollTop = 0;
      input.scrollTop = input.scrollLeft = 0;
    }
    state = next;
    if (state.kind !== 'docx') {
      state.text = response.source;
      state.bytes = null;
    }
    state.equations = response.equations;
    state.existing = response.existing;
    state.failed = false;
    state.busy = false;
    $('error').hidden = true;
    paintSource();
  } catch (error) {
    if (currentEpoch !== epoch) return;
    state.busy = false;
    state.failed = true;
    if (state === next) {
      state.equations = [];
      state.existing = 0;
    }
    report(error);
    // If a file is invalid, restore the previous plan in the worker.
    if (next !== state && state.text + state.name !== '') {
      try {
        await request('read', {
          kind: state.kind,
          bytes: state.bytes,
          text: state.text,
          singleDollar: $('dollar').checked,
        });
        if (currentEpoch === epoch) state.failed = false;
      } catch {
        /* Keep download disabled until the next valid scan. */
      }
    }
  } finally {
    if (currentEpoch === epoch) {
      inFlight = false;
      renderReview(state);
    }
  }
}

function inspect(next = state, { delay = 0, newFile = false } = {}) {
  const id = ++epoch;
  clearTimeout(timer);
  if (inFlight) stop();
  state.busy = true;
  $('summary').textContent = t('wait');
  $('download').disabled = true;
  $('results').setAttribute('aria-busy', 'true');
  if (delay) timer = setTimeout(() => read(next, id, newFile), delay);
  else read(next, id, newFile);
}

function example(name) {
  const next = blank(name === 'worksheet' ? 'docx' : 'markdown');
  next.sample = name;
  if (name === 'worksheet') {
    next.name = isChinese() ? 'worksheet.zh-CN.docx' : 'worksheet.docx';
    next.bytes = Uint8Array.from(atob(samples.worksheet[isChinese() ? 1 : 0]), (c) =>
      c.charCodeAt(0),
    );
  } else if (name === 'broken') {
    next.text = isChinese()
      ? '# 修正公式\n\n用铅笔按钮将 sqrtt 改为 sqrt。\n\n$$\\sqrtt{x^2+y^2}$$\n\n另一个公式 $a^2+b^2=c^2$ 可以直接使用。'
      : '# Correct a typo\n\nUse the pencil to change sqrtt to sqrt.\n\n$$\\sqrtt{x^2+y^2}$$\n\nThis equation is ready: $a^2+b^2=c^2$.';
  } else next.text = samples[name][isChinese() ? 1 : 0];
  return next;
}

function allowReplace() {
  return (
    !(state.dirty || [...drafts.values()].some((item) => item.dirty)) ||
    window.confirm(t('replace'))
  );
}

let fileRequest = 0;
async function openFiles(files) {
  const file = files[0];
  if (files.length !== 1 || !/\.(docx|md|markdown|txt)$/i.test(file.name))
    return report(new Error(t('invalidFile')));
  const word = /\.docx$/i.test(file.name);
  if (file.size > (word ? 32 : 2) * 1024 ** 2) return report(new Error(t('fileSize')));
  if (!allowReplace()) return;
  const id = ++fileRequest;
  const next = blank(word ? 'docx' : 'markdown');
  next.name = file.name;
  try {
    next.bytes = new Uint8Array(await file.arrayBuffer());
    if (id === fileRequest) inspect(next, { newFile: true });
  } catch {
    report(new Error(t('loadingFail')));
  }
}

function sourceChanged() {
  state.text = input.value;
  state.sample = '';
  state.dirty = true;
  state.problemsOnly = false;
  state.limit = pageSize;
  highlight(state.kind === 'formula');
  inspect(state, { delay: 160 });
}

function insert(text) {
  if (state.sample && !state.dirty) input.value = text;
  else input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
  sourceChanged();
  input.focus();
}

function download(bytes, name) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([bytes], { type: WORD }));
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function exportFile() {
  if ($('download').disabled) return;
  const draft = state;
  const id = epoch;
  const { name, sample, kind } = state;
  const stem =
    name.replace(/\.[^.]+$/, '') || sample || (kind === 'formula' ? 'equation' : 'notes');
  const path = stem + (kind === 'docx' ? '.fixed.docx' : '.docx');
  const edits = Object.fromEntries([...draft.edits].map(([key, value]) => [key, value.latex]));
  draft.exporting = true;
  renderReview(state);
  try {
    const result = await request('export', { selection: { skip: [...draft.skip], edits } });
    download(result, path);
    if (id === epoch) draft.dirty = false;
    toast(t('saved'));
  } catch (error) {
    report(error);
  } finally {
    draft.exporting = false;
    renderReview(state);
  }
}

function toggleMenu(open) {
  $('sampleMenu').hidden = !open;
  $('examples').setAttribute('aria-expanded', String(open));
}

async function updateEdit() {
  const n = ++editNumber;
  const original = originalItem(state, currentId);
  const latex = $('tex').value.trim();
  const box = $('live');
  $('save').disabled = true;
  box.classList.remove('warn');
  try {
    const result = await request('preview', { latex, display: original.display });
    if (n !== editNumber) return;
    preview = { ...original, ...result, latex, error: null };
    showMath(box, result.mathml);
    $('save').disabled = false;
  } catch (error) {
    if (n !== editNumber) return;
    box.classList.add('warn');
    box.textContent = error.message === 'WORKER_STOP' ? t('timeout') : error.message;
  }
}

function edit(id) {
  currentId = id;
  const item = editedItem(state, id);
  $('editHeading').textContent = t('edit') + ' #' + id;
  excerpt(item, $('context'));
  $('tex').value = item.latex;
  $('editDialog').showModal();
  $('tex').focus();
  updateEdit();
}

function saveEdit() {
  if ($('save').disabled) return;
  const original = originalItem(state, currentId);
  if (preview.latex === original.latex) state.edits.delete(currentId);
  else state.edits.set(currentId, preview);
  state.skip.delete(currentId);
  state.dirty = true;
  $('editDialog').close();
  renderReview(state);
}

function copyFormat(format) {
  document.querySelectorAll('[data-copy]').forEach((el) => {
    if (el.closest('.copy-tabs'))
      el.setAttribute('aria-pressed', String(el.dataset.copy === format));
  });
  $('copyText').value = editedItem(state, currentId)[format];
}

function reviewAction(event) {
  const el = event.target.closest('button');
  if (!el || state.busy) return;
  if (el.dataset.edit) edit(Number(el.dataset.edit));
  else if (el.dataset.copy) {
    currentId = Number(el.dataset.copy);
    copyFormat('latex');
    $('copyDialog').showModal();
  } else if (el.id.startsWith('more')) {
    state.limit += pageSize;
    renderReview(state);
  }
}

function setup() {
  drawIcons();
  localize();
  $('offline').hidden = !/^https?:$/.test(location.protocol);
  $('open').onclick = () => $('file').click();
  $('file').onchange = (e) => {
    if (e.target.files.length) openFiles([...e.target.files]);
    e.target.value = '';
  };
  $('download').onclick = exportFile;
  $('original').onclick = () => download(state.bytes, state.name);
  input.oninput = sourceChanged;
  input.onpaste = (e) => {
    const data = e.clipboardData;
    if (!data) return;
    const text = data.getData('text/plain');
    const recovered = recover(data.getData('text/html'), text, state.kind === 'formula');
    if (recovered || (state.sample && text)) {
      e.preventDefault();
      insert(recovered || text);
      if (recovered) toast(t('recovered'));
    }
  };
  $('paste').onclick = async () => {
    const draft = state;
    try {
      const { text, recovered } = await readClipboard(state.kind === 'formula');
      if (draft !== state || !(recovered || text)) return;
      insert(recovered || text);
      if (recovered) toast(t('recovered'));
    } catch {
      input.focus();
      toast(t('manualPaste'));
    }
  };
  for (const kind of ['formula', 'markdown'])
    $(kind).onclick = () => {
      if (kind === state.kind) return;
      drafts.set(state.kind, state);
      const next = drafts.get(kind) || blank(kind);
      drafts.delete(kind);
      if (!next.text && kind === 'formula' && !next.dirty) {
        next.text = '\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}';
        next.sample = 'quadratic';
      }
      state = next;
      paintSource();
      inspect();
      input.focus();
      if (state.sample) input.select();
    };
  $('clear').onclick = () => {
    if (state.dirty && !window.confirm(t('replace'))) return;
    const next = blank(state.kind === 'formula' ? 'formula' : 'markdown');
    state = next;
    paintSource();
    inspect();
    input.focus();
  };
  $('dollar').onchange = () => inspect();
  $('examples').onclick = () => toggleMenu($('sampleMenu').hidden);
  $('sampleMenu').onclick = (e) => {
    const name = e.target.closest('button')?.dataset.example;
    if (!name) return;
    toggleMenu(false);
    if (allowReplace()) inspect(example(name), { newFile: true });
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown')) toggleMenu(false);
    const close = e.target.closest('[data-close]');
    if (close) close.closest('dialog').close();
  });
  $('dismiss').onclick = () => {
    $('error').hidden = true;
  };
  $('guide').onclick = () => $('helpDialog').showModal();
  $('about').onclick = () => $('credits').showModal();
  $('language').onclick = () => {
    localize(true);
    if (
      state.sample &&
      ['gaussian', 'matrices', 'broken', 'worksheet'].includes(state.sample) &&
      !state.dirty &&
      !state.edits.size &&
      !state.skip.size
    ) {
      inspect(example(state.sample));
    } else {
      paintSource();
      renderReview(state);
    }
  };
  $('all').onclick = () => {
    if (state.busy) return;
    state.skip.clear();
    if ($('all').dataset.action === 'none') {
      for (const item of state.equations) {
        if (!editedItem(state, item.id).error) state.skip.add(item.id);
      }
    }
    state.dirty = true;
    renderReview(state);
  };
  $('issues').onclick = () => {
    state.problemsOnly = !state.problemsOnly;
    state.limit = pageSize;
    $('results').scrollTop = $('occurrences').scrollTop = 0;
    renderReview(state);
  };
  $('results').onchange = (e) => {
    const id = Number(e.target.dataset.select);
    if (!id) return;
    if (e.target.checked) state.skip.delete(id);
    else state.skip.add(id);
    state.dirty = true;
    renderReview(state);
  };
  $('results').onclick = $('occurrences').onclick = reviewAction;
  $('tex').oninput = updateEdit;
  $('save').onclick = saveEdit;
  $('reset').onclick = () => {
    $('tex').value = originalItem(state, currentId).latex;
    updateEdit();
  };
  document.querySelector('.copy-tabs').onclick = (e) => {
    if (e.target.dataset.copy) copyFormat(e.target.dataset.copy);
  };
  $('copyGo').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('copyText').value);
      $('copyDialog').close();
      toast(t('copied'));
    } catch {
      $('copyText').select();
      if (document.execCommand('copy')) {
        $('copyDialog').close();
        toast(t('copied'));
      } else window.alert(t('manualCopy'));
    }
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('sampleMenu').hidden) {
      toggleMenu(false);
      $('examples').focus();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      if ($('editDialog').open) saveEdit();
      else if (!document.querySelector('dialog[open]')) exportFile();
    }
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) $('drop').hidden = false;
    }
  });
  window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) $('drop').hidden = true;
  });
  window.addEventListener('drop', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    $('drop').hidden = true;
    if (!document.querySelector('dialog[open]')) openFiles([...e.dataTransfer.files]);
  });
  const initial = new URLSearchParams(location.search).get('example');
  const name = ['worksheet', 'matrices', 'broken'].includes(initial) ? initial : 'gaussian';
  inspect(example(name), { newFile: true });
}
setup();
