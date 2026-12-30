// Five colours each, spread round the wheel by Colour range. null is the app's original colour wheel.
export const PALETTES = {
  Furnace: ['#1a0500', '#7a1200', '#e8430a', '#ffb02e', '#fff0c2'], Lagoon: ['#02151f', '#04596b', '#12b3a8', '#8df0cf', '#f4ffe6'],
  Orchid: ['#14041f', '#5b1a80', '#c63fb0', '#ff9ac9', '#fff0f5'], Fern: ['#07140a', '#1f5a2c', '#6fae3a', '#d3e27a', '#fbf7d6'],
  Glacier: ['#050b1c', '#1b4a8f', '#5aa9e6', '#c3e8ff', '#ffffff'], Sherbet: ['#ff5d8f', '#ffa45c', '#ffe66d', '#7ae7c7', '#7a8bff'],
  Copper: ['#0d1b1e', '#2d6a6a', '#b0693b', '#eab183', '#fdeedd'], Streetlight: ['#0a0d18', '#28324f', '#c96a12', '#ffb347', '#ffe9c4'],
  Trench: ['#000814', '#012a4a', '#2a6f97', '#61e8e1', '#f25f5c'], Damson: ['#120312', '#4a0d3a', '#a11d4b', '#e8636b', '#f9c9a8'],
  Signal: ['#ff0054', '#ffbd00', '#00f5d4', '#00bbf9', '#9b5de5'], Silver: ['#050505', '#3a3a3d', '#8b8b90', '#cfcfd3', '#ffffff'],
};
export const valid = c => Array.isArray(c) && c.length == 5 && c.every(x => /^#[0-9a-f]{6}$/i.test(x));
export const floats = c => new Float32Array(c.flatMap(h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 1.5)));
// Five colours out of a picture: common and vivid ones first, each clearly different from the last, then dark to light.
export function fromImage(el) {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, bins = new Map();
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4, b = bins.get(k) || bins.set(k, [0, 0, 0, 0]).get(k); b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; }
  const all = [...bins.values()].map(b => { const r = b.slice(0, 3).map(v => v / b[3]), hi = Math.max(...r), lo = Math.min(...r); return { r, w: Math.sqrt(b[3]) * (.15 + (hi - lo) / 255) }; }).sort((a, b) => b.w - a.w);
  if (!all.length) return null; const out = []; for (let gap = 90; out.length < 5 && gap >= 0; gap -= 15) for (const a of all) if (out.length < 5 && !out.includes(a) && out.every(o => Math.hypot(...o.r.map((v, i) => v - a.r[i])) >= gap)) out.push(a);
  while (out.length < 5) out.push(out[0]);
  return out.map(o => o.r).sort((a, b) => a[0] * .3 + a[1] * .59 + a[2] * .11 - b[0] * .3 - b[1] * .59 - b[2] * .11).map(r => '#' + r.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''));
}
