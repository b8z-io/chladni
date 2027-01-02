// Every slider registers here, so MIDI, automation and presets can all drive it the same way.
export const controls = new Map(), watchers = new Set();
// Any slider can follow the music: id -> { src, amt }. The slider keeps its own value; the movement is added on top each frame.
export const mods = new Map(), SOURCES = [['', 'Off'], ['bass', 'Bass'], ['mid', 'Middle'], ['high', 'Treble'], ['level', 'Loudness'], ['beat', 'Beat'], ['w1', 'Wave, 1 bar'], ['w4', 'Wave, 4 bars'], ['w16', 'Wave, 16 bars'], ['r1', 'Ramp, 1 bar'], ['r4', 'Ramp, 4 bars'], ['sq', 'On and off, every beat'], ['rnd', 'Random, every beat']], modWatch = new Set();
const FIXED = new Set(['gain', 'release', 'cycle', 'scale', 'fade', 'morph', 'tsize']); // these shape the sound itself or the canvas
export function modulate(audio) {
  for (const [id, m] of mods) { const c = controls.get(id); if (!c || !m.src) continue; const x = c.get() + m.amt * (c.max - c.min) * Math.min(1, audio[m.src] || 0), s = c.step; c.apply(Math.min(c.max, Math.max(c.min, s ? Math.round(x / s) * s : x)), 'mod'); }
}
export function setMods(o) { for (const id of mods.keys()) { mods.delete(id); const c = controls.get(id); c?.apply(c.get(), 'mod'); } for (const id in o || {}) if (o[id]?.src) mods.set(id, { src: String(o[id].src), amt: Math.max(-1, Math.min(1, +o[id].amt || 0)) }); for (const c of controls.values()) c.paint?.(); }
export function slider(box, id, label, min, max, val, step, def, on) {
  const d = document.createElement('div'); d.className = 's'; const l = document.createElement('label'), o = document.createElement('output'), i = document.createElement('input');
  i.type = 'range'; i.id = l.htmlFor = 'p-' + id; l.textContent = label; Object.assign(i, { min, max, step: step || (max - min) / 200 }); i.value = val;
  const show = () => o.textContent = +(+i.value).toFixed(2); show();
  const c = { id, label, min, max, step: step || 0, apply: on, el: d, touched: -1e9, set(x, src) { i.value = x; show(); on(+i.value, src); if (src != 'auto' && src != 'load') { c.touched = performance.now(); watchers.forEach(w => w(c, src)); } }, get: () => +i.value, set01(x, src) { c.set(min + x * (max - min), src); }, get01: () => (+i.value - min) / (max - min) };
  i.oninput = () => c.set(i.value, 'user'); i.ondblclick = () => c.set(def, 'user'); i.onpointerdown = () => watchers.forEach(w => w(c, 'grab'));
  d.append(l, o, i); box.append(d); controls.set(id, c);
  if (!FIXED.has(id)) {
    const b = document.createElement('button'), m = document.createElement('div'), s = document.createElement('select'), a = document.createElement('input'); b.className = 'fol'; b.textContent = '∿'; b.title = 'Make this slider follow the music'; b.ariaLabel = `Make ${label} follow the music`; b.ariaExpanded = 'false';
    m.className = 'mod'; m.hidden = true; for (const [v, t] of SOURCES) s.add(new Option(t, v)); s.ariaLabel = `What moves ${label}`; Object.assign(a, { type: 'range', min: -1, max: 1, step: .05, value: .3 }); a.ariaLabel = `How far ${label} moves`; m.append(s, a);
    c.paint = () => { const x = mods.get(id); b.classList.toggle('on', !!x); s.value = x?.src || ''; if (x) a.value = x.amt; };
    const save = () => { modWatch.forEach(f => f('before')); if (s.value) mods.set(id, { src: s.value, amt: +a.value }); else { mods.delete(id); on(+i.value, 'mod'); } c.paint(); modWatch.forEach(f => f('after')); };
    s.onchange = a.onchange = save; a.oninput = () => { const x = mods.get(id); if (x) x.amt = +a.value; }; b.onclick = () => { m.hidden = !m.hidden; b.ariaExpanded = String(!m.hidden); }; o.after(b); d.append(m); c.paint();
  }
  return c;
}
export const dropWhere = f => { for (const id of [...controls.keys()]) if (f(id)) controls.delete(id); };
