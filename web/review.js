import { icon } from './icons.js';
import { t } from './strings.js';

const $ = (name) => document.getElementById(name);
export function node(tag, className = '', text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function makeButton(name, action, id) {
  const button = node('button', 'icon');
  button.setAttribute('aria-label', `${t(action)} ${id}`);
  button.title = t(action);
  button.dataset[action] = id;
  button.append(icon(name));
  return button;
}

function empty(word, existing) {
  const box = node('div', 'empty');
  box.append(
    icon('sigma'),
    node('h3', '', t('empty')),
    node(
      'p',
      '',
      (existing ? t('existing', existing) + '. ' : '') + t(word ? 'emptyDocx' : 'emptyMd'),
    ),
  );
  return box;
}

function location(item) {
  if (item.part === 'formula') return t('formula');
  if (item.part === 'markdown') return t('line', item.line);
  return (
    (item.part === 'word/document.xml' ? '' : item.part.slice(5, -4) + ' · ') +
    t('para', item.paragraph)
  );
}

// The worker only sends MathML validated by checkMath. Import XML directly
// instead of interpreting it as HTML in the surrounding page.
export function showMath(el, mathml) {
  const doc = new DOMParser().parseFromString(mathml, 'application/xml');
  const math = doc.documentElement;
  if (math.localName !== 'math') throw new Error('Invalid MathML preview.');
  el.replaceChildren(document.importNode(math, true));
}

function equationRow(item, skipped, edited) {
  const row = node('div', 'eq');
  row.id = 'eq-' + item.id;
  const check = node('input', 'select');
  check.type = 'checkbox';
  check.checked = !skipped && !item.error;
  check.disabled = Boolean(item.error);
  check.dataset.select = item.id;
  check.setAttribute('aria-label', t('select', item.id));
  const inner = node('div', 'eq-inner');
  const meta = node('div', 'loc');
  const status = item.error
    ? t('fix')
    : skipped
      ? t('skipped')
      : t(item.display ? 'display' : 'inline');
  if (item.paragraph) meta.append(node('span', '', '#' + item.id), node('span', 'dot', '·'));
  meta.append(
    node('strong', '', status),
    node('span', 'dot', '·'),
    node('span', '', location(item)),
  );
  if (edited) meta.append(node('span', 'edited', t('edited')));
  const preview = node('div', 'math-area');
  preview.title = item.latex;
  inner.append(meta, preview);
  if (item.error) {
    row.classList.add('problem');
    preview.append(node('code', '', item.raw));
    inner.append(node('p', 'message', item.error));
  } else if (skipped) {
    row.classList.add('skip');
    preview.append(node('code', '', item.raw));
  } else {
    showMath(preview, item.mathml);
  }
  const actions = node('div', 'eq-actions');
  actions.append(makeButton('edit', 'edit', item.id));
  if (!item.error) actions.append(makeButton('copy', 'copy', item.id));
  row.append(check, inner, actions);
  return row;
}

export function excerpt(item, el) {
  el.replaceChildren(
    document.createTextNode(item.before),
    node('mark', '', item.raw),
    document.createTextNode(item.after),
  );
}

function occurrence(item) {
  const entry = node('button', 'occurrence');
  entry.dataset.edit = item.id;
  const text = node('code');
  excerpt(item, text);
  entry.append(node('span', '', `#${item.id}  ·  ${location(item)}`), text);
  return entry;
}

export const originalItem = (state, id) => state.equations[id - 1];
export const editedItem = (state, id) => state.edits.get(id) || originalItem(state, id);

export function renderReview(state) {
  const { equations, edits, skip, existing, kind, limit } = state;
  const word = kind === 'docx';
  const items = equations.map((item) => edits.get(item.id) || item);
  const errors = items.filter((item) => item.error);
  if (!errors.length) state.problemsOnly = false;
  const issues = state.problemsOnly;
  const shown = issues ? errors : items;
  const ready = items.length - errors.length;
  const selected = items.filter((item) => !item.error && !skip.has(item.id)).length;
  const results = $('results');
  const occurrences = $('occurrences');
  const focus = document.activeElement?.dataset.select;
  const y = results.scrollTop;
  const leftY = occurrences.scrollTop;
  const preview = document.createDocumentFragment();
  const sources = document.createDocumentFragment();

  for (const item of shown.slice(0, limit)) {
    preview.append(equationRow(item, skip.has(item.id), edits.has(item.id)));
    if (word) sources.append(occurrence(item));
  }
  if (shown.length > limit) {
    const more = node('button', 'button more', t('more') + ` (${limit}/${shown.length})`);
    more.id = 'more';
    preview.append(more);
    if (word) {
      const extra = more.cloneNode(true);
      extra.id = 'moreSource';
      sources.append(extra);
    }
  }
  if (!items.length) {
    preview.append(empty(word, existing));
    if (word) sources.append(empty(word, existing));
  }
  results.classList.toggle('file-view', word);
  results.replaceChildren(preview);
  occurrences.replaceChildren(sources);
  if (word) alignRows();
  results.scrollTop = y;
  occurrences.scrollTop = leftY;
  if (focus) results.querySelector(`[data-select="${focus}"]`)?.focus({ preventScroll: true });
  $('total').textContent = String(shown.length);
  $('all').hidden = !ready || issues;
  $('all').textContent = t(ready === selected ? 'none' : 'all');
  $('all').dataset.action = ready === selected ? 'none' : 'all';
  $('summary').textContent = state.busy ? t('wait') : t('selected', selected, items.length);
  $('issues').hidden = !errors.length;
  $('issues').textContent = issues ? t('showAll') : t('issueCount', errors.length);
  $('format').hidden = Boolean(errors.length);
  $('format').textContent = existing ? t('existing', existing) : 'Word · OMML';
  $('download').disabled =
    state.busy ||
    state.failed ||
    state.exporting ||
    (word ? !selected : !state.text.trim() || (kind === 'formula' && !selected));
  $('download').querySelector('span').textContent = t(state.exporting ? 'working' : 'download');
  results.setAttribute('aria-busy', String(state.busy));
}

// Pair each original excerpt with its rendered equation on wide screens.
// Measure natural heights before writing the common height to avoid reflow
// on every row. Narrow screens scroll the stacked panes independently.
const wide = window.matchMedia('(min-width: 851px)');
function alignRows() {
  const left = Array.from($('occurrences').querySelectorAll('.occurrence'));
  if (!left.length) return;
  const right = Array.from($('results').querySelectorAll('.eq'));
  for (const element of [...left, ...right]) element.style.height = '';
  if (!wide.matches) return;
  const heights = left.map((row, i) => Math.max(row.offsetHeight, right[i].offsetHeight));
  heights.forEach((h, i) => {
    left[i].style.height = right[i].style.height = h + 'px';
  });
}

const left = $('occurrences');
const right = $('results');
new ResizeObserver(alignRows).observe(right);
document.fonts.addEventListener('loadingdone', alignRows);
for (const [from, to] of [
  [left, right],
  [right, left],
]) {
  from.addEventListener(
    'scroll',
    () => {
      if (wide.matches && !left.hidden && Math.abs(from.scrollTop - to.scrollTop) > 1) {
        to.scrollTop = from.scrollTop;
      }
    },
    { passive: true },
  );
}
