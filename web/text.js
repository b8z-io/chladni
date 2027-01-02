// Words over the picture. Drawn to a canvas, whose brightness the mixer uses as the shape of the letters.
export const FONTS = { Heavy: '900 {}px Impact,"Arial Black",system-ui,sans-serif', Clean: '600 {}px system-ui,sans-serif', Serif: '700 {}px Georgia,serif', Mono: '700 {}px ui-monospace,Menlo,Consolas,monospace' };
export const STYLES = ['White', 'Palette', 'Window on the picture', 'Inverted'], MOVES = ['Still', 'Pulse with the bass', 'Scroll', 'One word per beat', 'One line per bar'];
export class Words {
  constructor() { this.canvas = document.createElement('canvas'); this.canvas.width = 1280; this.canvas.height = 720; this.key = ''; }
  // Returns true when the canvas changed.
  draw(o, size, clock, bass, aspect) {
    const c = this.canvas, H = 720, W = Math.round(Math.min(1920, Math.max(405, H * aspect))), all = o.text.trim(); let t = all, scroll = 0, k = 1;
    if (o.move == 1) k = 1 + Math.round(bass * 24) / 100; if (o.move == 2) scroll = clock.pos; if (o.move == 3) { const w = all.split(/\s+/); t = w[((Math.floor(clock.pos) % w.length) + w.length) % w.length]; } if (o.move == 4) { const l = all.split('\n').filter(x => x.trim()); t = l[((Math.floor(clock.pos / 4) % l.length) + l.length) % l.length]; }
    const key = [t, o.font, o.move, o.outline, size, k, scroll, W].join('|'); if (key == this.key) return false; this.key = key; if (c.width != W) c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const font = px => (FONTS[o.font] || FONTS.Heavy).replace('{}', px), lines = o.move == 2 ? [t.replace(/\s*\n\s*/g, '   ')] : t.split('\n');
    let px = H * size * .6; g.font = font(px); if (o.move != 2) { const widest = Math.max(...lines.map(l => g.measureText(l).width), 1); px *= Math.min(1, W * .92 / widest, H * .92 / (px * 1.05 * lines.length)); } px *= k; g.font = font(px); g.lineWidth = Math.max(2, px * .035);
    const put = (s, x, y) => o.outline ? g.strokeText(s, x, y) : g.fillText(s, x, y);
    if (o.move == 2) { g.textAlign = 'left'; const w = g.measureText(lines[0] + '     ').width; for (let x = -((scroll * W * .12) % w); x < W; x += w) put(lines[0], x, H / 2); }
    else { g.textAlign = 'center'; lines.forEach((l, i) => put(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * px * 1.05)); } return true;
  }
}
