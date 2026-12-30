// Every slider registers here, so MIDI, automation and presets can all drive it the same way.
export const controls = new Map(), watchers = new Set();
export function slider(box, id, label, min, max, val, step, def, on) {
  const d = document.createElement('div'); d.className = 's'; const l = document.createElement('label'), o = document.createElement('output'), i = document.createElement('input');
  i.type = 'range'; i.id = l.htmlFor = 'p-' + id; l.textContent = label; Object.assign(i, { min, max, step: step || (max - min) / 200 }); i.value = val;
  const show = () => o.textContent = +(+i.value).toFixed(2); show();
  const c = { id, label, min, max, el: d, touched: -1e9, set(x, src) { i.value = x; show(); on(+i.value, src); if (src != 'auto' && src != 'load') { c.touched = performance.now(); watchers.forEach(w => w(c, src)); } }, get: () => +i.value, set01(x, src) { c.set(min + x * (max - min), src); }, get01: () => (+i.value - min) / (max - min) };
  i.oninput = () => c.set(i.value, 'user'); i.ondblclick = () => c.set(def, 'user'); i.onpointerdown = () => watchers.forEach(w => w(c, 'grab'));
  d.append(l, o, i); box.append(d); controls.set(id, c); return c;
}
export const dropWhere = f => { for (const id of [...controls.keys()]) if (f(id)) controls.delete(id); };
