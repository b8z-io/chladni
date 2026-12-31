import { Audio } from './audio.js';
import { Gfx, parse, isToy, CHANNELS } from './gfx.js';
import { controls, slider, dropWhere, mods, setMods, modulate, modWatch } from './controls.js';
import { EFFECTS, COMMON } from './effects.js';
import { PALETTES, valid, floats, fromImage } from './palettes.js';
import { Midi } from './midi.js';
import { Timeline } from './timeline.js';
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('chladni.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('chladni.' + k, JSON.stringify(v)); } catch {} } };
let tt; const toast = (m, ms = 6000) => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, ms); };
const audio = new Audio($('player')); let gfx; try { gfx = new Gfx($('c')); } catch (e) { toast(e.message, 1e9); throw e; }

const GLOBALS = [['gain', 'Sensitivity', .2, 3, 1], ['release', 'Smoothness', 0, 1, .5], ['speed', 'Speed', 0, 3, 1], ['hue', 'Colour', 0, 1, .02], ['spread', 'Colour range', 0, 2, .6], ['bright', 'Brightness', .2, 2.5, 1], ['sym', 'Symmetry', 1, 16, 1, 1], ['punch', 'Beat zoom', 0, 1, .3], ['flash', 'Beat flash', 0, 1, .2], ['glow', 'Glow', 0, 1, 0], ['trails', 'Trails', 0, 1, 0], ['lop', 'Second scene strength', 0, 1, .6], ['cycle', 'Change scene every (s, 0 = off)', 0, 180, 0, 5], ['scale', 'Resolution', .25, 1, 1, .05]];
const MODEL = [['spin', 'Spin', -3, 3, .6], ['react', 'Reaction', 0, 2, .8]];
const v = Object.fromEntries([...GLOBALS, ...MODEL].map(g => [g[0], g[4]])); Object.assign(v, store.get('look', {}));
for (const g of GLOBALS) if (q.has(g[0]) && isFinite(+q.get(g[0]))) v[g[0]] = +q.get(g[0]);
// Saved values come from the sliders, not from v, because v also carries whatever the music is adding.
const live = src => src == 'auto' || src == 'mod', base = () => Object.fromEntries(Object.keys(v).map(k => [k, controls.get(k)?.get() ?? v[k]])), baseParams = () => Object.fromEntries(Object.keys(params).map(k => [k, controls.get(scenes[idx] + '/' + k)?.get() ?? params[k]]));
for (const [id, label, min, max, def, step] of GLOBALS) slider($(id == 'lop' ? 'layerParams' : 'globals'), id, label, min, max, v[id], step, def, (x, src) => { v[id] = x; if (!live(src)) store.set('look', base()); });
for (const [id, label, min, max, def, step] of MODEL) slider($('modelParams'), id, label, min, max, v[id], step, def, (x, src) => { v[id] = x; if (!live(src)) store.set('look', base()); });

// Scenes: every .frag file in the scenes folder is picked up from the server's directory listing.
const list = async dir => { const r = await fetch(dir, { cache: 'no-store' }); if (!r.ok) throw Error(`${dir} returned ${r.status}`); return (await r.json()).filter(f => f.type == 'file').map(f => f.name); };
let midi, ok; const sceneReady = new Promise(r => ok = r);
let scenes = [], idx = -1, params = {}, changed = performance.now(), ticket = 0, want = 0; const texts = new Map();
let own1 = store.get('shaders', {}); const fetchScene = async name => { if (own1[name]) { texts.set(name, own1[name]); return own1[name]; } const r = await fetch('scenes/' + encodeURIComponent(name), { cache: 'no-store' }); if (!r.ok) throw Error('HTTP ' + r.status); const t = await r.text(); texts.set(name, t); return t; };
async function loadScene(i, over) {
  const my = ++ticket; i = (i + scenes.length) % scenes.length; const name = scenes[i]; want = i;
  try {
    const src = texts.get(name) ?? await fetchScene(name); if (my != ticket) return; const meta = parse(src); gfx.load(src, meta.params, meta.channels); $('credit').textContent = meta.credit ? 'By ' + meta.credit : ''; $('credit').hidden = !meta.credit; $('delShader').hidden = $('saveShader').hidden = !own1[name];
    params = Object.fromEntries(meta.params.map(p => [p.id, p.def])); const saved = over || store.get('scene.' + name, {}); for (const k in params) if (k in saved) params[k] = saved[k];
    $('params').replaceChildren(); dropWhere(k => k.includes('/')); for (const p of meta.params) slider($('params'), name + '/' + p.id, p.label, p.min, p.max, params[p.id], 0, p.def, (x, src) => { params[p.id] = x; if (!live(src)) store.set('scene.' + name, Object.fromEntries(meta.params.map(m => [m.id, controls.get(name + '/' + m.id)?.get() ?? params[m.id]]))); });
    drawPads();
    if (/uImage|image\(/.test(src) && !gfx.has) toast('This scene is made for your own image or video. Choose one in the panel.');
  } catch (e) { if (my == ticket) toast(`${name} did not load:\n${e.message}`, 15000); }
  if (my == ticket) { idx = i; $('scene').value = i; store.set('last', name); changed = performance.now(); }
}
const step = d => loadScene(want + d); // from the scene last asked for, so quick taps all count

// Shaders you paste in: Shadertoy code (mainImage) or this app's own format. Kept in this browser; export to share.
const fillScenes = () => { $('scene').replaceChildren(...scenes.map((n, i) => new Option(n.replace(/\.frag$/, '').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase()) + (own1[n] ? ' (yours)' : ''), i))); $('scene').value = want; const l = $('layer'), keep = layer.name; l.replaceChildren(new Option('Off', ''), ...[...$('scene').options].map(o => new Option(o.text, scenes[o.value]))); l.value = keep; };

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
    own1[name] = code; store.set('shaders', own1); texts.set(name, code); if (!scenes.includes(name)) scenes.push(name); fillScenes(); $('shader').close(); loadScene(scenes.indexOf(name)); $('shCode').value = $('shName').value = $('shCredit').value = '';
  } catch (e) { $('shErr').textContent = e.message; }
};
$('saveShader').onclick = () => { const n = scenes[idx], a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([own1[n]], { type: 'text/plain' })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
$('delShader').onclick = () => { const n = scenes[idx]; if (!confirm(`Delete ${n}?`)) return; delete own1[n]; store.set('shaders', own1); texts.delete(n); scenes.splice(idx, 1); fillScenes(); loadScene(idx); };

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
const showTl = on => { $('timeline').hidden = !on; if (on && pinned) hide(false); }; $('tlOpen').onclick = () => showTl($('timeline').hidden); $('tlClose').onclick = () => showTl(false);
$('arm').onclick = () => { tl.armed = !tl.armed; $('arm').classList.toggle('on', tl.armed); if (tl.armed) toast('Move sliders or MIDI knobs and the moves are written to the timeline.', 4000); };
$('addCue').onclick = () => tl.cue(scenes[idx]); $('tlOn').onclick = () => { tl.on = !tl.on; $('tlOn').classList.toggle('on', tl.on); $('tlOn').textContent = tl.on ? 'Lanes on' : 'Lanes off'; };
$('tlClear').onclick = () => { if (confirm('Remove every lane and cue?')) { tl.load({ loop: tl.loop }); saveTl(); } };
const fillLanes = () => $('addLane').replaceChildren(new Option('Add lane…', ''), ...[...controls.values()].map(c => new Option(c.id.includes('/') ? 'Scene: ' + c.label : c.label, c.id)));
$('addLane').onpointerdown = $('addLane').onfocus = fillLanes; fillLanes(); $('addLane').onchange = () => { const c = controls.get($('addLane').value); if (c) tl.add(c.id, c.label); $('addLane').value = ''; };
const ACTIONS = { prev: 'Previous scene', next: 'Next scene', random: 'Random scene', hit: 'Beat hit (manual)', black: 'Blackout (hold)', freeze: 'Freeze (hold)', reset: 'Reset look', shuffle: 'Shuffle scene and palette', palette: 'Next palette', undo: 'Undo', still: 'Save a still', arm: 'Record moves', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['preset' + n, 'Preset ' + n])) };
const nth = n => { const all = [...Object.keys(mine).sort().map(k => ['M' + k, mine[k]]), ...Object.keys(shared).sort().map(k => ['S' + k, shared[k]])][n - 1]; if (!all) return toast(`There is no preset ${n} yet. Save a look to fill it.`, 3000); $('presets').value = all[0]; applyPreset(all[1]); };
const press = { prev: () => step(-1), next: () => step(1), random: () => step(1 + Math.floor(Math.random() * (scenes.length - 1))), hit: () => { audio.beat = 1; audio.beats++; gfx.hitv = 1; }, reset: () => $('resetLook').click(), arm: () => $('arm').click(), shuffle: () => shuffle(), palette: () => nextPalette(), undo: () => undo(), still: () => still = true }; for (let n = 1; n < 9; n++) press['preset' + n] = () => nth(n);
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
const snapshot = () => ({ app: 'chladni', scene: scenes[idx], params: baseParams(), look: base(), style: $('style').value, timeline: tl.dump(), palette: { ...palette }, fx: fxState(), layer: { ...layer, params: gfx.layer ? { ...gfx.layer.params } : undefined }, mods: Object.fromEntries([...mods].filter(([k]) => !k.includes('/') || k.startsWith(scenes[idx] + '/')).map(([k, m]) => [k, { ...m }])) });
const listPresets = sel => { const g = (label, o) => { const e = document.createElement('optgroup'); e.label = label; for (const n of Object.keys(o).sort()) e.append(new Option(n, label[0] + n)); return e; }; $('presets').replaceChildren(new Option('Load a preset…', ''), g('Mine', mine), g('Server', shared)); $('presets').value = sel || ''; };
async function applyPreset(p) { if (p?.app != 'chladni' || !p.look) return toast('That is not a preset from this app.'); for (const [k, , , , def] of GLOBALS) if (['glow', 'trails', 'lop'].includes(k) && !(k in p.look)) controls.get(k).set(def, 'load'); setChain(p.fx); for (const k in p.look) controls.get(k)?.set(p.look[k], 'load'); setMods(p.mods); store.set('mods', Object.fromEntries(mods)); setPalette(p.palette?.name || '', p.palette?.colors); setLayer(p.layer); $('style').value = p.style || 'chrome'; $('style').onchange(); tl.load(p.timeline); $('loop').value = tl.loop; tl.applied = p.scene; const i = scenes.indexOf(p.scene); if (i >= 0) await loadScene(i, p.params); else toast(`This preset needs ${p.scene}, which is not in the scenes folder.`); saveTl(); }
const current = () => { const s = $('presets').value; return s && (s[0] == 'M' ? mine : shared)[s.slice(1)]; }; $('presets').onchange = () => { const p = current(), s = $('presets').value; if (p) { checkpoint(); applyPreset(p); $('presets').value = s; } };
$('savePreset').onclick = () => { const n = $('presetName').value.trim(); if (!n) { $('presetName').focus(); return toast('Give the preset a name first.', 3000); } mine[n] = snapshot(); store.set('presets', mine); listPresets('M' + n); $('presetName').value = ''; toast(`Saved ${n}.`, 2000); };
$('delPreset').onclick = () => { const s = $('presets').value; if (s[0] != 'M') return toast('Choose one of your own presets first.', 3000); if (confirm(`Delete ${s.slice(1)}?`)) { delete mine[s.slice(1)]; store.set('presets', mine); listPresets(); } };
$('exportPreset').onclick = () => { const n = ($('presets').value.slice(1) || 'look').replace(/[^\w -]/g, ''), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 1)], { type: 'application/json' })); a.download = n + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
$('importPreset').onclick = () => $('presetFile').click(); $('presetFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const p = JSON.parse(await f.text()); await applyPreset(p); if (p.app == 'chladni') { const n = f.name.replace(/\.json$/, ''); mine[n] = p; store.set('presets', mine); listPresets('M' + n); } } catch { toast('That file is not a readable preset.'); } };
$('resetLook').onclick = () => { checkpoint(); for (const [id, , , , def] of [...GLOBALS, ...MODEL]) controls.get(id).set(def, 'load'); setMods({}); store.set('mods', {}); setPalette(''); setLayer(null); setChain(null); };

// Undo: a snapshot is taken just before each change made by hand
const past = []; let undoing = false;
function checkpoint() { if (idx < 0 || undoing) return; const s = JSON.stringify(snapshot()); if (past.at(-1) != s) past.push(s); if (past.length > 40) past.shift(); $('undo').disabled = false; }
async function undo() { if (undoing) return; undoing = true; try { const now = JSON.stringify(snapshot()); let s; do s = past.pop(); while (s && s == now); if (s) await applyPreset(JSON.parse(s)); else toast('Nothing to undo.', 2000); } finally { undoing = false; $('undo').disabled = !past.length; } }
for (const e of ['pointerdown', 'keydown']) $('panel').addEventListener(e, x => { if (x.target.matches('input[type=range]') && !x.repeat && (e == 'pointerdown' || /^(Arrow|Page|Home|End)/.test(x.key))) checkpoint(); }, true);
modWatch.add(when => when == 'before' ? checkpoint() : store.set('mods', Object.fromEntries(mods))); $('undo').onclick = undo; $('undo').disabled = true;
const names = Object.keys(PALETTES), nextPalette = () => { checkpoint(); setPalette(names[(names.indexOf(palette.name) + 1) % names.length]); hud(palette.name); };
const shuffle = () => { checkpoint(); const other = names.filter(n => n != palette.name); setPalette(other[Math.floor(Math.random() * other.length)]); step(1 + Math.floor(Math.random() * (scenes.length - 1))); }; $('shuffle').onclick = shuffle;
setChain(q.has('fx') ? q.get('fx').split(',').map(id => ({ id })) : store.get('fx', null)); setMods(store.get('mods', {})); { const p = q.has('palette') ? { name: names.find(n => n.toLowerCase() == q.get('palette').toLowerCase()) } : store.get('palette', {}); setPalette(p?.name || '', p?.colors); }
listPresets(); list('presets/').then(async fs => { for (const n of fs.filter(n => n.endsWith('.json'))) try { shared[n.slice(0, -5)] = await (await fetch('presets/' + encodeURIComponent(n))).json(); } catch {} listPresets($('presets').value); if (q.has('preset')) { const p = mine[q.get('preset')] || shared[q.get('preset')]; if (p) { await sceneReady; applyPreset(p); } } }).catch(() => {});

// Output
const FRAMES = { full: 0, '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 }; let still = false, box = ''; for (const k in FRAMES) $('frame').add(new Option(k == 'full' ? 'Fill the window' : k, k));
const setFrame = k => { $('frame').value = k in FRAMES ? k : 'full'; store.set('frame', $('frame').value); }; setFrame(q.get('frame') || store.get('frame', 'full')); $('frame').onchange = () => setFrame($('frame').value); $('still').onclick = () => still = true;
function fit() { const a = FRAMES[$('frame').value], W = innerWidth, H = innerHeight, w = a ? Math.min(W, H * a) : W, h = a ? w / a : H, css = `left:${(W - w) / 2}px;top:${(H - h) / 2}px;width:${w}px;height:${h}px`; if (css != box) $('c').style.cssText = box = css; return [w, h]; }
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
  if (k == 'arrowright') step(1); else if (k == 'arrowleft') step(-1); else if (k == 'f') full(); else if (k == 'h') hide(!pinned); else if (k == 't') showTl($('timeline').hidden); else if (k == 'r') { texts.delete(scenes[idx]); loadScene(idx); } else if (k == '?') $('help').showModal(); else if (k == 'b') press.hit(); else if (k == 'x') shuffle(); else if (k == 'p') nextPalette(); else if (k == 's') still = true; else if (k == 'u') undo(); else if (k == ' ' && !e.target.matches('button')) { e.preventDefault(); toggle(); } });
$('prev').onclick = () => midi.learning ? midi.pick('a:prev', 'previous scene') : step(-1); $('next').onclick = () => midi.learning ? midi.pick('a:next', 'next scene') : step(1); $('scene').onchange = e => loadScene(+e.target.value);

window.chladni = { audio, gfx, v, fxs, setChain, tl, midi, controls }; // handy from the console
let last = performance.now(); const bars = [...$('meter').children];
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(.001, (now - last) / 1000)); last = now;
  audio.gain = v.gain; audio.release = v.release; audio.update(dt); tl.tick(!$('timeline').hidden && !document.body.classList.contains('idle')); modulate(audio);
  const s = Math.min(devicePixelRatio, 2) * v.scale; const [fw, fh] = fit(); gfx.resize(fw * s, fh * s); const gt = gfx.frozen ? 1e-5 : dt; if (model && gfx.media == model.canvas && !gfx.frozen) model.draw(audio, dt, v, gfx.w, gfx.h); gfx.draw(audio, gt, v, params); if (still) { still = false; saveStill(); }
  gfx.hitv *= Math.exp(-dt * 5); gfx.black += ((gfx.blackout ? 1 : 0) - gfx.black) * Math.min(1, dt * 14);
  [audio.bass, audio.mid, audio.high, audio.beat].forEach((x, i) => bars[i].style.transform = `scaleX(${Math.min(1, x)})`);
  if (source && !pinned && now - seen > 4000 && !tl.armed && !document.activeElement?.matches('input:not([type=range]),select')) document.body.classList.add('idle');
  if (v.cycle > 0 && !(tl.on && tl.cues.length) && scenes.length > 1 && now - changed > v.cycle * 1000) { changed = now; step(1); }
}
try {
  scenes = (await list('scenes/')).filter(n => n.endsWith('.frag')).sort(); if (!scenes.length) throw Error('no .frag files in the scenes folder');
  scenes.push(...Object.keys(own1).filter(n => !scenes.includes(n)).sort()); fillScenes(); if (!q.has('preset')) setLayer(q.has('layer') ? { name: scenes.includes(q.get('layer') + '.frag') ? q.get('layer') + '.frag' : '', blend: 0 } : store.get('layer', null));
  await loadScene(Math.max(0, scenes.indexOf(q.has('scene') ? q.get('scene') + '.frag' : store.get('last', 'orb.frag'))));
  ok(); (async () => { for (const n of scenes) try { const s = texts.get(n) ?? await fetchScene(n); await gfx.warm(s, parse(s).params); } catch {} })();
} catch (e) { toast('Scenes could not be listed: ' + e.message, 1e9); }
list('media/').then(fs => { fs = fs.filter(n => VID.test(n) || IMG.test(n) || AUD.test(n) || MOD.test(n)); if (!fs.length) return; $('library').replaceChildren(new Option('From the media folder', ''), ...fs.map(n => new Option(n, n))); $('library').hidden = false; if (q.has('media') && fs.includes(q.get('media'))) openLib(q.get('media')); }).catch(() => {});
if (['mic', 'demo'].includes(q.get('source'))) use(q.get('source'));
requestAnimationFrame(frame);
