// Tempo: finds the beats per minute from the detected beats, or takes it from taps, and keeps a steady bar count between them.
export class Clock {
  constructor() { Object.assign(this, { bpm: 120, pos: 0, auto: true, locked: false, hits: [], taps: [], seen: 0, t: 0, check: 0, beat: false, bar: false, rnd: .5 }); }
  tap() {
    const now = performance.now() / 1000; if (this.taps.length && now - this.taps.at(-1) > 2) this.taps = []; this.taps.push(now); if (this.taps.length > 8) this.taps.shift(); this.auto = false; this.locked = true;
    if (this.taps.length > 2) { const n = this.taps.length - 1; this.bpm = Math.min(220, Math.max(50, 60 * n / (this.taps[n] - this.taps[0]))); }
    this.pos = this.taps.length == 1 ? 0 : Math.round(this.pos); // a tap is a beat, and the first tap is the start of a bar
  }
  update(audio, dt) {
    this.t += dt; const before = this.pos; this.pos += dt * this.bpm / 60;
    if (audio.beats != this.seen) { this.seen = audio.beats; this.hits.push(this.t); } while (this.hits.length && this.t - this.hits[0] > 12) this.hits.shift();
    if (this.auto && this.t > this.check) { this.check = this.t + .5; this.find(); }
    this.beat = Math.floor(this.pos) > Math.floor(before); this.bar = this.beat && Math.floor(this.pos) % 4 == 0; if (this.beat) this.rnd = Math.random();
    const bar = this.pos / 4, f = x => x - Math.floor(x), wave = x => .5 - .5 * Math.cos(6.28318 * x);
    audio.w1 = wave(bar); audio.w4 = wave(bar / 4); audio.w16 = wave(bar / 16); audio.r1 = f(bar); audio.r4 = f(bar / 4); audio.sq = f(this.pos / 2) < .5 ? 1 : 0; audio.rnd = this.rnd;
  }
  // For each tempo, wrap the beats round a circle one beat long. At the right tempo they bunch together, and where they bunch is the phase.
  find() {
    const h = this.hits; if (h.length < 6) { this.locked = false; return; } let best = [0, 0, 0];
    for (let b = 70; b <= 180; b += .25) { let x = 0, y = 0; for (const t of h) { const a = 6.28318 * (t - this.t) * b / 60; x += Math.cos(a); y += Math.sin(a); } const r = Math.hypot(x, y) / h.length, s = r * Math.exp(-(Math.log2(b / 122) ** 2) * .5) * (Math.abs(b - this.bpm) < 2 ? 1.06 : 1); if (s > best[0]) best = [s, b, Math.atan2(y, x), r]; }
    this.locked = best[3] > .8; if (!this.locked) return;
    this.bpm += (best[1] - this.bpm) * (Math.abs(best[1] - this.bpm) > 3 ? 1 : .4); let d = -best[2] / 6.28318 - this.pos; d -= Math.round(d); this.pos += d * (Math.abs(d) > .2 ? 1 : .35);
  }
}
