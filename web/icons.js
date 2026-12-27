const paths = {
  help: 'M9.2 9a3 3 0 1 1 4.8 2.4c-1.2.9-2 1.2-2 2.8M12 17h.01 M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 0 1 19 0',
  world: 'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 0 1 19 0 M2.5 12h19M12 2.5q-8 9.5 0 19q8-9.5 0-19',
  arrow: 'M5 19 19 5M6 5h13v13',
  folder:
    'M3 18V6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v1M3 18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-1.5L22 11H5.5Z',
  download: 'M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3M12 3v12M7 10l5 5 5-5',
  code: 'm7 6-6 6 6 6M17 6l6 6-6 6M14 4l-4 16',
  sigma: 'M19 7V4H5l8 8-8 8h14v-3',
  file: 'M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM14 2v6h5M8 12h7m-7 4h7',
  chevron: 'm6 9 6 6 6-6',
  integral: 'M18 4c-1-2-5-2-5.5 1L10 19c-.5 3-4 3-5 1',
  matrix: 'M6 3H3v18h3M18 3h3v18h-3M8 8h1m6 0h1M8 16h1m6 0h1',
  wrench: 'm20 5-5 5-2-2 5-5a6 6 0 0 0-8 7L3 17a2.8 2.8 0 1 0 4 4l7-7a6 6 0 0 0 6-9Z',
  paste:
    'M8 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 3h8v4H8ZM9 12h6M9 16h5',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  scan: 'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3M7 12l3 3 7-7',
  checkcircle: 'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 0 1 19 0M7.8 12l2.8 2.8 5.6-5.6',
  shield: 'm12 2 8 3v6q0 7-8 11-8-4-8-11V5ZM8.5 11.5l2.5 2.5 5-5',
  x: 'm6 6 12 12M6 18 18 6',
  warning: 'M12 9v4M12 17h.01M10.3 4 2 18a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3L13.7 4a2 2 0 0 0-3.4 0Z',
  copy: 'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM16 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1',
  edit: 'M4 16 16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1ZM14 6l4 4',
  terminal: 'm4 6 6 6-6 6M13 18h7',
};

export function icon(name) {
  const i = document.createElement('i');
  i.dataset.i = name;
  draw(i);
  return i;
}
function draw(el) {
  const name = el.dataset.i;
  el.setAttribute('aria-hidden', 'true');
  // Only static SVG path constants are inserted here.
  el.innerHTML =
    name === 'github'
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .8a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2.15c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.16.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.74.4-1.25.74-1.54-2.55-.3-5.24-1.27-5.24-5.68 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.38-5.26 5.67.42.36.78 1.06.78 2.14v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .8Z"/></svg>'
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
export function drawIcons() {
  document.querySelectorAll('i[data-i]').forEach(draw);
}
