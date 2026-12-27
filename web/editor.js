const input = document.getElementById('input');
const numbers = document.getElementById('numbers');
const overlay = document.getElementById('highlight');

function syncScroll() {
  numbers.scrollTop = input.scrollTop;
  overlay.scrollTop = input.scrollTop;
  overlay.scrollLeft = input.scrollLeft;
}
input.addEventListener('scroll', syncScroll, { passive: true });

export function highlight(formula) {
  const text = input.value;
  const lines = text.split('\n');
  const large = text.length > 64000 || lines.length > 9999;
  input.classList.toggle('plain', large);
  overlay.hidden = large;
  numbers.textContent = large ? '' : lines.map((_, i) => i + 1).join('\n') + '\n ';
  if (large) return overlay.replaceChildren();

  const fragment = document.createDocumentFragment();
  const token = (content, style) => {
    if (style) {
      const span = document.createElement('span');
      span.className = style;
      span.textContent = content;
      fragment.append(span);
    } else fragment.append(content);
  };
  // Lightweight syntax color only. The worker performs the actual parse.
  let closing = '';
  let code = false;
  const ends = { $: '$', $$: '$$', '\\(': '\\)', '\\[': '\\]' };
  for (const line of lines) {
    if (/^```/.test(line)) code = !code;
    if (!formula && (code || /^```/.test(line))) token(line);
    else if (!formula && !closing && /^#{1,6}\s/.test(line)) token(line, 'heading');
    else {
      let start = 0;
      const color = () => (closing || formula ? 'math' : '');
      for (const match of line.matchAll(/\$\$?|\u005c(?:[\[\]()$]|[a-zA-Z]+)/g)) {
        token(line.slice(start, match.index), color());
        const cmd = match[0];
        if (cmd === closing) {
          closing = '';
          token(cmd, 'fence');
        } else if (Object.hasOwn(ends, cmd) && !closing) {
          closing = ends[cmd];
          token(cmd, 'fence');
        } else token(cmd, 'macro');
        start = match.index + cmd.length;
      }
      token(line.slice(start), color());
      if (closing === '$' || closing === '\\)') closing = '';
    }
    token('\n');
  }
  overlay.replaceChildren(fragment);
  syncScroll();
}
