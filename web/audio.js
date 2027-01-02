// Audio in, numbers out: 512 log-spaced bands (30 Hz-16 kHz), waveform, levels and beats.
export const N = 512;
export class Audio {
  constructor(el) {
    this.el = el; this.spec = new Float32Array(N); this.wave = new Float32Array(N);
    this.bass = this.mid = this.high = this.level = this.beat = 0; this.beats = 0; this.energy = 0;
    this.gain = 1; this.release = .5; this.peak = .5; this.avg = 0; this.last = 0; this.armed = true;
  }
  async init() {
    if (!this.ctx) {
      const c = this.ctx = new AudioContext();
      this.an = c.createAnalyser(); this.an.fftSize = 4096; this.an.smoothingTimeConstant = 0;
      this.st = c.createAnalyser(); this.st.fftSize = 2048; this.st.smoothingTimeConstant = .8; this.toy = new Uint8Array(1024); // the 512x2 sound texture Shadertoy shaders expect
      this.bus = c.createGain(); this.rec = c.createMediaStreamDestination();
      this.fd = new Float32Array(this.an.frequencyBinCount); this.td = new Float32Array(this.an.fftSize);
    }
    this.ctx.resume(); // not awaited: it stays pending until the browser allows sound
  }
  attach(node, audible) {
    this.stop(); this.node = node; node.connect(this.an); node.connect(this.st); node.connect(this.bus); node.connect(this.rec);
    if (audible) node.connect(this.ctx.destination);
  }
  stop() {
    this.node?.disconnect(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    clearInterval(this.timer); this.el.pause(); this.peak = .5;
  }
  async file(url) {
    await this.init(); this.elNode ??= this.ctx.createMediaElementSource(this.el);
    this.attach(this.elNode, true); this.el.src = url; await this.el.play();
  }
  async mic(deviceId) {
    await this.init();
    const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.attach(this.ctx.createMediaStreamSource(s), false); this.stream = s;
  }
  async tab() {
    await this.init();
    const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (!s.getAudioTracks().length) { s.getTracks().forEach(t => t.stop()); throw Error('No audio was shared. Pick a tab and tick "Also share tab audio".'); }
    this.attach(this.ctx.createMediaStreamSource(s), false); this.stream = s;
  }
  async demo() {
    await this.init(); const c = this.ctx, out = c.createGain(); out.gain.value = .5; this.attach(out, true);
    const noise = c.createBuffer(1, c.sampleRate * .1, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const env = (t, v, len) => { const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); g.connect(out); return g; };
    const osc = (type, f, t, len, v, f2) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + .09); o.connect(env(t, v, len)); o.start(t); o.stop(t + len); };
    const roots = [55, 55, 43.65, 49], scale = [4, 6, 8, 9, 12, 9, 8, 6]; let step = 0, at = c.currentTime + .05;
    const tick = () => { if (at < c.currentTime) at = c.currentTime + .05;
      while (at < c.currentTime + .25) {
        const r = roots[(step >> 4) % 4];
        if (step % 4 == 0) osc('sine', 150, at, .3, .9, 45);
        if (step % 4 == 2) { const b = c.createBufferSource(), h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 7000; b.buffer = noise; b.connect(h); h.connect(env(at, .25, .06)); b.start(at); }
        if (step % 2) osc('triangle', r, at, .16, .4);
        osc('sawtooth', r * scale[(step * 3) % 8], at, .22, .07); step++; at += 60 / 122 / 4;
      } };
    tick(); this.timer = setInterval(tick, 60);
  }
  toyTexture() { this.toy ??= new Uint8Array(1024).fill(128, 512); if (this.st) { this.st.getByteFrequencyData(this.toy.subarray(0, 512)); this.st.getByteTimeDomainData(this.toy.subarray(512)); } return this.toy; }
  update(dt) {
    this.beat *= Math.exp(-dt * 6); if (!this.an) return;
    this.an.getFloatFrequencyData(this.fd); this.an.getFloatTimeDomainData(this.td);
    const hz = this.ctx.sampleRate / this.an.fftSize, fall = 1 - Math.exp(-dt * (22 - 19 * this.release)); let max = 0;
    for (let i = 0; i < N; i++) {
      const f = 30 * Math.pow(16000 / 30, i / (N - 1)), f2 = f * 1.0124, a = f / hz, j = Math.floor(a);
      let db = this.fd[j] + (this.fd[j + 1] - this.fd[j]) * (a - j);
      for (let k = j + 1; k < f2 / hz; k++) db = Math.max(db, this.fd[k]);
      if (!isFinite(db)) db = -120;
      const v = Math.min(1.5, Math.max(0, (db + 4 * Math.log2(f / 1000) + 82) / 62)) * this.gain;
      max = Math.max(max, v); this.raw ??= new Float32Array(N); this.raw[i] = v;
    }
    this.peak += (Math.max(max, .25) - this.peak) * (max > this.peak ? .2 : 1 - Math.exp(-dt * .25)); // auto level
    for (let i = 0; i < N; i++) { const v = Math.min(1, this.raw[i] / this.peak), t = Math.pow(v, 1.6); this.spec[i] += (t - this.spec[i]) * (t > this.spec[i] ? .7 : fall); }
    // Start the scope at a rising zero crossing so it holds still.
    let z = 0; for (let i = 1; i < 2048; i++) if (this.td[i - 1] < 0 && this.td[i] >= 0) { z = i; break; }
    let wm = .05; for (let i = 0; i < 2048; i++) wm = Math.max(wm, Math.abs(this.td[z + i] || 0));
    for (let i = 0; i < N; i++) this.wave[i] = (this.td[z + i * 3] || 0) / wm * Math.min(1, max * 2);
    const band = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += this.spec[i]; return s / (b - a); };
    this.bass = band(20, 130); this.mid = band(170, 360); this.high = band(380, 500); this.level = band(0, N);
    // A beat is a jump in low-end amplitude that is big next to the recent biggest jumps.
    let e = 0; for (let k = Math.ceil(35 / hz); k * hz < 140; k++) e += Math.pow(10, Math.max(-120, this.fd[k]) / 20);
    const rise = e - this.avg, t = performance.now(); this.avg += rise * (1 - Math.exp(-dt / .12));
    this.top = Math.max(rise, (this.top || 0) * Math.exp(-dt / 4), .004);
    if (rise > this.top * .6) { if (this.armed && t - this.last > 230) { this.beat = 1; this.beats++; this.last = t; } this.armed = false; }
    else if (rise < this.top * .3) this.armed = true;
    this.energy += dt * (.25 + this.level * 1.6 + this.bass);
  }
}
