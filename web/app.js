import { Audio } from './audio.js';
import { Gfx, parse, isToy, CHANNELS, TRANSITIONS, CLIP_BLENDS } from './gfx.js';
import { controls, slider, dropWhere, mods, setMods, modulate, modWatch } from './controls.js';
import { EFFECTS, COMMON } from './effects.js';
import { PALETTES, valid, floats, fromImage } from './palettes.js';
import { Midi } from './midi.js';
import { Timeline } from './timeline.js';
import { Clock } from './clock.js';
import { Words, FONTS, STYLES, MOVES } from './text.js';
import { WHOLE, good, inverse, Handles } from './mapping.js';
import { Clips, LAYERS, COLS, DECKS, BEATS } from './clips.js';
import { Link } from './link.js';
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('chladni.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('chladni.' + k, JSON.stringify(v)); } catch {} } };
let tt; const toast = (m, ms = 6000) => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, ms); };
const audio = new Audio($('player')); let gfx; try { gfx = new Gfx($('c')); } catch (e) { toast(e.message, 1e9); throw e; }

const GLOBALS = [['gain', 'Sensitivity', .2, 3, 1], ['release', 'Smoothness', 0, 1, .5], ['speed', 'Speed', 0, 3, 1], ['hue', 'Colour', 0, 1, .02], ['spread', 'Colour range', 0, 2, .6], ['bright', 'Brightness', .2, 2.5, 1], ['sym', 'Symmetry', 1, 16, 1, 1], ['punch', 'Beat zoom', 0, 1, .3], ['flash', 'Beat flash', 0, 1, .2], ['glow', 'Glow', 0, 1, 0], ['trails', 'Trails', 0, 1, 0], ['lop', 'Second scene strength', 0, 1, .6], ['cycle', 'Change scene every (s, 0 = off)', 0, 180, 0, 5], ['scale', 'Resolution', .25, 1, 1, .05], ['fade', 'Time (s)', .05, 8, 1.2], ['morph', 'Glide between presets (s)', 0, 16, 0], ['topa', 'Strength', 0, 1, 1], ['tsize', 'Size', .05, 1, .4], ['cfade', 'Clip fade (s)', .03, 8, .4]];
const BOX = { lop: 'layerParams', fade: 'transParams', morph: 'morphBox', topa: 'textParams', tsize: 'textParams', cfade: 'clipFade' };
const MODEL = [['spin', 'Spin', -3, 3, .6], ['react', 'Reaction', 0, 2, .8]];
const v = Object.fromEntries([...GLOBALS, ...MODEL].map(g => [g[0], g[4]])); Object.assign(v, store.get('look', {}));
for (const g of GLOBALS) if (q.has(g[0]) && isFinite(+q.get(g[0]))) v[g[0]] = +q.get(g[0]);
// Saved values come from the sliders, not from v, because v also carries whatever the music is adding.
const live = src => src == 'auto' || src == 'mod', base = () => Object.fromEntries(Object.keys(v).map(k => [k, controls.get(k)?.get() ?? v[k]])), baseParams = () => Object.fromEntries(Object.keys(params).map(k => [k, controls.get(scenes[idx] + '/' + k)?.get() ?? params[k]]));
for (const [id, label, min, max, def, step] of GLOBALS) slider($(BOX[id] || 'globals'), id, label, min, max, v[id], step, def, (x, src) => { v[id] = x; if (!live(src)) store.set('look', base()); });
for (const [id, label, min, max, def, step] of MODEL) slider($('modelParams'), id, label, min, max, v[id], step, def, (x, src) => { v[id] = x; if (!live(src)) store.set('look', base()); });

// Scenes: every .frag file in the scenes folder is picked up from the server's directory listing.
const list = async dir => { const r = await fetch(dir, { cache: 'no-store' }); if (!r.ok) throw Error(`${dir} returned ${r.status}`); return (await r.json()).filter(f => f.type == 'file').map(f => f.name); };
let midi, ok; const sceneReady = new Promise(r => ok = r);
let scenes = [], idx = -1, params = {}, changed = performance.now(), ticket = 0, want = 0; const texts = new Map();
// Two scenes need code of their own, so they live here and not in the scenes folder, where the plugin would pick them up.
const BUILT = {
  'milkdrop.frag': `// @param tint 0 1 0 Palette colours\nuniform sampler2D uMilk;\nvec3 scene(vec2 uv,vec2 p){vec3 c=min(texture(uMilk,vec2(uv.x,1.-uv.y)).rgb,.985);float l=dot(c,vec3(.3,.6,.1));c=mix(c,min(pal(.1+l*.7)*l*1.5,.985),tint);return -log(1.-c)/1.35;}`,
  'swarm.frag': `// @swarm\n// @param shape 0 3 1 Shape\n// @param turb 0 2 0.45 Turbulence\n// @param amount 10 400 120 Particles (thousands)\n// @param trail 0 0.97 0.6 Trail\n// @param dotsize 1 8 2.2 Dot size\nvec3 scene(vec2 uv,vec2 p){return texture(uPrev,uv).rgb*trail;}` };
let own1 = store.get('shaders', {}); const fetchScene = async name => { const here = own1[name] || BUILT[name]; if (here) { texts.set(name, here); return here; } const r = await fetch('scenes/' + encodeURIComponent(name), { cache: 'no-store' }); if (!r.ok) throw Error('HTTP ' + r.status); const t = await r.text(); texts.set(name, t); return t; };
async function loadScene(i, over) {
  const my = ++ticket; i = (i + scenes.length) % scenes.length; const name = scenes[i]; want = i;
  try {
    const src = texts.get(name) ?? await fetchScene(name); if (my != ticket) return; const meta = parse(src); gfx.load(src, meta.params, meta.channels); if (cutNext) gfx.mix = 1; cutNext = false; $('milkBox').hidden = name != 'milkdrop.frag'; $('credit').textContent = meta.credit ? 'By ' + meta.credit : ''; $('credit').hidden = !meta.credit; $('delShader').hidden = $('saveShader').hidden = !own1[name];
    params = Object.fromEntries(meta.params.map(p => [p.id, p.def])); const saved = over || store.get('scene.' + name, {}); for (const k in params) if (k in saved) params[k] = saved[k];
    $('params').replaceChildren(); dropWhere(k => k.includes('/')); for (const p of meta.params) slider($('params'), name + '/' + p.id, p.label, p.min, p.max, params[p.id], 0, p.def, (x, src) => { params[p.id] = x; if (!live(src)) store.set('scene.' + name, Object.fromEntries(meta.params.map(m => [m.id, controls.get(name + '/' + m.id)?.get() ?? params[m.id]]))); });
    drawPads();
    if (/uImage|image\(/.test(src) && !gfx.has) toast('This scene is made for your own image or video. Choose one in the panel.');
  } catch (e) { if (my == ticket) toast(`${name} did not load:\n${e.message}`, 15000); }
  if (my == ticket) { idx = i; $('scene').value = i; store.set('last', name); changed = performance.now(); markGrid(); }
}
let cutNext = false, queue = null; const clock = new Clock();
// With Launch on set to beat or bar, a change asked for by hand waits for it. The last one asked for wins.
const launch = f => { if (!drive.quant || !source) return f(); queue = f; hud(drive.quant == 1 ? 'On the beat…' : 'On the bar…'); };
const step = d => { want = (want + d + scenes.length) % scenes.length; const i = want; launch(() => loadScene(i)); }; // from the scene last asked for, so quick taps all count

const drive = Object.assign({ every: 0, last: 8, scope: 1, cut: 0, quant: 0 }, store.get('drive', {}));

// Shaders you paste in: Shadertoy code (mainImage) or this app's own format. Kept in this browser; export to share.
const fillScenes = () => { $('scene').replaceChildren(...scenes.map((n, i) => new Option(n.replace(/\.frag$/, '').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase()) + (own1[n] ? ' (yours)' : ''), i))); $('scene').value = want; drawGrid(); const l = $('layer'), keep = layer.name; l.replaceChildren(new Option('Off', ''), ...[...$('scene').options].map(o => new Option(o.text, scenes[o.value]))); l.value = keep; };

// Second scene, drawn over the first with its own saved sliders
const BLENDS = ['Add light', 'On top', 'Behind', 'Inside its shapes']; BLENDS.forEach((t, i) => $('blend').add(new Option(t, i)));
let layer = { name: '', blend: 0 }, layerTicket = 0;
async function setLayer(o) {
  const my = ++layerTicket, name = typeof o?.name == 'string' ? o.name : ''; layer = { name, blend: Math.min(3, Math.max(0, o?.blend | 0)) }; gfx.blend = layer.blend; $('blend').value = layer.blend; $('layer').value = name; $('layerBox').hidden = !name; store.set('layer', layer);
  if (!name) return gfx.setLayer(null);
  try { const src = texts.get(name) ?? await fetchScene(name); if (my != layerTicket) return; const m = parse(src); gfx.setLayer(src, m.params, m.channels); const saved = o.params || store.get('scene.' + name, {}); for (const k in gfx.layer.params) if (isFinite(saved[k])) gfx.layer.params[k] = +saved[k]; }
  catch (e) { if (my == layerTicket) { setLayer(null); toast(`${name} could not be used as the second scene:\n${e.message}`, 12000); } }
}
$('layer').onchange = () => { const name = $('layer').value; checkpoint(); setLayer({ name, blend: layer.blend }); }; $('blend').onchange = () => { const b = +$('blend').value; checkpoint(); layer.blend = gfx.blend = b; store.set('layer', layer); };

// Finishing effects: three slots. Their sliders are fx1:len and so on, so MIDI, the timeline and ∿ treat them like any other.
const SLOTS = [0, 1, 2], fxs = SLOTS.map(() => null), specs = id => [COMMON, ...EFFECTS[id].params], saveFx = () => store.set('fx', fxState());
const fxState = () => SLOTS.map(i => fxs[i] && { id: fxs[i].id, p: Object.fromEntries(Object.keys(fxs[i].p).map(k => [k, controls.get(`fx${i + 1}:${k}`)?.get() ?? fxs[i].p[k]])) });
const fxUi = SLOTS.map(i => {
  const d = document.createElement('div'), r = document.createElement('div'), s = document.createElement('select'), up = document.createElement('button'), box = document.createElement('div'); d.className = 'fx'; r.className = 'row'; s.id = 'fx' + (i + 1); s.ariaLabel = `Effect ${i + 1}`;
  s.add(new Option('None', '')); for (const k in EFFECTS) s.add(new Option(EFFECTS[k].name, k)); up.textContent = '↑'; up.title = 'Move up'; up.ariaLabel = `Move effect ${i + 1} up`; up.hidden = !i; up.onclick = () => { checkpoint(); swapFx(i - 1, i); };
  s.onchange = () => { checkpoint(); for (const k of [...mods.keys()]) if (k.startsWith(`fx${i + 1}:`)) mods.delete(k); store.set('mods', Object.fromEntries(mods)); setFx(i, s.value ? { id: s.value } : null); saveFx(); }; r.append(s, up); d.append(r, box); $('effects').append(d); return { s, up, box };
});
function setFx(i, o) {
  const id = Object.hasOwn(EFFECTS, o?.id ?? '') ? o.id : '', ui = fxUi[i], pre = `fx${i + 1}:`; dropWhere(k => k.startsWith(pre)); ui.box.replaceChildren(); ui.s.value = id; ui.up.disabled = !id; fxs[i] = null;
  try { const p = id && Object.fromEntries(specs(id).map(([k, , min, max, def]) => [k, Number.isFinite(o.p?.[k]) ? Math.min(max, Math.max(min, o.p[k])) : def])); gfx.setEffect(i, id, p); if (!id) return drawPads();
    fxs[i] = { id, p }; for (const [k, label, min, max, def, step] of specs(id)) slider(ui.box, pre + k, label, min, max, p[k], step, def, (x, src) => { p[k] = x; if (!live(src)) saveFx(); }).label = `${EFFECTS[id].name}: ${label}`; drawPads();
  } catch (e) { ui.s.value = ''; gfx.setEffect(i, ''); toast(`${EFFECTS[id].name} does not work on this graphics card:\n${e.message}`, 12000); }
}
const setChain = l => { SLOTS.forEach(i => setFx(i, Array.isArray(l) ? l[i] : null)); saveFx(); };
// What follows a slider (∿ and timeline lanes) moves with its effect
function swapFx(a, b) {
  const l = fxState(), A = `fx${a + 1}:`, B = `fx${b + 1}:`, other = k => k.startsWith(A) ? B + k.slice(4) : k.startsWith(B) ? A + k.slice(4) : k, m = [...mods]; [l[a], l[b]] = [l[b], l[a]];
  mods.clear(); for (const [k, x] of m) mods.set(other(k), x); for (const x of tl.lanes) x.id = other(x.id); setFx(a, l[a]); setFx(b, l[b]); saveFx(); store.set('mods', Object.fromEntries(mods)); saveTl();
}

// Palettes
let palette = { name: '', colors: null }; const swatches = [0, 1, 2, 3, 4].map(i => { const e = document.createElement('input'); e.type = 'color'; e.ariaLabel = `Palette colour ${i + 1}`; e.onclick = () => checkpoint(); e.oninput = () => setPalette('Custom', swatches.map(s => s.value)); $('swatches').append(e); return e; });
$('palette').replaceChildren(new Option('Colour wheel', ''), ...Object.keys(PALETTES).map(n => new Option(n, n)), new Option('Custom', 'Custom'));
function setPalette(name, colors) {
  colors = name == 'Custom' ? colors : PALETTES[name]; if (!valid(colors)) { name = ''; colors = null; } palette = { name, colors: colors && [...colors] }; gfx.palette = colors && floats(colors);
  $('palette').value = name; $('swatches').hidden = !colors; colors?.forEach((c, i) => swatches[i].value = c); store.set('palette', palette);
}
$('palette').onchange = () => { const n = $('palette').value; checkpoint(); setPalette(n, palette.colors || PALETTES.Sherbet); };
$('palImage').onclick = () => { if (!gfx.media) return toast('Choose an image, video or camera first.', 3000); let c; try { c = fromImage(gfx.media); } catch {} if (!c) return toast('No colours could be read from that picture.', 3000); checkpoint(); setPalette('Custom', c); };
for (let i = 0; i < 4; i++) { const l = document.createElement('label'), s = document.createElement('select'); s.id = 'ch' + i; for (const [v, t] of [['audio', 'Sound'], ['noise', 'Noise'], ['image', 'Your image'], ['previous', 'Previous frame']]) s.add(new Option(t, v)); s.value = CHANNELS[i]; l.append('iChannel' + i, s); $('channels').append(l); }
$('addShader').onclick = () => { $('shErr').textContent = ''; $('shader').showModal(); };
$('shCancel').onclick = () => $('shader').close();
$('shAdd').onclick = () => {
  let code = $('shCode').value.replace(/^\s*#version.*$/m, '').trim(); const title = $('shName').value.trim().replace(/[^\w -]/g, '') || 'my shader', credit = $('shCredit').value.trim().replace(/\s+/g, ' '), name = title.toLowerCase().replace(/\s+/g, '-') + '.frag';
  try {
    if (!isToy(code) && !/\bvec3\s+scene\s*\(/.test(code)) throw Error('This needs a mainImage() function. If the shader has Buffer or Common tabs, paste Common above the Image code. Buffer tabs are not supported.');
    if (scenes.includes(name) && !own1[name]) throw Error('A built-in scene has that name. Choose another.');
    code = (credit ? `// @credit ${credit}\n` : '') + (isToy(code) ? [0, 1, 2, 3].map(i => `// @channel${i} ${$('ch' + i).value}\n`).join('') : '') + code; const m = parse(code); gfx.finish(gfx.job(code, m.params));
    own1[name] = code; delete thumbs[name]; store.set('shaders', own1); texts.set(name, code); if (!scenes.includes(name)) scenes.push(name); fillScenes(); $('shader').close(); loadScene(scenes.indexOf(name)); $('shCode').value = $('shName').value = $('shCredit').value = '';
  } catch (e) { $('shErr').textContent = e.message; }
};
$('saveShader').onclick = () => { const n = scenes[idx], a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([own1[n]], { type: 'text/plain' })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
$('delShader').onclick = () => { const n = scenes[idx]; if (!confirm(`Delete ${n}?`)) return; delete own1[n]; delete thumbs[n]; store.set('thumbs', thumbs); store.set('shaders', own1); texts.delete(n); scenes.splice(idx, 1); fillScenes(); loadScene(idx); };

// Sound
let source = null; const start = () => { $('start').hidden = true; $('panel').hidden = q.get('ui') == '0'; };
async function use(kind, arg) {
  try {
    if (kind == 'file' && !arg) return $('audioFile').click();
    if ((kind == 'mic' || kind == 'tab') && !navigator.mediaDevices) throw Error('The browser only allows live audio over HTTPS or on localhost.');
    if (kind == 'tab' && !navigator.mediaDevices.getDisplayMedia) throw Error('This browser cannot capture tab audio. Use a desktop Chrome or Edge.');
    await audio[kind](arg); source = kind; if (kind == 'file') tl.analyse(arg); start(); navigator.wakeLock?.request('screen').catch(() => {});
    document.querySelectorAll('#panel [data-src]').forEach(b => b.classList.toggle('on', b.dataset.src == kind)); $('play').hidden = kind != 'file'; $('play').textContent = 'Pause'; $('device').hidden = kind != 'mic';
    if (kind == 'mic') { const cur = audio.stream.getAudioTracks()[0].getSettings().deviceId, ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind == 'audioinput'); $('device').replaceChildren(...ds.map(d => new Option(d.label || 'Input', d.deviceId, false, d.deviceId == cur))); }
  } catch (e) { toast(e.name == 'NotAllowedError' ? 'Permission was declined, so there is no sound to react to.' : e.message); }
}
document.querySelectorAll('[data-src]').forEach(b => b.onclick = () => use(b.dataset.src));
$('device').onchange = e => use('mic', e.target.value);
const toggle = () => { if (source != 'file') return; const p = $('player'); p.paused ? p.play() : p.pause(); $('play').textContent = p.paused ? 'Play' : 'Pause'; }; $('play').onclick = toggle;

// Image and video layer
let blob; const own = f => { const u = URL.createObjectURL(f); return u; };
const stopCam = () => { cam?.getTracks().forEach(t => t.stop()); cam = null; gfx.mirror = 0; $('camera').classList.remove('on'); $('camera').textContent = 'Camera'; }; let cam, camTicket = 0;
$('camera').onclick = async () => {
  if (cam) { stopCam(); gfx.setImage(null); return; } if (!navigator.mediaDevices) return toast('The browser only allows the camera over HTTPS or on localhost.'); const my = ++camTicket;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } }); if (my != camTicket) return s.getTracks().forEach(t => t.stop());
    gfx.media?.pause?.(); stopCam(); cam = s; const el = document.createElement('video'); Object.assign(el, { muted: true, playsInline: true, srcObject: s }); await el.play(); if (cam != s) return;
    gfx.mirror = 1; gfx.setImage(el); $('library').value = ''; $('camera').classList.add('on'); $('camera').textContent = 'Stop camera'; s.getTracks()[0].onended = () => { if (cam == s) { stopCam(); gfx.setImage(null); } }; if (!usesImage()) loadScene(Math.max(0, scenes.indexOf('image-chrome.frag')));
  } catch (e) { if (my == camTicket) { stopCam(); toast(e.name == 'NotAllowedError' ? 'Camera permission was declined.' : e.name == 'NotFoundError' ? 'No camera was found.' : e.message); } }
};
const usesImage = () => scenes[idx]?.startsWith('image') || layer.name.startsWith('image');
function setMedia(url, isVideo) {
  camTicket++; stopCam();
  gfx.media?.pause?.(); const el = document.createElement(isVideo ? 'video' : 'img'); el.onerror = () => toast('That file could not be opened by the browser.');
  const ready = () => { gfx.setImage(el); if (!usesImage()) { showImageScene(); } };
  if (isVideo) { Object.assign(el, { muted: true, loop: true, playsInline: true, onloadeddata: ready }); el.src = url; el.play().catch(() => {}); } else { el.onload = ready; el.src = url; }
}
const MOD = /\.(glb|gltf|fbx|obj|stl|ply)$/i, VID = /\.(mp4|webm|mov|m4v)$/i, IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i, AUD = /\.(mp3|flac|wav|ogg|opus|m4a|aac)$/i;
const setFile = f => { if (MOD.test(f.name)) return loadModel([f]); if (f.type.startsWith('audio/')) return use('file', own(f)); if (blob) URL.revokeObjectURL(blob); setMedia(blob = own(f), f.type.startsWith('video/')); };
$('audioFile').onchange = e => { const f = e.target.files[0]; if (f) use('file', own(f)); e.target.value = ''; };
$('mediaFile').onchange = e => { const f = e.target.files[0]; if (f) setFile(f); e.target.value = ''; };
$('pickMedia').onclick = () => $('mediaFile').click(); $('clearMedia').onclick = () => { camTicket++; stopCam(); gfx.media?.pause?.(); gfx.setImage(null); $('library').value = ''; };
const openLib = n => { const u = 'media/' + encodeURIComponent(n); MOD.test(n) ? loadModel([{ name: n, url: u }]) : AUD.test(n) ? use('file', u) : setMedia(u, VID.test(n)); }; $('library').onchange = e => e.target.value && openLib(e.target.value);
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files]; if (fs.some(f => MOD.test(f.name))) loadModel(fs); else if (fs[0]) setFile(fs[0]); });

// 3D model: drawn by three.js (loaded on first use) and fed to the scene as its image
let model; const showImageScene = () => { if (!scenes[idx]?.startsWith('image')) loadScene(Math.max(0, scenes.indexOf('image-clean.frag'))); };
async function loadModel(files) {
  try { toast('Loading the model…', 60000); if (!model) { const M = await import('./model.js'); model = new M.Model(512); model.style = $('style').value; }
    if (files) await model.load(files.map(f => f.url ? f : { name: f.name, url: own(f) })); else model.builtin(); camTicket++; stopCam();
    gfx.media?.pause?.(); model.draw(audio, .01, v, gfx.w, gfx.h); gfx.setImage(model.canvas); showImageScene(); $('toast').hidden = true; } catch (e) { toast('The model did not load: ' + e.message, 12000); } }
for (const s of ['chrome', 'shards', 'hologram', 'dust', 'original']) $('style').add(new Option(s[0].toUpperCase() + s.slice(1), s)); $('style').value = store.get('style', 'chrome');
$('style').onchange = () => { store.set('style', $('style').value); if (model) model.style = $('style').value; }; $('knot').onclick = () => loadModel();
$('pickModel').onclick = () => $('modelFile').click(); $('modelFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) loadModel(f); };

// Timeline and MIDI
const saveTl = () => store.set('timeline', tl.dump());
const tl = new Timeline($('lanes'), $('player'), () => source == 'file', n => { const i = scenes.indexOf(n); if (i >= 0 && i != idx) loadScene(i); }, () => { if (tl) saveTl(); });
tl.load(store.get('timeline', null)); $('loop').value = tl.loop; $('loop').onchange = () => { tl.loop = Math.max(2, +$('loop').value || 32); saveTl(); };
const showTl = on => { $('timeline').hidden = !on; if (on) $('clips').hidden = true; if (on && pinned) hide(false); }; $('tlOpen').onclick = () => showTl($('timeline').hidden); $('tlClose').onclick = () => showTl(false);
$('arm').onclick = () => { tl.armed = !tl.armed; $('arm').classList.toggle('on', tl.armed); if (tl.armed) toast('Move sliders or MIDI knobs and the moves are written to the timeline.', 4000); };
$('addCue').onclick = () => tl.cue(scenes[idx]); $('tlOn').onclick = () => { tl.on = !tl.on; $('tlOn').classList.toggle('on', tl.on); $('tlOn').textContent = tl.on ? 'Lanes on' : 'Lanes off'; };
$('tlClear').onclick = () => { if (confirm('Remove every lane and cue?')) { tl.load({ loop: tl.loop }); saveTl(); } };
const fillLanes = () => $('addLane').replaceChildren(new Option('Add lane…', ''), ...[...controls.values()].map(c => new Option(c.id.includes('/') ? 'Scene: ' + c.label : c.label, c.id)));
$('addLane').onpointerdown = $('addLane').onfocus = fillLanes; fillLanes(); $('addLane').onchange = () => { const c = controls.get($('addLane').value); if (c) tl.add(c.id, c.label); $('addLane').value = ''; };
const ACTIONS = { prev: 'Previous scene', next: 'Next scene', random: 'Random scene', hit: 'Beat hit (manual)', black: 'Blackout (hold)', freeze: 'Freeze (hold)', reset: 'Reset look', shuffle: 'Shuffle scene and palette', palette: 'Next palette', undo: 'Undo', still: 'Save a still', arm: 'Record moves', tap: 'Tap tempo', auto: 'Autopilot on or off', milk: 'Next MilkDrop preset', trans: 'Next transition style', words: 'Text on or off', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['col' + n, 'Clip column ' + n])), ...Object.fromEntries([1, 2, 3].map(n => ['stop' + n, 'Stop clip layer ' + n])), clipstop: 'Stop all clips', deck: 'Next clip deck', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['preset' + n, 'Preset ' + n])) };
const nth = n => { const all = [...Object.keys(mine).sort().map(k => ['M' + k, mine[k]]), ...Object.keys(shared).sort().map(k => ['S' + k, shared[k]])][n - 1]; if (!all) return toast(`There is no preset ${n} yet. Save a look to fill it.`, 3000); $('presets').value = all[0]; launch(() => applyPreset(all[1])); };
const press = { prev: () => step(-1), next: () => step(1), random: () => step(1 + Math.floor(Math.random() * (scenes.length - 1))), hit: () => { audio.beat = 1; audio.beats++; gfx.hitv = 1; }, reset: () => $('resetLook').click(), arm: () => $('arm').click(), shuffle: () => shuffle(), palette: () => nextPalette(), undo: () => undo(), still: () => still = true, tap: () => { clock.tap(); paintTempo(); }, auto: () => { $('every').value = drive.every ? 0 : drive.last || 8; $('every').onchange(); hud(drive.every ? 'Autopilot on' : 'Autopilot off'); }, milk: () => nextMilk(), trans: () => { $('trans').value = (+$('trans').value + 2) % (TRANSITIONS.length + 1) - 1; $('trans').onchange(); hud($('trans').selectedOptions[0].text); }, words: () => { const c = controls.get('topa'); c.set(c.get() > 0 ? 0 : 1, 'user'); } }; for (let n = 1; n < 9; n++) { press['preset' + n] = () => nth(n); press['col' + n] = () => launch(() => clips.column(n - 1)); } for (let n = 1; n < 4; n++) press['stop' + n] = () => launch(() => clips.stop(n - 1)); press.clipstop = () => launch(() => clips.clear()); press.deck = () => useDeck((clips.deck + 1) % DECKS);
const actions = Object.fromEntries(Object.entries(press).map(([k, f]) => [k, d => d && f()])); actions.black = d => gfx.blackout = d; actions.freeze = d => gfx.frozen = d;
let ht; const hud = m => { if (document.fullscreenElement) return; $('hud').textContent = m; $('hud').hidden = false; clearTimeout(ht); ht = setTimeout(() => $('hud').hidden = true, 1200); };
midi = new Midi(store, actions, { status: m => $('midiState').textContent = m, hud, actionNames: ACTIONS, automated: id => tl.on && tl.lanes.some(l => l.id == id), changed: () => drawPads() });
function drawPads() {
  if (!midi) return; $('lpd').hidden = !midi.lpd; $('pickup').textContent = midi.pickup ? 'Pick-up on' : 'Pick-up off'; $('pickup').classList.toggle('on', midi.pickup); if (!midi.lpd) return;
  const knobs = [[0, 'p:0'], [1, 'p:1'], [2, 'p:2'], [3, 'p:3']].map(([, t]) => t).concat([...controls.keys()].filter(k => !k.includes('/')).map(k => 'c:' + k)), pads = Object.keys(ACTIONS).map(k => 'a:' + k);
  const cell = (kind, i, list) => { const now = midi.lpd.fn[kind][i]; if (now && !list.includes(now)) list = [now, ...list]; const l = document.createElement('label'), s = document.createElement('select'); l.textContent = (kind == 'k' ? 'K' : 'Pad ') + (i + 1); s.append(new Option('Nothing', ''), ...list.map(t => new Option(midi.label(t), t))); s.value = midi.lpd.fn[kind][i] || ''; s.onchange = () => { midi.lpd.fn[kind][i] = s.value; midi.save(); }; l.append(s); return l; };
  $('lpdMap').replaceChildren(...[0, 1, 2, 3, 4, 5, 6, 7].map(i => cell('k', i, knobs)), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => cell('p', i, pads)));
}
const midiTry = f => async () => { try { await midi.start(); await f?.(); } catch (e) { toast('MIDI is not available: ' + e.message); } };
$('connect').onclick = midiTry(); $('lpdSetup').onclick = midiTry(() => midi.setup()); $('midiClear').onclick = () => midi.clear(); $('pickup').onclick = () => { midi.pickup = !midi.pickup; midi.save(); };
$('learn').onclick = midiTry(() => { const on = midi.toggleLearn(); $('learn').classList.toggle('on', on); document.body.classList.toggle('learn', on); });
midi.save(); if (midi.lpd || Object.keys(midi.map).length) midi.start().catch(() => {});

// Presets: the whole look, scene settings and timeline. Files in presets/ on the server show up for everyone.
let mine = store.get('presets', {}), shared = {};
const snapshot = () => ({ app: 'chladni', words: { ...words }, trans: +$('trans').value, milk: milkName || undefined, clips: { now: clips.now.map(x => x && [...x]), blend: [...clips.blend], op: clips.op.map((_, i) => controls.get(`clip${i + 1}:op`)?.get() ?? 1) }, scene: scenes[idx], params: baseParams(), look: base(), style: $('style').value, timeline: tl.dump(), palette: { ...palette }, fx: fxState(), layer: { ...layer, params: gfx.layer ? { ...gfx.layer.params } : undefined }, mods: Object.fromEntries([...mods].filter(([k]) => !k.includes('/') || k.startsWith(scenes[idx] + '/')).map(([k, m]) => [k, { ...m }])) });
const listPresets = sel => { const g = (label, o) => { const e = document.createElement('optgroup'); e.label = label; for (const n of Object.keys(o).sort()) e.append(new Option(n, label[0] + n)); return e; }; $('presets').replaceChildren(new Option('Load a preset…', ''), g('Mine', mine), g('Server', shared)); $('presets').value = sel || ''; };
async function applyPreset(p, glide = true) { if (p?.app != 'chladni' || !p.look) return toast('That is not a preset from this app.'); for (const [k, , , , def] of GLOBALS) if (['glow', 'trails', 'lop'].includes(k) && !(k in p.look)) controls.get(k).set(def, 'load'); const secs = glide ? v.morph : 0, from = { ...v }, fromP = { ...params }, fromPal = gfx.palette, same = p.scene == scenes[idx] && secs > 0; endGlide(); setChain(p.fx); for (const k in p.look) if (k != 'morph') controls.get(k)?.set(p.look[k], 'load'); setWords(p.words); if (Number.isInteger(p.trans)) setTrans(p.trans); if (p.clips) applyClips(p.clips); if (p.milk) { milkName = p.milk; milk?.load(milkName, secs || 2); $('milk').value = milkName; } setMods(p.mods); store.set('mods', Object.fromEntries(mods)); setPalette(p.palette?.name || '', p.palette?.colors); setLayer(p.layer); $('style').value = p.style || 'chrome'; $('style').onchange(); tl.load(p.timeline); $('loop').value = tl.loop; tl.applied = p.scene; const i = scenes.indexOf(p.scene); if (same) for (const k in p.params || {}) controls.get(p.scene + '/' + k)?.set(p.params[k], 'load'); else if (i >= 0) await loadScene(i, p.params); else toast(`This preset needs ${p.scene}, which is not in the scenes folder.`); if (secs > 0) startGlide(secs, from, same ? fromP : null, fromPal); saveTl(); }
const current = () => { const s = $('presets').value; return s && (s[0] == 'M' ? mine : shared)[s.slice(1)]; }; $('presets').onchange = () => { const p = current(), s = $('presets').value; if (p) { checkpoint(); applyPreset(p); $('presets').value = s; } };
$('savePreset').onclick = () => { const n = $('presetName').value.trim(); if (!n) { $('presetName').focus(); return toast('Give the preset a name first.', 3000); } mine[n] = snapshot(); store.set('presets', mine); listPresets('M' + n); $('presetName').value = ''; toast(`Saved ${n}.`, 2000); };
$('delPreset').onclick = () => { const s = $('presets').value; if (s[0] != 'M') return toast('Choose one of your own presets first.', 3000); if (confirm(`Delete ${s.slice(1)}?`)) { delete mine[s.slice(1)]; store.set('presets', mine); listPresets(); } };
$('exportPreset').onclick = () => { const n = ($('presets').value.slice(1) || 'look').replace(/[^\w -]/g, ''), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 1)], { type: 'application/json' })); a.download = n + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
$('importPreset').onclick = () => $('presetFile').click(); $('presetFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const p = JSON.parse(await f.text()); await applyPreset(p); if (p.app == 'chladni') { const n = f.name.replace(/\.json$/, ''); mine[n] = p; store.set('presets', mine); listPresets('M' + n); } } catch { toast('That file is not a readable preset.'); } };
$('resetLook').onclick = () => { checkpoint(); for (const [id, , , , def] of [...GLOBALS, ...MODEL]) controls.get(id).set(def, 'load'); setMods({}); store.set('mods', {}); setPalette(''); setLayer(null); setChain(null); setWords(null); setTrans(0); };

// Undo: a snapshot is taken just before each change made by hand
const past = []; let undoing = false;
function checkpoint() { if (idx < 0 || undoing) return; const s = JSON.stringify(snapshot()); if (past.at(-1) != s) past.push(s); if (past.length > 40) past.shift(); $('undo').disabled = false; }
async function undo() { if (undoing) return; undoing = true; try { const now = JSON.stringify(snapshot()); let s; do s = past.pop(); while (s && s == now); if (s) await applyPreset(JSON.parse(s), false); else toast('Nothing to undo.', 2000); } finally { undoing = false; $('undo').disabled = !past.length; } }
for (const e of ['pointerdown', 'keydown']) $('panel').addEventListener(e, x => { if (x.target.matches('input[type=range]') && !x.repeat && (e == 'pointerdown' || /^(Arrow|Page|Home|End)/.test(x.key))) checkpoint(); }, true);
modWatch.add(when => when == 'before' ? checkpoint() : store.set('mods', Object.fromEntries(mods))); $('undo').onclick = undo; $('undo').disabled = true;
const names = Object.keys(PALETTES), nextPalette = () => { checkpoint(); setPalette(names[(names.indexOf(palette.name) + 1) % names.length]); hud(palette.name); };
const shuffle = () => { checkpoint(); const other = names.filter(n => n != palette.name); setPalette(other[Math.floor(Math.random() * other.length)]); step(1 + Math.floor(Math.random() * (scenes.length - 1))); }; $('shuffle').onclick = shuffle;
setChain(q.has('fx') ? q.get('fx').split(',').map(id => ({ id })) : store.get('fx', null)); setMods(store.get('mods', {})); { const p = q.has('palette') ? { name: names.find(n => n.toLowerCase() == q.get('palette').toLowerCase()) } : store.get('palette', {}); setPalette(p?.name || '', p?.colors); }
listPresets(); list('presets/').then(async fs => { for (const n of fs.filter(n => n.endsWith('.json'))) try { shared[n.slice(0, -5)] = await (await fetch('presets/' + encodeURIComponent(n))).json(); } catch {} listPresets($('presets').value); if (q.has('preset')) { const p = mine[q.get('preset')] || shared[q.get('preset')]; if (p) { await sceneReady; applyPreset(p); } } }).catch(() => {});

// Gliding from one preset to the next. The sliders jump to where they are going; what is drawn takes its time.
let gliding = null;
function startGlide(secs, from, fromP, pal) { const l = []; for (const [k] of [...GLOBALS, ...MODEL]) { const c = controls.get(k); if (!['morph', 'fade', 'scale', 'cycle'].includes(k) && from[k] != c.get()) l.push([k, from[k], c.get()]); } for (const k in fromP || {}) { const id = scenes[idx] + '/' + k, c = controls.get(id); if (c && fromP[k] != c.get()) l.push([id, fromP[k], c.get()]); } gliding = { t: 0, secs, l, at: performance.now(), pal: pal && gfx.palette && pal != gfx.palette ? [pal, gfx.palette] : null }; glideTick(0); }
function glideTick(dt) { if (!gliding) return; const G = gliding; G.t = Math.min(1, G.t + dt / G.secs); const k = G.t * G.t * (3 - 2 * G.t); for (const [id, a, b] of G.l) { const c = controls.get(id); if (c && !mods.has(id) && c.touched < G.at) { const x = a + (b - a) * k; c.apply(c.step ? Math.round(x / c.step) * c.step : x, 'mod'); } } if (G.pal) gfx.palette = G.pal[1].map((x, i) => G.pal[0][i] + (x - G.pal[0][i]) * k); if (G.t >= 1) endGlide(); }
function endGlide() { if (!gliding) return; const G = gliding; gliding = null; for (const [id] of G.l) { const c = controls.get(id); c?.apply(c.get(), 'mod'); } if (G.pal && palette.colors) gfx.palette = floats(palette.colors); }

// Transitions, tempo and the autopilot
function setTrans(i) { i = i >= -1 && i < TRANSITIONS.length ? i : 0; $('trans').value = i; gfx.kind = i; store.set('trans', i); }
$('trans').append(...TRANSITIONS.map((t, i) => new Option(t, i)), new Option('Surprise me', -1)); $('trans').onchange = () => setTrans(+$('trans').value); setTrans(q.has('trans') ? +q.get('trans') : store.get('trans', 0));
const saveDrive = () => store.set('drive', drive); for (const [id, k] of [['every', 'every'], ['scope', 'scope'], ['cut', 'cut'], ['quant', 'quant']]) { $(id).value = drive[k]; $(id).onchange = () => { drive[k] = +$(id).value; if (k == 'every' && drive.every) drive.last = drive.every; if (k == 'quant') queue = null; barCount = 0; saveDrive(); }; }
if (q.has('auto')) { drive.every = +q.get('auto') || 8; $('every').value = drive.every; }
$('tap').onclick = press.tap; $('bpmAuto').onclick = () => { clock.auto = !clock.auto; clock.taps = []; paintTempo(); };
const dots = [...$('beats').children], paintTempo = () => { $('bpm').textContent = clock.locked || !clock.auto ? Math.round(clock.bpm * 10) / 10 + ' BPM' : 'Listening…'; $('bpmAuto').classList.toggle('on', clock.auto); dots.forEach((d, i) => d.classList.toggle('on', i == ((Math.floor(clock.pos) % 4) + 4) % 4)); };
let barCount = 0, top = .2, quiet = 0, lastCut = 0, seenBeat = 0; const pickOne = l => l[Math.floor(Math.random() * l.length)];
function surprise(cut) {
  cutNext = cut; changed = performance.now(); if (scenes[idx] == 'milkdrop.frag' && Math.random() < .6) { cutNext = false; return nextMilk(cut ? 0 : undefined); }
  const choice = scenes.filter((n, i) => i != idx && (gfx.has || !n.startsWith('image'))); if (!choice.length) return; const n = pickOne(choice);
  if (drive.scope > 0 && Math.random() < .5) setPalette(pickOne(names.filter(x => x != palette.name)));
  if (drive.scope > 1) { if (Math.random() < .35) setLayer({ name: pickOne(choice.filter(x => x != n && !x.startsWith('image') && x != 'milkdrop.frag')), blend: pickOne([0, 0, 1, 3]) }); else if (layer.name && Math.random() < .6) setLayer(null); if (Math.random() < .3) { setFx(2, { id: pickOne(Object.keys(EFFECTS)), p: { amt: .7 } }); saveFx(); } else if (fxs[2] && Math.random() < .7) { setFx(2, null); saveFx(); } }
  loadScene(scenes.indexOf(n));
}
function driveTick(dt) {
  clock.update(audio, dt); if (clock.beat) { if (!document.body.classList.contains('idle')) paintTempo(); if (queue && (drive.quant == 1 || clock.bar)) { const f = queue; queue = null; f(); } }
  if (!source) return; const now = performance.now(), cues = tl.on && tl.cues.length; top = Math.max(audio.bass, top * Math.exp(-dt / 20), .12); if (audio.bass < top * .35) quiet += dt; else if (audio.bass > top * .65) { if (quiet > 1.5 && drive.cut && !cues && now - lastCut > 2000) { lastCut = now; press.hit(); surprise(true); } quiet = 0; }
  if (audio.beats != seenBeat) { seenBeat = audio.beats; if (drive.cut == 2 && !cues && audio.bass > top * .8 && now - lastCut > 4 * 60000 / clock.bpm) { lastCut = now; surprise(true); } }
  if (clock.bar && drive.every && !cues && ++barCount >= drive.every) { barCount = 0; surprise(false); }
}

// MilkDrop, drawn by Butterchurn. It is a big download, so it is only fetched when a scene needs it.
let milk, milkName = store.get('milk', ''), milkBusy = false;
async function startMilk() { if (milkBusy) return; milkBusy = true; try { const M = await import('./milkdrop.js'); await audio.init(); milk = new M.Milk(audio.ctx, audio.bus); $('milk').replaceChildren(...M.NAMES.map(n => new Option(n, n))); playMilk(M.NAMES.includes(milkName) ? milkName : pickOne(M.NAMES), 0); } catch (e) { toast('MilkDrop did not start: ' + e.message, 12000); } }
function playMilk(n, blend = Math.max(.1, v.fade)) { milkName = n; milk.load(n, blend); $('milk').value = n; store.set('milk', n); }
const nextMilk = blend => { if (!milk) return loadScene(scenes.indexOf('milkdrop.frag')); playMilk(pickOne([...$('milk').options]).value, blend); }; $('milk').onchange = () => playMilk($('milk').value); $('milkNext').onclick = () => nextMilk();

// Text
const W = new Words(); let words = null; for (const f in FONTS) $('wfont').add(new Option(f, f)); STYLES.forEach((t, i) => $('wstyle').add(new Option(t, i))); MOVES.forEach((t, i) => $('wmove').add(new Option(t, i)));
function setWords(o) { words = { text: String(o?.text ?? '').slice(0, 2000), font: o?.font in FONTS ? o.font : 'Heavy', style: Math.min(3, o?.style | 0), move: Math.min(4, o?.move | 0), outline: !!o?.outline }; $('wtext').value = words.text; $('wfont').value = words.font; $('wstyle').value = words.style; $('wmove').value = words.move; $('woutline').checked = words.outline; gfx.wordStyle = words.style; W.key = ''; store.set('words', words); }
const readWords = () => { words = { text: $('wtext').value.slice(0, 2000), font: $('wfont').value, style: +$('wstyle').value, move: +$('wmove').value, outline: $('woutline').checked }; gfx.wordStyle = words.style; store.set('words', words); }; $('wtext').onfocus = () => checkpoint(); $('wtext').oninput = readWords; for (const id of ['wfont', 'wstyle', 'wmove', 'woutline']) $(id).onchange = () => { checkpoint(); readWords(); };
setWords(q.has('text') ? { ...store.get('words', {}), text: q.get('text') } : store.get('words', null));

// Clip grid
const clips = new Clips(store, { gfx, clock, fade: () => v.cfade, changed: () => drawClips(), problem: m => toast(m), scene: async n => { if (!scenes.includes(n)) throw Error('that scene is not here'); const src = texts.get(n) ?? await fetchScene(n), meta = parse(src), saved = store.get('scene.' + n, {}); return { src, meta, params: Object.fromEntries(meta.params.map(p => [p.id, Number.isFinite(saved[p.id]) ? saved[p.id] : p.def])) }; } });
const applyClips = o => { clips.blend = clips.blend.map((b, i) => o.blend?.[i] ?? b); o.op?.forEach((x, i) => controls.get(`clip${i + 1}:op`)?.set(x, 'load')); for (let l = 0; l < LAYERS; l++) { const n = o.now?.[l], was = clips.now[l]; if (!n) { if (was) clips.stop(l); } else if (!was || was[0] != n[0] || was[1] != n[1]) clips.play(l, n[1], n[0]); } drawClips(); };
const useDeck = d => { clips.deck = d; clips.save(); drawClips(); }, tap2 = f => () => launch(f); let cellAt = null;
for (let d = 0; d < DECKS; d++) { const b = document.createElement('button'); b.textContent = 'Deck ' + (d + 1); b.onclick = () => useDeck(d); $('decks').append(b); }
{ const head = document.createElement('div'); head.className = 'crow chead'; head.append(document.createElement('span')); for (let c = 0; c < COLS; c++) { const b = document.createElement('button'); b.textContent = c + 1; b.ariaLabel = `Play column ${c + 1}`; b.onclick = tap2(() => clips.column(c)); head.append(b); } $('clipRows').append(head); }
const rows = Array.from({ length: LAYERS }, (_, l) => l).reverse().map(l => {
  const r = document.createElement('div'), side = document.createElement('div'), t = document.createElement('div'), n = document.createElement('b'), s = document.createElement('select'), x = document.createElement('button'), box = document.createElement('div'); r.className = 'crow'; side.className = 'cside'; t.className = 'row mid'; n.textContent = 'Layer ' + (l + 1); CLIP_BLENDS.forEach((b, i) => s.add(new Option(b, i))); s.ariaLabel = `How layer ${l + 1} mixes`; s.onchange = () => { clips.blend[l] = +s.value; clips.save(); }; x.textContent = 'Stop'; x.onclick = tap2(() => clips.stop(l)); t.append(n, x); side.append(t, s, box); r.append(side); slider(box, `clip${l + 1}:op`, 'Opacity', 0, 1, 1, 0, 1, y => clips.op[l] = y).label = `Clip layer ${l + 1} opacity`;
  const cells = Array.from({ length: COLS }, (_, c) => { const b = document.createElement('button'), i = document.createElement('img'), w = document.createElement('span'); b.className = 'cell'; i.alt = ''; b.append(i, w); b.onclick = () => clips.cell(l, c) ? launch(() => clips.play(l, c)) : editCell(l, c); b.oncontextmenu = e => { e.preventDefault(); editCell(l, c); }; b.ondragover = e => { e.preventDefault(); b.classList.add('over'); }; b.ondragleave = () => b.classList.remove('over'); b.ondrop = e => { e.preventDefault(); e.stopPropagation(); b.classList.remove('over'); addFiles(l, c, e.dataTransfer.files); }; r.append(b); return { b, i, w }; });
  $('clipRows').append(r); return { l, s, x, cells };
});
function drawClips() { if (!rows) return; [...$('decks').children].forEach((b, d) => b.classList.toggle('on', d == clips.deck)); for (const { l, s, x, cells } of rows) { s.value = clips.blend[l]; x.disabled = !clips.now[l]; cells.forEach(({ b, i, w }, c) => { const k = clips.cell(l, c), on = clips.now[l]?.[0] == clips.deck && clips.now[l][1] == c, src = !k ? '' : k.t == 'scene' ? own1[k.scene] ? thumbs[k.scene] || '' : `thumbs/${encodeURIComponent(k.scene.slice(0, -5))}.jpg` : k.thumb; i.hidden = !src; if (src && i.getAttribute('src') != src) i.src = src; w.textContent = k ? k.t == 'scene' ? label(k.scene) : k.name.replace(/\.[^.]+$/, '') : '+'; b.classList.toggle('empty', !k); b.classList.toggle('on', on); b.ariaLabel = k ? `Layer ${l + 1}, column ${c + 1}: ${w.textContent}${on ? ', playing' : ''}` : `Add a clip to layer ${l + 1}, column ${c + 1}`; }); } }
async function addFiles(l, c, files) { const fs = [...files].filter(f => /^(image|video)\//.test(f.type)); if (!fs.length) return toast('Clips can be images or videos.', 3000); toast(fs.length > 1 ? `Adding ${fs.length} clips…` : 'Adding the clip…', 60000); navigator.storage?.persist?.().catch(() => {}); let at = c, n = 0; for (const f of fs) { while (at < COLS && at > c && clips.cell(l, at)) at++; if (at >= COLS) { toast(`Added ${n}. The rest did not fit on this layer.`, 5000); return; } try { await clips.addFile(l, at, f); n++; } catch (e) { toast(`${f.name}: ${e.message}`, 8000); return; } at++; } $('toast').hidden = true; }
function editCell(l, c) {
  cellAt = [l, c]; const k = clips.cell(l, c), media = k?.t == 'media'; $('cellTitle').textContent = k ? k.t == 'scene' ? label(k.scene) : k.name : `Layer ${l + 1}, column ${c + 1}`; $('cellLib').replaceChildren(new Option('From the media folder…', ''), ...[...$('library').options].filter(o => VID.test(o.value) || IMG.test(o.value)).map(o => new Option(o.text, o.value))); $('cellLib').hidden = $('cellLib').options.length < 2; $('cellScenes').replaceChildren(new Option('A scene…', ''), ...scenes.map(n => new Option(label(n), n)));
  $('cellSet').hidden = !k; $('cellMedia').hidden = !media; $('cellBeatsBox').hidden = !(media && k.video); $('cellFit').value = k?.fit || 0; $('cellBeats').value = k?.beats || 0; $('cellDrop').value = k?.drop || 0; $('cell').showModal();
}
BEATS.forEach(([n, t]) => $('cellBeats').add(new Option(t, n))); const change = (k, x) => { const c = clips.cell(...cellAt); if (c) { c[k] = x; clips.save(); } }; $('cellFit').onchange = e => change('fit', +e.target.value); $('cellBeats').onchange = e => change('beats', +e.target.value); $('cellDrop').oninput = e => change('drop', +e.target.value);
$('cellFile').onclick = () => $('clipFile').click(); $('clipFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; $('cell').close(); if (f.length) addFiles(...cellAt, f); }; $('cellLib').onchange = async e => { const n = e.target.value; if (!n) return; $('cell').close(); try { await clips.addLib(...cellAt, n, VID.test(n)); } catch (x) { toast(`${n}: ${x.message}`); } };
$('cellScenes').onchange = e => { const n = e.target.value; if (!n) return; clips.addScene(...cellAt, n, n == scenes[idx] ? baseParams() : undefined); $('cell').close(); }; $('cellRemove').onclick = () => { const [l, c] = cellAt; if (clips.now[l]?.[0] == clips.deck && clips.now[l][1] == c) clips.stop(l); clips.put(l, c, null); $('cell').close(); }; $('cellClose').onclick = () => $('cell').close();
const showClips = on => { $('clips').hidden = !on; if (on) { showTl(false); if (pinned) hide(false); drawClips(); } }; $('clipsOpen').onclick = () => showClips($('clips').hidden); $('clipsClose').onclick = () => showClips(false); $('clipStop').onclick = press.clipstop;
$('clipPads').onclick = () => { if (!midi.lpd) return toast('Connect an LPD8 first, under Control.', 3000); const on = midi.lpd.fn.p[0] != 'a:col1'; if (on) { store.set('padsWere', midi.lpd.fn.p); midi.lpd.fn.p = [1, 2, 3, 4, 5, 6, 7, 8].map(n => 'a:col' + n); } else midi.lpd.fn.p = store.get('padsWere', null) || ['a:prev', 'a:next', 'a:hit', 'a:black', 'a:preset1', 'a:preset2', 'a:preset3', 'a:preset4']; midi.save(); toast(on ? 'LPD8 pads now play clip columns 1 to 8.' : 'LPD8 pads are back to how they were.', 3000); };

// Projection mapping and domes. This belongs to the room, not the look, so it stays out of presets.
let map = store.get('map', null); if (!good(map)) map = { shape: 0, quads: [WHOLE()], grid: false }; map.src = [0, 1, 2, 3].map(i => Math.min(4, Math.max(0, map.src?.[i] | 0))); map.feather = [0, 1, 2, 3].map(i => Math.min(1, Math.max(0, +map.feather?.[i] || 0))); map.masks = Array.isArray(map.masks) ? map.masks.filter(m => Array.isArray(m) && m.length > 2 && m.every(p => p?.length == 2 && p.every(Number.isFinite))) : []; const saveMap = () => store.set('map', { ...map, grid: false });
const mapped = () => map.shape || map.grid || map.masks.length ? { quads: (map.shape == 1 ? map.quads : [WHOLE()]).map(inverse), dome: map.shape > 1 ? map.shape - 1 : 0, grid: map.grid, src: map.shape == 1 ? map.src : null, feather: map.shape == 1 ? map.feather : null } : null;
const drawMasks = () => { if (!map.masks.length) return gfx.setMask(null); const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const g = c.getContext('2d'); g.fillStyle = map.maskIn ? '#000' : '#fff'; g.fillRect(0, 0, 1920, 1080); g.fillStyle = map.maskIn ? '#fff' : '#000'; for (const m of map.masks) { g.beginPath(); m.forEach(([x, y]) => g.lineTo(x * 1920, y * 1080)); g.fill(); } gfx.setMask(c); };
const useMap = () => { drawMasks(); gfx.setMap(mapped()); $('surfSrc').value = map.src[pins.pick]; $('surfSoft').value = map.feather[pins.pick]; $('maskIn').checked = !!map.maskIn; $('maskClear').disabled = !map.masks.length; $('mapShape').value = map.shape; $('pinBox').hidden = map.shape != 1; $('mapGrid').classList.toggle('on', !!map.grid); $('surface').replaceChildren(...map.quads.map((_, i) => new Option('Surface ' + (i + 1), i))); $('surface').value = pins.pick; $('addSurface').disabled = map.quads.length > 3; $('delSurface').disabled = map.quads.length < 2; if (map.shape != 1) editPins(false); if (!$('pins').hidden) pins.paint(); };
const pins = new Handles($('pins'), () => map, done => { gfx.setMap(mapped()); if (done) saveMap(); }), editPins = on => { $('pins').hidden = !on; $('editPins').classList.toggle('on', on); if (on) pins.paint(); };
$('mapShape').onchange = () => { map.shape = +$('mapShape').value; useMap(); saveMap(); if (map.shape == 1) editPins(true); if (map.shape > 1) setFrame('1:1'); }; $('mapGrid').onclick = () => { map.grid = !map.grid; useMap(); }; $('editPins').onclick = () => editPins($('pins').hidden);
$('surface').onchange = () => { pins.pick = +$('surface').value; useMap(); pins.paint(); }; $('surfSrc').onchange = () => { map.src[pins.pick] = +$('surfSrc').value; useMap(); saveMap(); }; $('surfSoft').oninput = () => { map.feather[pins.pick] = +$('surfSoft').value; gfx.setMap(mapped()); }; $('surfSoft').onchange = saveMap;
// Masks: click round the shape, then double-click or press Enter to close it
let drawing = null; const maskSvg = $('maskDraw'), shape = pts => `<polygon points="${pts.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')}"/>`, paintDraw = p => maskSvg.innerHTML = map.masks.map(shape).join('') + (drawing ? `<polyline points="${[...drawing, ...(p ? [p] : [])].map(([x, y]) => `${x * 100},${y * 100}`).join(' ')}"/>` : '');
const drawMask = on => { drawing = on ? [] : null; maskSvg.toggleAttribute('hidden', !on); $('maskNew').classList.toggle('on', on); if (on) { editPins(false); paintDraw(); toast('Click round the shape. Double-click or press Enter to finish, Esc to cancel.', 5000); } }, endMask = () => { if (drawing?.length > 2) { map.masks.push(drawing); saveMap(); } drawMask(false); useMap(); }, spot = e => { const r = maskSvg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
maskSvg.onclick = e => { if (e.detail > 1) return; drawing?.push(spot(e)); paintDraw(); }; maskSvg.onpointermove = e => drawing?.length && paintDraw(spot(e)); maskSvg.ondblclick = endMask; $('maskNew').onclick = () => drawMask(!drawing); $('maskClear').onclick = () => { map.masks = []; useMap(); saveMap(); }; $('maskIn').onchange = () => { map.maskIn = $('maskIn').checked; useMap(); saveMap(); }; $('addSurface').onclick = () => { const k = map.quads.length; map.quads.push([[.3, .3], [.7, .3], [.7, .7], [.3, .7]].map(([x, y]) => [x + (k - 2) * .06, y + (k - 2) * .06])); pins.pick = k; useMap(); saveMap(); editPins(true); };
$('delSurface').onclick = () => { map.quads.splice(pins.pick, 1); for (const k of ['src', 'feather']) map[k].push(...map[k].splice(pins.pick, 1).map(() => 0)); pins.pick = 0; useMap(); saveMap(); }; $('resetPins').onclick = () => { map.quads[pins.pick] = WHOLE(); useMap(); saveMap(); };

// Scene browser. Pictures come with the app; your own shaders get one the first time they run.
let thumbs = store.get('thumbs', {}), thumbAt = 0; const label = n => n.replace(/\.frag$/, '').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase());
function drawGrid() { $('tiles').replaceChildren(...scenes.map((n, i) => { const b = document.createElement('button'), m = document.createElement('img'), s = document.createElement('span'); m.alt = ''; m.loading = 'lazy'; m.src = own1[n] ? thumbs[n] || 'data:,' : `thumbs/${encodeURIComponent(n.slice(0, -5))}.jpg`; s.textContent = label(n); b.append(m, s); b.dataset.i = i; b.onclick = () => { want = i; launch(() => loadScene(i)); }; return b; })); markGrid(); }
const markGrid = () => { for (const b of $('tiles').children) { b.classList.toggle('on', +b.dataset.i == idx); b.ariaCurrent = +b.dataset.i == idx; } }, browse = on => { $('grid').hidden = !on; if (on) $('tiles').children[idx]?.scrollIntoView({ block: 'center' }); }; $('browse').onclick = () => browse($('grid').hidden); $('gridClose').onclick = () => browse(false);
function takeThumb(now) { const n = scenes[idx]; if (!own1[n] || thumbs[n] || now - changed < 2500 || now - thumbAt < 2500) return; thumbAt = now; const c = document.createElement('canvas'); c.width = 240; c.height = 135; const a = gfx.w / gfx.h, w = a > 16 / 9 ? gfx.h * 16 / 9 : gfx.w, h = w * 9 / 16; c.getContext('2d').drawImage($('c'), (gfx.w - w) / 2, (gfx.h - h) / 2, w, h, 0, 0, 240, 135); thumbs[n] = c.toDataURL('image/jpeg', .7); store.set('thumbs', thumbs); drawGrid(); }

// Output
const FRAMES = { full: 0, '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 }; let still = false, box = ''; for (const k in FRAMES) $('frame').add(new Option(k == 'full' ? 'Fill the window' : k, k));
const setFrame = k => { $('frame').value = k in FRAMES ? k : 'full'; store.set('frame', $('frame').value); }; setFrame(q.get('frame') || store.get('frame', 'full')); $('frame').onchange = () => setFrame($('frame').value); $('still').onclick = () => still = true;
function fit() { const a = FRAMES[$('frame').value], W = innerWidth, H = innerHeight, w = a ? Math.min(W, H * a) : W, h = a ? w / a : H, css = `left:${(W - w) / 2}px;top:${(H - h) / 2}px;width:${w}px;height:${h}px`; if (css != box) $('c').style.cssText = $('pins').style.cssText = $('maskDraw').style.cssText = box = css; return [w, h]; }
const saveStill = () => $('c').toBlob(b => { if (!b) return toast('The picture could not be saved.'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `chladni-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); hud('Still saved'); });
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); $('full').onclick = full;
$('pop').onclick = () => {
  const w = open('', 'chladni-out', 'width=1280,height=720'); if (!w) return toast('The browser blocked the second window. Allow pop-ups for this site.');
  w.document.body.innerHTML = '<title>Chladni output</title><video autoplay muted playsinline style="position:fixed;inset:0;width:100%;height:100%;object-fit:cover;background:#000">'; w.document.body.style.margin = 0;
  const vid = w.document.querySelector('video'); vid.srcObject = $('c').captureStream(60); vid.ondblclick = () => vid.requestFullscreen(); toast('Move it to the other display and double-click to fill the screen. Keep this window visible too.');
};
let rec; $('rec').onclick = () => {
  if (rec) return rec.stop(); if (!window.MediaRecorder) return toast('This browser cannot record.');
  const s = $('c').captureStream(60); if (audio.rec) s.addTrack(audio.rec.stream.getAudioTracks()[0]);
  const type = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), chunks = [];
  try { rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 25e6 }); } catch (e) { return toast(e.message); }
  rec.ondataavailable = e => chunks.push(e.data); rec.onstop = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type })); a.download = `chladni-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); rec = null; $('rec').textContent = 'Record'; $('rec').classList.remove('on'); };
  rec.start(1000); $('rec').textContent = 'Stop recording'; $('rec').classList.add('on');
};

// Panel and keys
let pinned = false, seen = performance.now(); const wake = () => { if (!pinned) { seen = performance.now(); document.body.classList.remove('idle'); } };
for (const e of ['pointermove', 'pointerdown', 'focusin']) addEventListener(e, wake); $('panel').addEventListener('scroll', wake);
const hide = h => { pinned = h; document.body.classList.toggle('idle', h); seen = performance.now(); };
$('helpOpen').onclick = () => $('help').showModal(); $('hide').onclick = () => { hide(true); toast('Press H or tap the picture to bring the panel back.', 3000); }; document.addEventListener('click', e => { if (pinned && (e.target == $('c') || e.target == document.body || e.target == document.documentElement)) hide(false); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'z' && !e.shiftKey && !e.target.matches('input:not([type=range]),textarea')) { e.preventDefault(); return undo(); } if (e.target.matches('input:not([type=range]),select,textarea') || e.target.matches('input') && /^arrow/i.test(e.key) || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
  if (k == 'arrowright') step(1); else if (k == 'arrowleft') step(-1); else if (k == 'f') full(); else if (k == 'h') hide(!pinned); else if (k == 't') showTl($('timeline').hidden); else if (k == 'r') { texts.delete(scenes[idx]); loadScene(idx); } else if (k == '?') $('help').showModal(); else if (k == 'b') press.hit(); else if (k == 'x') shuffle(); else if (k == 'p') nextPalette(); else if (k == 's') still = true; else if (k == 'u') undo(); else if (drawing && k == 'enter') endMask(); else if (k == 'c') showClips($('clips').hidden); else if (k == 'g') browse($('grid').hidden); else if (k == 'escape') { browse(false); editPins(false); drawMask(false); } else if (k == 'a') press.auto(); else if (k == 'm') press.tap(); else if (k == 'n') press.milk(); else if (e.shiftKey && /^Digit[1-8]$/.test(e.code)) press['col' + e.code.slice(5)](); else if (/^[1-8]$/.test(k)) nth(+k); else if (k == ' ' && !e.target.matches('button')) { e.preventDefault(); toggle(); } });
$('prev').onclick = () => midi.learning ? midi.pick('a:prev', 'previous scene') : step(-1); $('next').onclick = () => midi.learning ? midi.pick('a:next', 'next scene') : step(1); $('scene').onchange = e => { const i = want = +e.target.value; launch(() => loadScene(i)); };

// Phone, OSC and lights, through the helper
const lamps = Object.assign({ on: false, cols: 16, rows: 1, uni: 0, bright: 1 }, store.get('lamps', {})); let link;
const orders = {
  set: m => { const pn = /^p(\d)$/.exec(m.id), c = pn ? [...controls.values()].filter(x => x.id.includes('/'))[pn[1]] : controls.get(m.id) || [...controls.values()].find(x => x.id.endsWith('/' + m.id)); if (c && Number.isFinite(m.v)) c.set01(Math.min(1, Math.max(0, m.v)), 'remote'); },
  act: m => { if (Object.hasOwn(actions, m.name)) actions[m.name](m.on !== false); },
  scene: m => { const i = typeof m.name == 'number' ? m.name : scenes.findIndex(n => n == m.name || n.slice(0, -5) == String(m.name).toLowerCase().replace(/ /g, '-')); if (i >= 0 && i < scenes.length) { want = i; launch(() => loadScene(i)); } },
  preset: m => { if (typeof m.name == 'number') return nth(m.name); const p = Object.hasOwn(mine, m.name) ? mine[m.name] : Object.hasOwn(shared, m.name) ? shared[m.name] : null; if (p) launch(() => applyPreset(p)); },
  text: m => setWords({ ...words, text: m.text }), bpm: m => { if (m.v >= 50 && m.v <= 220) { clock.auto = false; clock.locked = true; clock.bpm = m.v; } },
  clip: m => { if (clips.cell(m.l, m.c)) launch(() => clips.play(m.l, m.c)); }, stop: m => { if (m.l >= 0 && m.l < LAYERS) launch(() => clips.stop(m.l)); }, deck: m => { if (m.d >= 0 && m.d < DECKS) useDeck(m.d | 0); } };
const SAY = { off: 'Off', joining: 'Joining the helper…', on: 'On', lost: 'The helper is not answering. Is the link container running?' };
link = new Link(store, { order: m => { if (Object.hasOwn(orders, m.t)) orders[m.t](m); }, status: s => { $('linkState').textContent = SAY[s]; $('linkOn').classList.toggle('on', s != 'off'); $('linkOn').textContent = s == 'off' ? 'Switch on' : 'Switch off'; $('linkMore').hidden = s != 'on'; $('lampBox').hidden = !link?.lights; },
  state: () => ({ scene: scenes[idx], scenes: scenes.map(n => ({ n, label: label(n), pic: own1[n] ? '' : `thumbs/${encodeURIComponent(n.slice(0, -5))}.jpg` })), presets: [...new Set([...Object.keys(mine), ...Object.keys(shared)])].sort(), auto: !!drive.every, text: words.text, deck: clips.deck, playing: clips.now.map(x => x && x[0] == clips.deck ? x[1] : null),
    clips: clips.decks[clips.deck].map(r => r.map(c => c && { n: c.t == 'scene' ? label(c.scene) : c.name.replace(/\.[^.]+$/, ''), pic: c.t == 'scene' ? own1[c.scene] ? '' : `thumbs/${encodeURIComponent(c.scene.slice(0, -5))}.jpg` : c.thumb })), controls: [...controls.values()].filter(c => c.id != 'scale').sort((a, b) => b.id.includes('/') - a.id.includes('/')).map(c => ({ id: c.id, label: c.label, v: +c.get01().toFixed(3), show: String(+c.get().toFixed(2)) })) }) });
$('linkOn').onclick = () => link.toggle(); $('linkUrl').textContent = new URL('remote.html', location.href).href; $('linkKey').value = store.get('linkKey', ''); $('linkKey').onchange = () => { store.set('linkKey', $('linkKey').value.trim()); if (link.on) { link.toggle(); link.toggle(); } };
for (const [id, k, lo, hi] of [['lampCols', 'cols', 1, 170], ['lampRows', 'rows', 1, 64], ['lampUni', 'uni', 0, 32767]]) { $(id).value = lamps[k]; $(id).onchange = () => { lamps[k] = Math.min(hi, Math.max(lo, +$(id).value | 0)); $(id).value = lamps[k]; store.set('lamps', lamps); }; } $('lampBright').value = lamps.bright; $('lampBright').oninput = () => { lamps.bright = +$('lampBright').value; store.set('lamps', lamps); }; const paintLamps = () => { $('lampOn').classList.toggle('on', lamps.on); $('lampOn').textContent = lamps.on ? 'Lights on' : 'Lights off'; }; $('lampOn').onclick = () => { lamps.on = !lamps.on; store.set('lamps', lamps); paintLamps(); }; paintLamps();

useMap(); window.chladni = { link, lamps, clock, drive, surprise, applyPreset, snapshot, setWords, step, get milk() { return milk; }, clips, launch, actions, ACTIONS, get scenes() { return scenes; }, get map() { return map; }, useMap, audio, gfx, v, fxs, setChain, tl, midi, controls }; // handy from the console
let last = performance.now(); const bars = [...$('meter').children];
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(.001, (now - last) / 1000)); last = now;
  audio.gain = v.gain; audio.release = v.release; audio.update(dt); driveTick(dt); tl.tick(!$('timeline').hidden && !document.body.classList.contains('idle')); modulate(audio); glideTick(dt); clips.tick(dt, gfx.frozen);
  if (gfx.usesMilk) { if (!milk) startMilk(); else if (!gfx.frozen) { milk.draw(gfx.w, gfx.h); gfx.setMilk(milk.canvas); } }
  if (!words.text.trim() || !(v.topa > 0)) gfx.setWords(null); else if (W.draw(words, v.tsize, clock, audio.bass, gfx.w / gfx.h) || !gfx.words) gfx.setWords(W.canvas);
  const s = Math.min(devicePixelRatio, 2) * v.scale; const [fw, fh] = fit(); gfx.resize(fw * s, fh * s); const gt = gfx.frozen ? 1e-5 : dt; if (model && gfx.media == model.canvas && !gfx.frozen) model.draw(audio, dt, v, gfx.w, gfx.h); gfx.draw(audio, gt, v, params); if (still) { still = false; saveStill(); } takeThumb(now); link.tick(dt, audio, clock, scenes[idx]); if (lamps.on) link.lamps($('c'), lamps.cols, lamps.rows, lamps.uni, lamps.bright, now);
  gfx.hitv *= Math.exp(-dt * 5); gfx.black += ((gfx.blackout ? 1 : 0) - gfx.black) * Math.min(1, dt * 14);
  [audio.bass, audio.mid, audio.high, audio.beat].forEach((x, i) => bars[i].style.transform = `scaleX(${Math.min(1, x)})`);
  if (source && !pinned && now - seen > 4000 && !tl.armed && !document.activeElement?.matches('input:not([type=range]),select')) document.body.classList.add('idle');
  if (v.cycle > 0 && !(tl.on && tl.cues.length) && scenes.length > 1 && now - changed > v.cycle * 1000) { changed = now; step(1); }
}
try {
  scenes = (await list('scenes/')).filter(n => n.endsWith('.frag')).sort(); if (!scenes.length) throw Error('no .frag files in the scenes folder'); scenes = [...new Set([...scenes, ...Object.keys(BUILT)])].sort();
  scenes.push(...Object.keys(own1).filter(n => !scenes.includes(n)).sort()); fillScenes(); if (!q.has('preset')) setLayer(q.has('layer') ? { name: scenes.includes(q.get('layer') + '.frag') ? q.get('layer') + '.frag' : '', blend: 0 } : store.get('layer', null));
  await loadScene(Math.max(0, scenes.indexOf(q.has('scene') ? q.get('scene') + '.frag' : store.get('last', 'orb.frag'))));
  ok(); (async () => { for (const n of scenes) try { const s = texts.get(n) ?? await fetchScene(n); await gfx.warm(s, parse(s).params); } catch {} })();
} catch (e) { toast('Scenes could not be listed: ' + e.message, 1e9); }
list('media/').then(fs => { fs = fs.filter(n => VID.test(n) || IMG.test(n) || AUD.test(n) || MOD.test(n)); if (!fs.length) return; $('library').replaceChildren(new Option('From the media folder', ''), ...fs.map(n => new Option(n, n))); $('library').hidden = false; if (q.has('media') && fs.includes(q.get('media'))) openLib(q.get('media')); }).catch(() => {});
if (['mic', 'demo'].includes(q.get('source'))) use(q.get('source'));
requestAnimationFrame(frame);
