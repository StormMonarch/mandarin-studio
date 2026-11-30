const shapes = {
  home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-6h6v6"/>',
  book:'<path d="M3 5c4-1 7 0 9 2 2-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2zM12 7v14"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
  chart:'<path d="M4 3v17h17M9 16v-4m5 4V8m5 8V5"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M9 3h6l.7 2.6 2.5 1 2.3.9 1.3 2.5-1.7 2 0 2.6 1.4 1.8-2.9 3.6-2.6-.5-2.3 1-.6 2h-4l-.9-2-2.3-1-2.6.5-2.9-3.6 1.4-1.8v-2.6l-1.7-2 1.3-2.5 2.3-.9 2.5-1z" transform="translate(2 1) scale(.83)"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  pen:'<path d="m4 20 4-.8L20 7l-3-3L5 16zM14 7l3 3"/>',
  match:'<path d="M7 3v18m10-18v18M3 7h8m2 10h8M3 17l18-10"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = shapes[name] ?? shapes.arrow;
  return svg;
}

export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined || value === null || value === false && !key.startsWith('aria-')) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') node.className = value;
    else if (key === 'value' || key === 'checked' || key === 'selected') node[key] = value;
    else node.setAttribute(key, value === true && !key.startsWith('aria-') ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}
export function replace(node, ...children) {
  node.replaceChildren(...children.flat(Infinity).filter(child => child != null && child !== false));
}
export const btn = (label, click, style = 'button', attrs = {}) =>
  el('button', { class: style, type: 'button', onClick: click, ...attrs }, label);
export const link = (label, path, style = 'text-link') =>
  el('a', { href: '#/' + path, class: style }, label);
export const pill = label => el('span', { class: 'pill' }, label);
export const box = (...children) => el('section', { class: 'panel' }, children);
export const row = (...children) => el('div', { class: 'row' }, children);
export const muted = text => el('p', { class: 'muted' }, text);
export const field = (label, control) => el('label', { class: 'field' }, label, control);
export const select = (choices, value, onChange) => el('select', { onChange }, choices.map(([id, label]) =>
  el('option', { value: id, selected: id === value }, label)));
export const formatBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
export const band = l => 'HSK ' + (l === '7-9' ? '7–9' : l);
export const date = ms => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(ms);
export function shuffle(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
