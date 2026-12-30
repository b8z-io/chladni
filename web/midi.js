// MIDI control. LPD8: recognised by name, eight knobs and eight pads, with a guided setup for custom programs.
// Anything else: MIDI learn. Targets are c:<control>, p:<n> (nth slider of whichever scene is showing) or a:<action>.
import { controls, watchers } from './controls.js';
const FN = { k: ['p:0', 'p:1', 'c:hue', 'c:speed', 'c:sym', 'c:punch', 'c:flash', 'c:bright'], p: ['a:prev', 'a:next', 'a:hit', 'a:black', 'a:preset1', 'a:preset2', 'a:preset3', 'a:preset4'] };
const guess = (cc = 1, note = 36) => ({ guess: true, k: FN.k.map((_, i) => `cc${cc + i}`), p: FN.p.map((_, i) => `note${note + i}`) });
export class Midi {
  constructor(store, actions, ui) {
    Object.assign(this, { store, actions, ui, map: store.get('midi', {}), lpd: store.get('lpd8', null), pickup: store.get('pickup', true), learning: false, target: null, wizard: null, raw: {}, held: {}, toggle: store.get('padToggle', false), names: [] });
    watchers.add((c, src) => { if (this.learning && src != 'midi') this.pick('c:' + c.id, c.label); });
  }
  slot(full) { if (!this.lpd) return null; const key = full.split('/')[0]; for (const s of ['k', 'p']) { const i = this.lpd.layout[s].findIndex(k => k == key || k == full); if (i >= 0) return [s, i]; } return null; }
  // Anything learned on an LPD8 knob or pad goes into its own slot, so the menus always show what it really does.
  adopt() { for (const full in this.map) { const s = this.slot(full); if (!s) continue; let t = this.map[full]; delete this.map[full]; if (t.includes('/')) { const i = [...controls.values()].filter(c => c.id.includes('/')).findIndex(c => 'c:' + c.id == t); if (i < 0) continue; t = 'p:' + i; } this.lpd.fn[s[0]][s[1]] = t; } }
  save() { this.adopt(); this.store.set('midi', this.map); this.store.set('lpd8', this.lpd); this.store.set('pickup', this.pickup); this.ui.changed(); }
  pick(t, label) { this.target = t; this.ui.status(`Now turn a knob or hit a pad for ${label}.`); }
  async start() {
    if (!this.access) {
      if (!navigator.requestMIDIAccess) throw Error('This browser has no MIDI support. Chrome, Edge and Firefox do, over HTTPS.');
      this.access = await navigator.requestMIDIAccess(); this.access.onstatechange = () => this.bind();
    }
    this.bind();
  }
  bind() {
    this.names = []; for (const i of this.access.inputs.values()) if (i.state != 'disconnected') { i.onmidimessage = e => this.on(e.data); this.names.push(i.name); }
    if (this.names.some(n => /lpd8/i.test(n)) && !this.lpd) this.useLpd();
    this.ui.status(this.names.length ? `Connected: ${this.names.join(', ')}.` : 'No MIDI device found. Plug it in and it will appear.'); this.ui.changed();
  }
  useLpd() { this.lpd = { layout: guess(), fn: { k: [...FN.k], p: [...FN.p] } }; this.save(); }
  setup() { this.wizard = { k: [], p: [], n: {} }; this.ask(); }
  ask() { const w = this.wizard; this.ui.status(w.k.length < 8 ? `Setup: turn knob K${w.k.length + 1}.` : `Setup: hit pad ${w.p.length + 1}.`); }
  toggleLearn() { this.learning = !this.learning; this.target = this.wizard = null; this.ui.status(this.learning ? 'Touch a slider or a scene button first.' : 'MIDI learn off.'); return this.learning; }
  clear() { this.map = {}; if (this.lpd) this.lpd.fn = { k: [...FN.k], p: [...FN.p] }; this.save(); this.ui.status('Mappings are back to the defaults.'); }
  on([st, num, val = 0]) {
    const type = st & 0xf0, cc = type == 0xb0, down = cc ? val > 0 : type == 0x90 && val > 0; if (!cc && type != 0x90 && type != 0x80) return;
    const key = (cc ? 'cc' : 'note') + num, full = `${key}/${(st & 15) + 1}`;
    if (this.wizard) return this.step(full, cc, down);
    if (this.learning) { if (this.target && down) { for (const k in this.map) if (this.map[k] == this.target) delete this.map[k]; this.map[full] = this.target; this.target = null; this.save(); this.ui.status(`${full} mapped. Touch another control, or press Learn to finish.`); } return; }
    let t = this.map[full];
    if (!t && this.lpd) {
      const L = this.lpd.layout, find = () => { const s = this.slot(full); return s && this.lpd.fn[s[0]][s[1]]; };
      t = find(); if (t == null && L.guess && cc) for (const b of [1, 70]) if (num >= b && num < b + 8) { this.lpd.layout = guess(b); this.save(); t = find(); break; }
      if (t == null && L.guess && down) this.ui.status(`This LPD8 sent ${key}, so it has a custom program. Press Set up LPD8.`);
    }
    if (!t) return; const id = t.slice(2);
    if (t[0] == 'a') return this.press(full, id, t, cc ? val > 63 : down);
    const c = this.control(t); if (c) cc ? this.turn(full, c, val / 127) : down && c.set01(val / 127, 'midi');
  }
  // Pads in toggle mode send "on" for one press and "off" for the next, so every second press looks like a release.
  // A release long after the press gives that away; two messages within 120 ms can only be one ordinary tap.
  press(key, id, t, on) {
    const now = performance.now(), h = this.held[key] ??= { on: false, t: 0 }, hold = id == 'black' || id == 'freeze', gap = now - h.t;
    if (!on && !h.on) return;
    if (!on && !hold) { const was = this.toggle; if (gap < 120) this.toggle = false; else if (gap > 1200) this.toggle = true; if (was != this.toggle) this.store.set('padToggle', this.toggle); }
    h.on = on; h.t = now; const fire = on || hold || (this.toggle && gap >= 120);
    if (fire) { this.actions[id]?.(hold ? on : true); this.ui.hud(this.label(t) + (hold && !on ? ' off' : '')); this.ui.status(`${key} → ${this.label(t)}${this.toggle ? '. Pads are in toggle mode.' : ''}`); }
  }
  control(t) { return t[0] == 'p' ? [...controls.values()].filter(c => c.id.includes('/'))[+t.slice(2)] : controls.get(t.slice(2)); }
  // Pick-up: after a preset or the mouse moves a control, the knob waits until it reaches the current value, so nothing jumps.
  turn(key, c, x) {
    const k = this.raw[key] ??= {}, cur = c.get01(), mine = k.id == c.id && Math.abs(k.set - cur) < .02, crossed = Math.abs(x - cur) < .04 || k.x != null && (k.x - cur) * (x - cur) <= 0; k.x = x;
    if (this.pickup && !mine && !crossed && !this.ui.automated(c.id)) return this.ui.hud(`${c.label}: turn ${x < cur ? 'up' : 'down'} to pick up`);
    c.set01(x, 'midi'); k.id = c.id; k.set = c.get01(); this.ui.hud(`${c.label} ${+c.get().toFixed(2)}`);
  }
  step(full, cc, down) {
    const w = this.wizard, knobs = w.k.length < 8; if (w.k.includes(full) || w.p.includes(full) || !down) return;
    if (knobs) { if (!cc || (w.n[full] = (w.n[full] || 0) + 1) < 3) return; w.k.push(full); } else w.p.push(full); // a few messages per knob, so a brushed neighbour is ignored
    if (w.p.length == 8) { this.lpd = { layout: { k: w.k, p: w.p }, fn: this.lpd?.fn || { k: [...FN.k], p: [...FN.p] } }; this.wizard = null; this.save(); this.ui.status('LPD8 is set up.'); } else this.ask();
  }
  label(t) { return t[0] == 'a' ? this.ui.actionNames[t.slice(2)] : t[0] == 'p' ? `Slider ${+t.slice(2) + 1}: ${this.control(t)?.label || 'none here'}` : controls.get(t.slice(2))?.label; }
}
