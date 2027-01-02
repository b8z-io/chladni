// The clip grid: decks of 3 layers by 8 columns. A cell holds an image, a video or a scene, and each layer plays one cell at a time.
// Your files are kept in this browser's own storage; files from the server's media folder are only referred to.
export const LAYERS = 3, COLS = 8, DECKS = 4, BEATS = [[0, 'Its own speed'], [2, '2 beats'], [4, '1 bar'], [8, '2 bars'], [16, '4 bars'], [32, '8 bars'], [64, '16 bars']];
const db = () => new Promise((ok, no) => { const r = indexedDB.open('chladni', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const ask = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('files', mode), q = f(t.objectStore('files')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || Error('The browser would not store that file.')); }); } finally { d.close(); } };
const blank = () => Array.from({ length: LAYERS }, () => Array(COLS).fill(null));
const fine = c => c === null || c && (c.t == 'media' && typeof c.name == 'string' && (typeof c.lib == 'string' || typeof c.key == 'string') || c.t == 'scene' && typeof c.scene == 'string');
export class Clips {
  // io: { gfx, clock, scene(name) -> { src, meta, params }, fade() seconds, changed(), problem(text) }
  constructor(store, io) {
    Object.assign(this, { store, io, now: [null, null, null], jobs: [0, 0, 0], op: [1, 1, 1], blend: [0, 0, 0] });
    const s = store.get('clips', {}); this.deck = Math.min(DECKS - 1, Math.max(0, s.deck | 0)); this.decks = Array.from({ length: DECKS }, (_, d) => { const g = s.decks?.[d]; return blank().map((r, l) => r.map((_, c) => { const x = g?.[l]?.[c] ?? null; return fine(x) ? x : null; })); });
    if (Array.isArray(s.blend)) this.blend = this.blend.map((_, i) => Math.min(6, Math.max(0, s.blend[i] | 0)));
  }
  save() { this.store.set('clips', { deck: this.deck, decks: this.decks, blend: this.blend }); }
  cell(l, c, d = this.deck) { return this.decks[d]?.[l]?.[c] ?? null; }
  async put(l, c, cell) { const old = this.cell(l, c); this.decks[this.deck][l][c] = cell; this.save(); this.io.changed(); if (old?.key && !this.decks.flat(2).some(x => x?.key == old.key)) ask('readwrite', s => s.delete(old.key)).catch(() => {}); }
  async addFile(l, c, file) { const key = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); await ask('readwrite', s => s.put(file, key)); const url = URL.createObjectURL(file), video = file.type.startsWith('video/'); let thumb = ''; try { thumb = await picture(url, video); } finally { URL.revokeObjectURL(url); } await this.put(l, c, { t: 'media', name: file.name, key, video, thumb, fit: 0, beats: 0, drop: 0 }); }
  async addLib(l, c, name, video) { await this.put(l, c, { t: 'media', name, lib: name, video, thumb: await picture('media/' + encodeURIComponent(name), video), fit: 0, beats: 0, drop: 0 }); }
  addScene(l, c, scene, params) { return this.put(l, c, { t: 'scene', scene, params, drop: 0 }); }
  sync() { for (let l = 0; l < LAYERS; l++) { const g = this.io.gfx.clips[l] ??= { op: 1, blend: 0, slots: [] }; g.op = this.op[l]; g.blend = this.blend[l]; } }
  async play(l, c, d = this.deck) {
    const cell = this.cell(l, c, d); if (!cell) return this.stop(l); const my = ++this.jobs[l], g = this.io.gfx; let slot, url = '';
    try {
      if (cell.t == 'scene') { const s = await this.io.scene(cell.scene); if (my != this.jobs[l]) return; slot = g.clipScene(s.src, s.meta, Object.fromEntries(s.meta.params.map(p => [p.id, Number.isFinite(cell.params?.[p.id]) ? cell.params[p.id] : s.params[p.id]]))); }
      else {
        if (cell.key) { const f = await ask('readonly', s => s.get(cell.key)); if (!f) throw Error('the file is no longer in this browser'); url = URL.createObjectURL(f); } const el = document.createElement(cell.video ? 'video' : 'img'), src = url || 'media/' + encodeURIComponent(cell.lib); if (cell.video) { Object.assign(el, { muted: true, loop: true, playsInline: true, preload: 'auto' }); }
        await new Promise((ok, no) => { el.onerror = () => no(Error('the browser could not open it')); el[cell.video ? 'onloadeddata' : 'onload'] = ok; el.src = src; }); if (my != this.jobs[l]) { if (url) URL.revokeObjectURL(url); return; } if (cell.video) await el.play().catch(() => {}); slot = g.clipMedia(el);
      }
    } catch (e) { if (url) URL.revokeObjectURL(url); if (my == this.jobs[l]) this.io.problem(`${cell.name || cell.scene} did not play: ${e.message}.`); return; }
    Object.assign(slot, { k: 0, cell, url, from: this.io.clock.pos }); this.sync(); const slots = g.clips[l].slots; slots.push(slot); while (slots.length > 2) this.drop(slots.shift()); this.now[l] = [d, c]; this.io.changed();
  }
  stop(l) { this.jobs[l]++; this.now[l] = null; this.io.changed(); }
  column(c) { for (let l = 0; l < LAYERS; l++) if (this.cell(l, c)) this.play(l, c); }
  clear() { for (let l = 0; l < LAYERS; l++) this.stop(l); }
  drop(s) { if (s.el?.pause) { s.el.pause(); s.el.removeAttribute('src'); s.el.load(); } if (s.url) URL.revokeObjectURL(s.url); this.io.gfx.freeSlot(s); }
  tick(dt, frozen) {
    this.sync(); const step = dt / Math.max(.03, this.io.fade()), clock = this.io.clock;
    for (let l = 0; l < LAYERS; l++) {
      const slots = this.io.gfx.clips[l].slots; slots.forEach((s, i) => { const on = this.now[l] && i == slots.length - 1; if (on) s.k = Math.min(1, s.k + step); else if (!this.now[l]) s.k = Math.max(0, s.k - step); }); // while the newest fades in over it, the old one stays whole
      if (this.now[l] && slots.length > 1 && slots.at(-1).k >= 1) this.drop(slots.shift()); if (!this.now[l]) while (slots.length && slots[0].k <= 0) this.drop(slots.shift());
      for (const s of slots) { s.fit = s.cell.fit || 0; s.key = s.cell.drop || 0; const e = s.el; if (!e?.videoWidth) continue; if (frozen) { e.pause(); continue; } if (e.paused) e.play().catch(() => {}); if (!s.cell.beats || !(e.duration > 0)) { if (e.playbackRate != 1) e.playbackRate = 1; continue; }
        const base = e.duration / (s.cell.beats * 60 / clock.bpm), at = (((clock.pos - s.from) / s.cell.beats) % 1 + 1) % 1 * e.duration; let off = at - e.currentTime; off -= Math.round(off / e.duration) * e.duration; if (Math.abs(off) > .6 && e.duration > 1.2 && !e.seeking) e.currentTime = at; const rate = Math.min(8, Math.max(.1, base * (1 + Math.max(-.2, Math.min(.2, off))))); if (Math.abs(rate - e.playbackRate) > .01) e.playbackRate = rate; }
    }
  }
}
// A small still for the grid
function picture(url, video) { return new Promise((ok, no) => { const el = document.createElement(video ? 'video' : 'img'), bad = setTimeout(() => no(Error('The browser could not open that file.')), 15000), take = () => { clearTimeout(bad); const c = document.createElement('canvas'), w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight; c.width = 160; c.height = 90; const k = Math.max(160 / w, 90 / h); c.getContext('2d').drawImage(el, 80 - w * k / 2, 45 - h * k / 2, w * k, h * k); ok(c.toDataURL('image/jpeg', .7)); if (video) { el.removeAttribute('src'); el.load(); } }; el.onerror = () => { clearTimeout(bad); no(Error('The browser could not open that file.')); }; if (video) { el.muted = true; el.preload = 'auto'; el.onloadeddata = () => { el.onseeked = take; el.currentTime = Math.min(1, (el.duration || 0) / 3); }; } else el.onload = take; el.src = url; }); }
