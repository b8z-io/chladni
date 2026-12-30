import { Audio } from './audio.js';
import { Gfx, parse, isToy, CHANNELS } from './gfx.js';
import { controls, slider, dropWhere } from './controls.js';
import { Midi } from './midi.js';
import { Timeline } from './timeline.js';
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('chladni.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('chladni.' + k, JSON.stringify(v)); } catch {} } };
let tt; const toast = (m, ms = 6000) => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, ms); };
const audio = new Audio($('player')); let gfx; try { gfx = new Gfx($('c')); } catch (e) { toast(e.message, 1e9); throw e; }

const GLOBALS = [['gain', 'Sensitivity', .2, 3, 1], ['release', 'Smoothness', 0, 1, .5], ['speed', 'Speed', 0, 3, 1], ['hue', 'Colour', 0, 1, .02], ['spread', 'Colour range', 0, 2, .6], ['bright', 'Brightness', .2, 2.5, 1], ['sym', 'Symmetry', 1, 16, 1, 1], ['punch', 'Beat zoom', 0, 1, .3], ['flash', 'Beat flash', 0, 1, .2], ['cycle', 'Change scene every (s, 0 = off)', 0, 180, 0, 5], ['scale', 'Resolution', .25, 1, 1, .05]];
const MODEL = [['spin', 'Spin', -3, 3, .6], ['react', 'Reaction', 0, 2, .8]];
const v = Object.fromEntries([...GLOBALS, ...MODEL].map(g => [g[0], g[4]])); Object.assign(v, store.get('look', {}));
for (const g of GLOBALS) if (q.has(g[0]) && isFinite(+q.get(g[0]))) v[g[0]] = +q.get(g[0]);
for (const [id, label, min, max, def, step] of GLOBALS) slider($('globals'), id, label, min, max, v[id], step, def, (x, src) => { v[id] = x; if (src != 'auto') store.set('look', v); });
for (const [id, label, min, max, def, step] of MODEL) slider($('modelParams'), id, label, min, max, v[id], step, def, (x, src) => { v[id] = x; if (src != 'auto') store.set('look', v); });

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
    $('params').replaceChildren(); dropWhere(k => k.includes('/')); for (const p of meta.params) slider($('params'), name + '/' + p.id, p.label, p.min, p.max, params[p.id], 0, p.def, (x, src) => { params[p.id] = x; if (src != 'auto') store.set('scene.' + name, params); });
    drawPads();
    if (/uImage|image\(/.test(src) && !gfx.has) toast('This scene is made for your own image or video. Choose one in the panel.');
  } catch (e) { if (my == ticket) toast(`${name} did not load:\n${e.message}`, 15000); }
  if (my == ticket) { idx = i; $('scene').value = i; store.set('last', name); changed = performance.now(); }
}
const step = d => loadScene(want + d); // from the scene last asked for, so quick taps all count

// Shaders you paste in: Shadertoy code (mainImage) or this app's own format. Kept in this browser; export to share.
const fillScenes = () => { $('scene').replaceChildren(...scenes.map((n, i) => new Option(n.replace(/\.frag$/, '').replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase()) + (own1[n] ? ' (yours)' : ''), i))); $('scene').value = want; };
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
function setMedia(url, isVideo) {
  gfx.media?.pause?.(); const el = document.createElement(isVideo ? 'video' : 'img'); el.onerror = () => toast('That file could not be opened by the browser.');
  const ready = () => { gfx.setImage(el); if (!scenes[idx]?.startsWith('image')) { const i = scenes.findIndex(s => s.startsWith('image')); if (i >= 0) loadScene(i); } };
  if (isVideo) { Object.assign(el, { muted: true, loop: true, playsInline: true, onloadeddata: ready }); el.src = url; el.play().catch(() => {}); } else { el.onload = ready; el.src = url; }
}
const MOD = /\.(glb|gltf|fbx|obj|stl|ply)$/i, VID = /\.(mp4|webm|mov|m4v)$/i, IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i, AUD = /\.(mp3|flac|wav|ogg|opus|m4a|aac)$/i;
const setFile = f => { if (MOD.test(f.name)) return loadModel([f]); if (f.type.startsWith('audio/')) return use('file', own(f)); if (blob) URL.revokeObjectURL(blob); setMedia(blob = own(f), f.type.startsWith('video/')); };
$('audioFile').onchange = e => { const f = e.target.files[0]; if (f) use('file', own(f)); e.target.value = ''; };
$('mediaFile').onchange = e => { const f = e.target.files[0]; if (f) setFile(f); e.target.value = ''; };
$('pickMedia').onclick = () => $('mediaFile').click(); $('clearMedia').onclick = () => { gfx.media?.pause?.(); gfx.setImage(null); $('library').value = ''; };
const openLib = n => { const u = 'media/' + encodeURIComponent(n); MOD.test(n) ? loadModel([{ name: n, url: u }]) : AUD.test(n) ? use('file', u) : setMedia(u, VID.test(n)); }; $('library').onchange = e => e.target.value && openLib(e.target.value);
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const fs = [...e.dataTransfer.files]; if (fs.some(f => MOD.test(f.name))) loadModel(fs); else if (fs[0]) setFile(fs[0]); });

// 3D model: drawn by three.js (loaded on first use) and fed to the scene as its image
let model; const showImageScene = () => { if (!scenes[idx]?.startsWith('image')) loadScene(Math.max(0, scenes.indexOf('image-clean.frag'))); };
async function loadModel(files) {
  try { toast('Loading the model…', 60000); if (!model) { const M = await import('./model.js'); model = new M.Model(512); model.style = $('style').value; }
    if (files) await model.load(files.map(f => f.url ? f : { name: f.name, url: own(f) })); else model.builtin();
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
const ACTIONS = { prev: 'Previous scene', next: 'Next scene', random: 'Random scene', hit: 'Beat hit (manual)', black: 'Blackout (hold)', freeze: 'Freeze (hold)', reset: 'Reset look', arm: 'Record moves', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['preset' + n, 'Preset ' + n])) };
const nth = n => { const all = [...Object.keys(mine).sort().map(k => ['M' + k, mine[k]]), ...Object.keys(shared).sort().map(k => ['S' + k, shared[k]])][n - 1]; if (!all) return toast(`There is no preset ${n} yet. Save a look to fill it.`, 3000); $('presets').value = all[0]; applyPreset(all[1]); };
const press = { prev: () => step(-1), next: () => step(1), random: () => step(1 + Math.floor(Math.random() * (scenes.length - 1))), hit: () => { audio.beat = 1; audio.beats++; gfx.hitv = 1; }, reset: () => $('resetLook').click(), arm: () => $('arm').click() }; for (let n = 1; n < 9; n++) press['preset' + n] = () => nth(n);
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
const snapshot = () => ({ app: 'chladni', scene: scenes[idx], params: { ...params }, look: { ...v }, style: $('style').value, timeline: tl.dump() });
const listPresets = sel => { const g = (label, o) => { const e = document.createElement('optgroup'); e.label = label; for (const n of Object.keys(o).sort()) e.append(new Option(n, label[0] + n)); return e; }; $('presets').replaceChildren(new Option('Load a preset…', ''), g('Mine', mine), g('Server', shared)); $('presets').value = sel || ''; };
async function applyPreset(p) { if (p?.app != 'chladni' || !p.look) return toast('That is not a preset from this app.'); for (const k in p.look) controls.get(k)?.set(p.look[k], 'load'); $('style').value = p.style || 'chrome'; $('style').onchange(); tl.load(p.timeline); $('loop').value = tl.loop; tl.applied = p.scene; const i = scenes.indexOf(p.scene); if (i >= 0) await loadScene(i, p.params); else toast(`This preset needs ${p.scene}, which is not in the scenes folder.`); saveTl(); }
const current = () => { const s = $('presets').value; return s && (s[0] == 'M' ? mine : shared)[s.slice(1)]; }; $('presets').onchange = () => { const p = current(); if (p) applyPreset(p); };
$('savePreset').onclick = () => { const n = $('presetName').value.trim(); if (!n) { $('presetName').focus(); return toast('Give the preset a name first.', 3000); } mine[n] = snapshot(); store.set('presets', mine); listPresets('M' + n); $('presetName').value = ''; toast(`Saved ${n}.`, 2000); };
$('delPreset').onclick = () => { const s = $('presets').value; if (s[0] != 'M') return toast('Choose one of your own presets first.', 3000); if (confirm(`Delete ${s.slice(1)}?`)) { delete mine[s.slice(1)]; store.set('presets', mine); listPresets(); } };
$('exportPreset').onclick = () => { const n = ($('presets').value.slice(1) || 'look').replace(/[^\w -]/g, ''), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot(), null, 1)], { type: 'application/json' })); a.download = n + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
$('importPreset').onclick = () => $('presetFile').click(); $('presetFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const p = JSON.parse(await f.text()); await applyPreset(p); if (p.app == 'chladni') { const n = f.name.replace(/\.json$/, ''); mine[n] = p; store.set('presets', mine); listPresets('M' + n); } } catch { toast('That file is not a readable preset.'); } };
$('resetLook').onclick = () => { for (const [id, , , , def] of [...GLOBALS, ...MODEL]) controls.get(id).set(def, 'load'); };
listPresets(); list('presets/').then(async fs => { for (const n of fs.filter(n => n.endsWith('.json'))) try { shared[n.slice(0, -5)] = await (await fetch('presets/' + encodeURIComponent(n))).json(); } catch {} listPresets($('presets').value); if (q.has('preset')) { const p = mine[q.get('preset')] || shared[q.get('preset')]; if (p) { await sceneReady; applyPreset(p); } } }).catch(() => {});

// Output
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
$('helpOpen').onclick = () => $('help').showModal(); $('hide').onclick = () => { hide(true); toast('Press H or tap the picture to bring the panel back.', 3000); }; $('c').onclick = () => { if (pinned) hide(false); };
addEventListener('keydown', e => { if (e.target.matches('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
  if (k == 'arrowright') step(1); else if (k == 'arrowleft') step(-1); else if (k == 'f') full(); else if (k == 'h') hide(!pinned); else if (k == 't') showTl($('timeline').hidden); else if (k == 'r') { texts.delete(scenes[idx]); loadScene(idx); } else if (k == '?') $('help').showModal(); else if (k == 'b') press.hit(); else if (k == ' ' && !e.target.matches('button')) { e.preventDefault(); toggle(); } });
$('prev').onclick = () => midi.learning ? midi.pick('a:prev', 'previous scene') : step(-1); $('next').onclick = () => midi.learning ? midi.pick('a:next', 'next scene') : step(1); $('scene').onchange = e => loadScene(+e.target.value);

window.chladni = { audio, gfx, v, tl, midi, controls }; // handy from the console
let last = performance.now(); const bars = [...$('meter').children];
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(.001, (now - last) / 1000)); last = now;
  audio.gain = v.gain; audio.release = v.release; audio.update(dt); tl.tick(!$('timeline').hidden && !document.body.classList.contains('idle'));
  const s = Math.min(devicePixelRatio, 2) * v.scale; gfx.resize(innerWidth * s, innerHeight * s); const gt = gfx.frozen ? 1e-5 : dt; if (model && gfx.media == model.canvas && !gfx.frozen) model.draw(audio, dt, v, gfx.w, gfx.h); gfx.draw(audio, gt, v, params);
  gfx.hitv *= Math.exp(-dt * 5); gfx.black += ((gfx.blackout ? 1 : 0) - gfx.black) * Math.min(1, dt * 14);
  [audio.bass, audio.mid, audio.high, audio.beat].forEach((x, i) => bars[i].style.transform = `scaleX(${Math.min(1, x)})`);
  if (source && !pinned && now - seen > 4000 && !tl.armed && !document.activeElement?.matches('input:not([type=range]),select')) document.body.classList.add('idle');
  if (v.cycle > 0 && !(tl.on && tl.cues.length) && scenes.length > 1 && now - changed > v.cycle * 1000) { changed = now; step(1); }
}
try {
  scenes = (await list('scenes/')).filter(n => n.endsWith('.frag')).sort(); if (!scenes.length) throw Error('no .frag files in the scenes folder');
  scenes.push(...Object.keys(own1).filter(n => !scenes.includes(n)).sort()); fillScenes();
  await loadScene(Math.max(0, scenes.indexOf(q.has('scene') ? q.get('scene') + '.frag' : store.get('last', 'orb.frag'))));
  ok(); (async () => { for (const n of scenes) try { const s = texts.get(n) ?? await fetchScene(n); await gfx.warm(s, parse(s).params); } catch {} })();
} catch (e) { toast('Scenes could not be listed: ' + e.message, 1e9); }
list('media/').then(fs => { fs = fs.filter(n => VID.test(n) || IMG.test(n) || AUD.test(n) || MOD.test(n)); if (!fs.length) return; $('library').replaceChildren(new Option('From the media folder', ''), ...fs.map(n => new Option(n, n))); $('library').hidden = false; if (q.has('media') && fs.includes(q.get('media'))) openLib(q.get('media')); }).catch(() => {});
if (['mic', 'demo'].includes(q.get('source'))) use(q.get('source'));
requestAnimationFrame(frame);
