// Projection mapping: up to four surfaces, each pinned by its corners, or a dome picture.
// Corners run top left, top right, bottom right, bottom left; 0..1 across the output with y down.
export const WHOLE = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
export const good = m => m && Array.isArray(m.quads) && m.quads.length > 0 && m.quads.length < 5 && m.quads.every(q => q?.length == 4 && q.every(p => p?.length == 2 && p.every(Number.isFinite)));
// Output position -> place in the picture, as a column-major 3x3 for the shader.
export function inverse(q) {
  const [[x3, y3], [x2, y2], [x1, y1], [x0, y0]] = q.map(([x, y]) => [x, 1 - y]), sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, D = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / D, h = (dx1 * sy - sx * dy1) / D;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
  const A = e - f * h, B = c * h - b, C = b * f - c * e, E = f * g - d, F = a - c * g, G = c * d - a * f, I = d * h - e * g, J = b * g - a * h, K = a * e - b * d, det = a * A + b * E + c * I, s = det < 0 ? -1 : 1;
  return [A, E, I, B, F, J, C, G, K].map(v => v * s);
}
export class Handles {
  constructor(root, state, changed) { Object.assign(this, { root, state, changed, pick: 0 }); this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('viewBox', '0 0 100 100'); this.svg.setAttribute('preserveAspectRatio', 'none'); root.append(this.svg); this.dots = [0, 1, 2, 3].map(i => { const b = document.createElement('button'); b.ariaLabel = ['Top left', 'Top right', 'Bottom right', 'Bottom left'][i] + ' corner. Arrow keys move it.'; b.onpointerdown = e => { b.setPointerCapture(e.pointerId); b.drag = true; }; b.onpointerup = b.onpointercancel = () => { if (b.drag) this.changed(true); b.drag = false; }; b.onpointermove = e => { if (!b.drag) return; const r = root.getBoundingClientRect(); this.move(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }; b.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const s = e.shiftKey ? .01 : .001, p = this.quad[i]; this.move(i, p[0] + d[0] * s, p[1] + d[1] * s); this.changed(true); }; root.append(b); return b; }); }
  get quad() { const q = this.state().quads; return q[this.pick = Math.min(this.pick, q.length - 1)]; }
  move(i, x, y) { const q = this.quad, old = q[i]; q[i] = [Math.min(1.2, Math.max(-.2, x)), Math.min(1.2, Math.max(-.2, y))]; if (!convex(q)) q[i] = old; this.paint(); this.changed(false); }
  paint() { const qs = this.state().quads, now = this.quad; this.svg.replaceChildren(...qs.map((q, i) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); p.setAttribute('points', q.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')); p.setAttribute('class', i == this.pick ? 'on' : ''); return p; })); this.dots.forEach((d, i) => { d.style.left = now[i][0] * 100 + '%'; d.style.top = now[i][1] * 100 + '%'; }); }
}
// A folded or inside-out surface has no sensible picture, so the corner stays where it was.
const convex = q => q.every((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 1e-4; });
