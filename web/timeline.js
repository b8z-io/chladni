// Automation lanes and scene cues. Follows the track when a file plays, otherwise loops.
import { controls, watchers } from './controls.js';
const css = '#eceae4';
export class Timeline {
  constructor(root, player, isFile, onCue, changed) {
    Object.assign(this, { root, player, isFile, onCue, changed, lanes: [], cues: [], loop: 32, t0: performance.now(), armed: false, on: true, applied: null, peaks: null });
    this.head = this.row('Scene cues', null); watchers.add((c, src) => { if (this.armed && src != 'grab') this.write(c); });
  }
  get dur() { const d = this.player.duration; return this.isFile() && isFinite(d) && d > 0 ? d : this.loop; }
  get time() { return this.isFile() ? this.player.currentTime : (performance.now() - this.t0) / 1000 % this.loop; }
  seek(t) { this.isFile() ? this.player.currentTime = t : this.t0 = performance.now() - t * 1000; }
  row(label, lane) {
    const r = document.createElement('div'), n = document.createElement('div'), cv = document.createElement('canvas'); r.className = 'lane'; n.className = 'name'; const s = document.createElement('span'); s.textContent = label; n.append(s);
    if (lane) { const x = document.createElement('button'); x.textContent = '×'; x.ariaLabel = 'Remove ' + label; x.onclick = () => { this.lanes.splice(this.lanes.indexOf(lane), 1); r.remove(); this.changed(); }; n.append(x); }
    r.append(n, cv); this.root.append(r); let drag = null;
    const at = e => { const b = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * this.dur, Math.min(1, Math.max(0, 1 - (e.clientY - b.top - 5) / (b.height - 10))), b]; };
    const near = e => { const [t, v, b] = at(e), list = lane ? lane.pts : this.cues; return list.find(p => Math.abs(p[0] - t) / this.dur * b.width < 10 && (!lane || Math.abs(p[1] - v) * b.height < 12)); };
    cv.onpointerdown = e => { if (e.button) return; const [t, v] = at(e), p = near(e); if (!lane) return p ? (cv.setPointerCapture(e.pointerId), drag = p) : this.seek(t); cv.setPointerCapture(e.pointerId); drag = p || [t, v]; if (!p) lane.pts.push(drag); this.sort(lane.pts); };
    cv.onpointermove = e => { if (!drag) return; const [t, v] = at(e); drag[0] = t; if (lane) drag[1] = v; this.sort(lane ? lane.pts : this.cues); };
    cv.onpointerup = cv.onpointercancel = () => { if (drag) this.changed(); drag = null; };
    cv.oncontextmenu = e => { e.preventDefault(); const list = lane ? lane.pts : this.cues, p = near(e); drag = null; if (p) { list.splice(list.indexOf(p), 1); this.changed(); } };
    const o = { cv, r, lane }; if (lane) lane.ui = o; return o;
  }
  sort(l) { l.sort((a, b) => a[0] - b[0]); }
  add(id, label, pts) { let l = this.lanes.find(l => l.id == id); if (l) return l; l = { id, label, pts: pts || [[this.time, controls.get(id)?.get01() ?? .5]] }; this.row(label, l); this.lanes.push(l); this.changed(); return l; }
  cue(scene) { const t = this.time; this.cues = this.cues.filter(c => Math.abs(c[0] - t) > .05); this.cues.push([t, scene]); this.sort(this.cues); this.applied = scene; this.changed(); }
  write(c) { const l = this.lanes.find(l => l.id == c.id) || this.add(c.id, c.label, []), t = this.time, now = performance.now(); if (now - (l.w || 0) < 70 && l.pts.length) return; const from = now - (l.w || 0) < 500 && l.wt <= t ? l.wt : t - .02; l.pts = l.pts.filter(p => p[0] <= from || p[0] > t); l.pts.push([t, c.get01()]); this.sort(l.pts); l.w = now; l.wt = t; this.changed(); }
  value(p, t) { if (!p.length) return null; if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t < p[i][0]) { const a = p[i - 1], b = p[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1); } return p[p.length - 1][1]; }
  tick(visible) {
    const t = this.time, now = performance.now();
    if (this.on) {
      for (const l of this.lanes) { const c = controls.get(l.id), x = c && now - c.touched > 400 ? this.value(l.pts, t) : null; if (x != null && Math.abs(x - c.get01()) > 1e-4) c.set01(x, 'auto'); }
      let q = null; for (const c of this.cues) if (c[0] <= t) q = c; if (q && q[1] != this.applied) { this.applied = q[1]; this.onCue(q[1]); }
    }
    if (!visible) return; for (const o of [this.head, ...this.lanes.map(l => l.ui)]) this.paint(o, t);
  }
  paint({ cv, lane }, t) {
    const d = devicePixelRatio, w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d); if (!w) return; if (cv.width != w || cv.height != h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d'), D = this.dur, X = s => s / D * w, Y = v => 5 * d + (1 - v) * (h - 10 * d); g.clearRect(0, 0, w, h); g.font = `${11 * d}px system-ui`;
    if (!lane) {
      if (this.peaks) { g.fillStyle = '#55555c'; const n = this.peaks.length; for (let i = 0; i < n; i++) { const a = this.peaks[i] * h * .5; g.fillRect(i / n * w, h / 2 - a, w / n + .5, a * 2); } }
      const s = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(s => D / s < cv.clientWidth / 60) || 1200; g.fillStyle = '#b5b2aa'; for (let i = 0; i < D; i += s) { g.fillRect(X(i), 0, d, 5 * d); g.fillText(`${Math.floor(i / 60)}:${String(i % 60).padStart(2, '0')}`, X(i) + 4 * d, 11 * d); }
      for (const c of this.cues) { g.fillStyle = css; g.fillRect(X(c[0]), 0, 2 * d, h); g.fillText(c[1].replace('.frag', ''), X(c[0]) + 6 * d, h - 6 * d); }
    } else { g.strokeStyle = css; g.lineWidth = 1.5 * d; g.beginPath(); const p = lane.pts; if (p.length) { g.moveTo(0, Y(p[0][1])); p.forEach(q => g.lineTo(X(q[0]), Y(q[1]))); g.lineTo(w, Y(p[p.length - 1][1])); } g.stroke(); g.fillStyle = css; if (p.length < 150) p.forEach(q => { g.beginPath(); g.arc(X(q[0]), Y(q[1]), 4 * d, 0, 7); g.fill(); }); }
    g.fillStyle = this.armed ? '#ff5a4d' : '#7fd1ff'; g.fillRect(X(t), 0, 2 * d, h);
  }
  dump() { return { loop: this.loop, cues: this.cues, lanes: this.lanes.map(({ id, label, pts }) => ({ id, label, pts })) }; }
  load(s) { this.lanes.forEach(l => l.ui.r.remove()); this.lanes = []; this.cues = s?.cues?.map(c => [...c]) || []; this.loop = s?.loop || 32; this.applied = null; for (const l of s?.lanes || []) this.add(l.id, l.label, l.pts.map(p => [...p])); }
  async analyse(url) { this.peaks = null; const my = this.job = {}; try { const b = await (await fetch(url)).arrayBuffer(); if (b.byteLength > 15e7) return; const a = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(b), x = a.getChannelData(0), n = 800, out = []; for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.floor(i * x.length / n), e = (i + 1) * x.length / n; k < e; k += 4) m = Math.max(m, Math.abs(x[k])); out.push(m); } if (my == this.job) this.peaks = out; } catch {} }
}
