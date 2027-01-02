// The helper beside the web app. It joins phones, OSC and Art-Net lights to whichever browser is showing the visuals.
// No packages: WebSocket, OSC and Art-Net are each small enough to speak directly.
//   OSC_PORT 9000       OSC in, over UDP
//   OSC_OUT host:port   beats, bars, scene and levels out (off unless set)
//   ARTNET host         lights, as Art-Net DMX (off unless set)
//   LINK_KEY words      if set, remotes must open remote.html#key=words, and the display must be given the same key
'use strict';
const http = require('http'), crypto = require('crypto'), dgram = require('dgram');
const PORT = +process.env.PORT || 8081, OSC_PORT = process.env.OSC_PORT === '0' ? 0 : +process.env.OSC_PORT || 9000, KEY = process.env.LINK_KEY || '';
const target = (s, port) => { if (!s) return null; const [h, p] = s.split(':'); return { host: h, port: +p || port }; }, oscOut = target(process.env.OSC_OUT, 9001), artnet = target(process.env.ARTNET, 6454);
const shows = new Set(), remotes = new Set(); let state = null;
const udp = dgram.createSocket('udp4'); udp.on('error', e => console.error('UDP:', e.message)); udp.bind(0, () => udp.setBroadcast(true));

// WebSocket
const frame = (data, op = 1) => { const b = Buffer.from(data), n = b.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | op, 127]), (() => { const x = Buffer.alloc(8); x.writeBigUInt64BE(BigInt(n)); return x; })()]); return Buffer.concat([h, b]); };
const send = (c, o) => { if (c.sock.writable && c.sock.writableLength < 1 << 20) c.sock.write(frame(typeof o == 'string' ? o : JSON.stringify(o))); }; // a phone that has dropped off the Wi-Fi must not fill up memory
function read(c, chunk) {
  c.buf = Buffer.concat([c.buf, chunk]);
  while (c.buf.length >= 2) {
    const b = c.buf, op = b[0] & 15, masked = b[1] & 128; let n = b[1] & 127, at = 2; if (n == 126) { if (b.length < 4) return; n = b.readUInt16BE(2); at = 4; } else if (n == 127) { if (b.length < 10) return; const big = b.readBigUInt64BE(2); if (big > 1n << 20n) return c.sock.destroy(); n = Number(big); at = 10; }
    if (!masked || n > 1 << 20) return c.sock.destroy(); if (b.length < at + 4 + n) return; const k = b.subarray(at, at + 4), d = Buffer.from(b.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) d[i] ^= k[i & 3]; c.buf = b.subarray(at + 4 + n);
    if (op == 8) return c.sock.end(frame(d.subarray(0, 2), 8)); if (op == 9) { c.sock.write(frame(d, 10)); continue; } if (op == 10) { c.alive = true; continue; }
    if (op == 0 || op == 1 || op == 2) { c.parts.push(d); c.size = (c.size || 0) + d.length; if (c.size > 1 << 20) return c.sock.destroy(); if (b[0] & 128) { const s = Buffer.concat(c.parts).toString(); c.parts = []; c.size = 0; let m; try { m = JSON.parse(s); } catch { continue; } if (m && typeof m == 'object') message(c, m); } }
  }
}
const WORDS = new Set(['set', 'act', 'scene', 'preset', 'text', 'bpm', 'clip', 'deck', 'stop', 'pick']);
function message(c, m) {
  if (c.role == 'show') {
    if (m.t == 'state') { state = JSON.stringify(m); for (const r of remotes) send(r, state); }
    else if (m.t == 'live') { const s = JSON.stringify(m); for (const r of remotes) send(r, s); if (oscOut) { if (m.beat) osc('/chladni/beat', [m.n | 0]); if (m.bar) osc('/chladni/bar', [(m.n | 0) >> 2]); osc('/chladni/levels', [+m.l?.[0] || 0, +m.l?.[1] || 0, +m.l?.[2] || 0]); } }
    else if (m.t == 'now' && oscOut) osc('/chladni/scene', [String(m.scene)]);
    else if (m.t == 'dmx' && artnet && typeof m.d == 'string') lights(m.u | 0, Buffer.from(m.d, 'base64'));
  } else if (WORDS.has(m.t)) { const s = JSON.stringify(m); for (const x of shows) send(x, s); }
}
const server = http.createServer((q, r) => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ shows: shows.size, remotes: remotes.size, osc: OSC_PORT, oscOut: !!oscOut, lights: !!artnet })); });
server.on('upgrade', (q, sock) => {
  const u = new URL(q.url, 'http://x'), key = q.headers['sec-websocket-key'], origin = q.headers.origin, no = code => sock.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`);
  // Other websites open in the same browser must not be able to take control, so the page has to come from this address.
  let own = false; try { own = new URL(origin).host == (q.headers['x-forwarded-host'] || q.headers.host); } catch {} if (!key || !own) return no('403 Forbidden');
  const given = Buffer.from(u.searchParams.get('key') || ''), want = Buffer.from(KEY); if (KEY && !(given.length == want.length && crypto.timingSafeEqual(given, want))) return no('401 Unauthorized'); if (shows.size + remotes.size > 60) return no('503 Busy');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`); sock.setNoDelay(true);
  const c = { sock, role: u.searchParams.get('role') == 'show' ? 'show' : 'remote', buf: Buffer.alloc(0), parts: [], alive: true }, set = c.role == 'show' ? shows : remotes; set.add(c); if (c.role == 'remote') state ? send(c, state) : send(c, { t: 'none' }); else send(c, { t: 'hello', lights: !!artnet, oscOut: !!oscOut });
  const gone = () => { if (!set.delete(c)) return; if (c.role == 'show' && !shows.size) { state = null; for (const r of remotes) send(r, { t: 'none' }); } }; sock.on('data', d => read(c, d)); sock.on('close', gone); sock.on('error', gone);
});
setInterval(() => { for (const c of [...shows, ...remotes]) { if (!c.alive) { c.sock.destroy(); continue; } c.alive = false; if (c.sock.writable) c.sock.write(frame('', 9)); } }, 15000);

// OSC
const pad = s => { const b = Buffer.from(s + '\0'); return Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]); };
function osc(addr, args) { const tags = args.map(a => typeof a == 'string' ? 's' : Number.isInteger(a) ? 'i' : 'f').join(''), body = args.map(a => { if (typeof a == 'string') return pad(a); const b = Buffer.alloc(4); Number.isInteger(a) ? b.writeInt32BE(a) : b.writeFloatBE(a); return b; }); udp.send(Buffer.concat([pad(addr), pad(',' + tags), ...body]), oscOut.port, oscOut.host); }
function parse(b, out = [], depth = 0) {
  let at = 0; const str = () => { const e = b.indexOf(0, at); if (e < 0) throw Error('bad string'); const s = b.toString('utf8', at, e); at = e + 4 - e % 4; return s; }, head = str();
  if (head == '#bundle') { if (depth > 4) return out; at = 16; while (at + 4 <= b.length) { const n = b.readInt32BE(at); at += 4; if (n <= 0 || at + n > b.length) break; parse(b.subarray(at, at + n), out, depth + 1); at += n; } return out; }
  const args = []; if (at < b.length && b[at] == 44) for (const t of str().slice(1)) { if (t == 'i') { args.push(b.readInt32BE(at)); at += 4; } else if (t == 'f') { args.push(b.readFloatBE(at)); at += 4; } else if (t == 'd') { args.push(b.readDoubleBE(at)); at += 8; } else if (t == 'h') { args.push(Number(b.readBigInt64BE(at))); at += 8; } else if (t == 's') args.push(str()); else if (t == 'T') args.push(1); else if (t == 'F') args.push(0); else break; }
  out.push([head, args]); return out;
}
const num = x => { const n = Number(x); return Number.isFinite(n) ? n : null; };
function fromOsc(addr, a) {
  const p = addr.split('/').filter(Boolean); if (p.shift() != 'chladni') return; const [what, ...rest] = p, name = rest.join('/'), v = num(a[0]); let m;
  if (what == 'set' && name && v != null) m = { t: 'set', id: decodeURIComponent(name), v: Math.min(1, Math.max(0, v)) };
  else if (what == 'action' && name) m = { t: 'act', name, on: v == null || v > 0 };
  else if (what == 'clip' && rest.length == 2) { if (v === 0) return; m = { t: 'clip', l: +rest[0] - 1, c: +rest[1] - 1 }; }
  else if (what == 'column' && rest.length == 1) { if (v === 0) return; m = { t: 'act', name: 'col' + (rest[0] | 0), on: true }; }
  else if (what == 'scene' && a.length) m = { t: 'scene', name: typeof a[0] == 'string' ? a[0] : (v | 0) - 1 };
  else if (what == 'preset' && a.length) m = { t: 'preset', name: typeof a[0] == 'string' ? a[0] : v | 0 };
  else if (what == 'text') m = { t: 'text', text: String(a[0] ?? '') };
  else if (what == 'bpm' && v > 0) m = { t: 'bpm', v };
  if (m) { const s = JSON.stringify(m); for (const x of shows) send(x, s); }
}
if (OSC_PORT) { const s = dgram.createSocket('udp4'); s.on('message', b => { try { for (const [a, v] of parse(b)) fromOsc(a, v); } catch {} }); s.on('error', e => console.error('OSC:', e.message)); s.bind(OSC_PORT, () => console.log(`OSC in on UDP ${OSC_PORT}`)); }

// Art-Net: one packet is one universe of up to 512 channels
let seq = 0;
function lights(universe, d) { const n = Math.min(512, d.length + d.length % 2), b = Buffer.alloc(18 + n); b.write('Art-Net\0', 0, 'latin1'); b.writeUInt16LE(0x5000, 8); b.writeUInt16BE(14, 10); b[12] = seq = seq % 255 + 1; b.writeUInt16LE(Math.min(32767, Math.max(0, universe)), 14); b.writeUInt16BE(n, 16); d.copy(b, 18, 0, n); udp.send(b, artnet.port, artnet.host); }

server.listen(PORT, () => console.log(`Link on ${PORT}${KEY ? ', with a key' : ''}${artnet ? `, lights to ${artnet.host}` : ''}${oscOut ? `, OSC out to ${oscOut.host}:${oscOut.port}` : ''}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
