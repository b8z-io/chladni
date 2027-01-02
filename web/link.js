// This browser's end of the helper: takes orders from phones and OSC, and tells them what is going on.
export class Link {
  constructor(store, io) { Object.assign(this, { store, io, ws: null, on: store.get('link', false), sent: '', wait: 1000, acc: 0, lights: false }); if (this.on) this.open(); }
  get up() { return this.ws?.readyState == 1; }
  toggle() { this.on = !this.on; this.store.set('link', this.on); if (this.on) this.open(); else { clearTimeout(this.retry); this.ws?.close(); this.io.status('off'); } }
  open() {
    clearTimeout(this.retry); this.io.status('joining'); const key = this.store.get('linkKey', ''); let ws; try { ws = this.ws = new WebSocket(`${location.protocol == 'https:' ? 'wss' : 'ws'}://${location.host}/link?role=show${key ? '&key=' + encodeURIComponent(key) : ''}`); } catch { return; }
    ws.onopen = () => { this.wait = 1000; this.sent = ''; this.io.status('on'); }; ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t == 'hello') { this.lights = m.lights; this.io.status('on'); } else try { this.io.order(m); } catch (x) { console.warn(x); } };
    ws.onclose = () => { if (this.ws != ws || !this.on) return; this.io.status('lost'); this.retry = setTimeout(() => this.open(), this.wait); this.wait = Math.min(15000, this.wait * 1.7); };
  }
  send(o) { if (this.up && this.ws.bufferedAmount < 2e5) this.ws.send(JSON.stringify(o)); }
  // Called every frame. The full picture goes only when something changed; levels and beats go 15 times a second.
  tick(dt, audio, clock, scene) {
    if (!this.up) return; if (clock.beat) { this.beat = true; if (clock.bar) this.bar = true; } if (scene != this.scene) { this.scene = scene; this.send({ t: 'now', scene }); } this.acc += dt; if (this.acc < .066) return; this.acc = 0;
    this.send({ t: 'live', l: [audio.bass, audio.mid, audio.high].map(x => +x.toFixed(3)), beat: !!this.beat, bar: !!this.bar, n: Math.floor(clock.pos), bpm: +clock.bpm.toFixed(1) }); this.beat = this.bar = false;
    const s = JSON.stringify({ t: 'state', ...this.io.state() }); if (s != this.sent) { this.sent = s; if (this.ws.bufferedAmount < 2e5) this.ws.send(s); }
  }
  // The picture shrunk to one pixel per lamp, left to right then down, three channels each.
  lamps(canvas, cols, rows, universe, bright, now) {
    if (!this.up || !this.lights || now - (this.lampAt || 0) < 33) return; this.lampAt = now; const c = this.small ??= document.createElement('canvas'); if (c.width != cols || c.height != rows) { c.width = cols; c.height = rows; this.g = c.getContext('2d', { willReadFrequently: true }); this.g.imageSmoothingQuality = 'high'; }
    this.g.drawImage(canvas, 0, 0, cols, rows); const d = this.g.getImageData(0, 0, cols, rows).data, out = []; for (let i = 0; i < d.length; i += 4) out.push(d[i] * bright, d[i + 1] * bright, d[i + 2] * bright); for (let u = 0; u * 510 < out.length; u++) this.send({ t: 'dmx', u: universe + u, d: btoa(String.fromCharCode(...out.slice(u * 510, u * 510 + 510).map(x => Math.round(x)))) });
  }
}
