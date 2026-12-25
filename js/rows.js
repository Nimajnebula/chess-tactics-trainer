// One look for every list on the site: a row is a name, a line under it and, at the end, a number or what
// it does. A row that leads somewhere is one big target, edge to edge.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// title, text and end are plain words. lead: HTML in front, such as a small board. under: HTML below the
// words, such as a bar. href: an address. data: { set: 'pin' } makes it a button with data-set="pin".
export function rowHtml({ title, text = '', end = '', lead = '', under = '', href = '', data = null, cls = '', label = '' }) {
  const attrs = `class="item${cls ? ` ${cls}` : ''}"${label ? ` aria-label="${esc(label)}"` : ''}${Object.entries(data || {}).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}`;
  const inside = `${lead}<span class="item-main"><b>${esc(title)}</b>${text ? `<small>${esc(text)}</small>` : ''}${under}</span>${end ? `<em>${esc(end)}</em>` : ''}`;
  if (href) return `<li><a href="${esc(href)}" ${attrs}>${inside}</a></li>`;
  return data ? `<li><button type="button" ${attrs}>${inside}</button></li>` : `<li><div ${attrs}>${inside}</div></li>`;
}
export const rowsHtml = (rows, cls = '') => `<ul class="items${cls ? ` ${cls}` : ''}">${rows.map(rowHtml).join('')}</ul>`;
