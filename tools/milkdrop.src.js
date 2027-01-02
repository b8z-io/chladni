// Source of web/milkdrop.js. Rebuild with tools/build-milkdrop.sh. Butterchurn draws to its own canvas, which the mixer reads.
import butterchurn from 'butterchurn';
import a from 'butterchurn-presets'; import b from 'butterchurn-presets/lib/butterchurnPresetsExtra.min.js'; import c from 'butterchurn-presets/lib/butterchurnPresetsExtra2.min.js'; import d from 'butterchurn-presets/lib/butterchurnPresetsMD1.min.js';
const lib = butterchurn.default || butterchurn, all = Object.assign({}, ...[a, b, c, d].map(p => (p.default || p).getPresets()));
export const NAMES = Object.keys(all).sort((x, y) => x.localeCompare(y));
export class Milk {
  constructor(ctx, source) { this.canvas = document.createElement('canvas'); this.canvas.width = 1280; this.canvas.height = 720; this.v = lib.createVisualizer(ctx, this.canvas, { width: 1280, height: 720, pixelRatio: 1, textureRatio: 1 }); this.v.connectAudio(source); this.name = ''; }
  load(name, blend) { if (!Object.hasOwn(all, name)) return; this.v.loadPreset(all[name], this.name ? blend : 0); this.name = name; }
  draw(w, h) { const k = Math.min(1, 1280 / Math.max(w, h)); w = Math.max(64, Math.round(w * k)); h = Math.max(64, Math.round(h * k)); if (w != this.canvas.width || h != this.canvas.height) { this.canvas.width = w; this.canvas.height = h; this.v.setRendererSize(w, h); } this.v.render(); }
}
