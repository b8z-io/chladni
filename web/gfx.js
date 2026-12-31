import { N } from './audio.js';
import { EFFECTS, OUT, code } from './effects.js';
const HIST = 256;
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const HEAD = `#version 300 es
precision highp float;
out vec4 _o;
uniform vec2 uRes; uniform float uTime,uDt,uEnergy,uBass,uMid,uHigh,uLevel,uBeat,uBeats,uHue,uSpread,uHead,uImageAspect,uHasImage,uPalOn,uMirror; uniform vec3 uPal[5];
uniform sampler2D uSpec,uWave,uHist,uPrev,uImage;
const float PI=3.14159265;
float spec(float x){return texture(uSpec,vec2(clamp(x,.001,.999),.5)).r;}
float wave(float x){return texture(uWave,vec2(clamp(x,.001,.999),.5)).r;}
float hist(float x,float age){return texture(uHist,vec2(clamp(x,.001,.999),uHead-clamp(age,0.,.99))).r;}
vec3 pal(float t){if(uPalOn<.5)return .5+.5*cos(6.2832*(uHue+t*uSpread+vec3(0,.33,.67)));float x=fract(uHue+t*uSpread)*5.;int i=int(x)%5;return mix(uPal[i],uPal[(i+1)%5],smoothstep(0.,1.,fract(x)));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=rot(.6)*p*2.03+7.;a*=.5;}return s;}
vec4 image(vec2 p){vec2 q=vec2(p.x/uImageAspect*(1.-2.*uMirror),p.y)*.5+.5;vec4 c=texture(uImage,vec2(q.x,1.-q.y));vec2 e=step(0.,q)*step(q,vec2(1));return c*e.x*e.y;}
`;
const TAIL = `
void main(){_o=vec4(max(scene(gl_FragCoord.xy/uRes,(gl_FragCoord.xy*2.-uRes)/uRes.y),0.),1);}`;
const POST = `
uniform sampler2D uA,uB; uniform float uHit,uMix,uSym,uPunch,uFlash,uBright;
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y; float asp=uRes.x/uRes.y;
  if(uSym>1.5){float a=atan(p.y,p.x)+PI*.5,s=6.2831853/uSym;a=abs(mod(a,s)-s*.5);p=length(p)*vec2(cos(a),sin(a));}
  p*=1.-uPunch*uBeat*.12-uHit*.22; vec2 q=vec2(p.x/asp,p.y)*.5+.5; q=1.-abs(1.-mod(q,2.));
  vec3 c=mix(texture(uB,q).rgb,texture(uA,q).rgb,uMix);
  c*=uBright*(1.+uFlash*(uBeat*.9+uHit*4.)); c=1.-exp(-c*1.35);
  _o=vec4(c+(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.,1);}`;
// Web only: second scene, trails and glow. The plugin reads HEAD, TAIL and POST above, so those keep working without any of this.
const COMP = `
uniform sampler2D uA,uB,uL,uAcc; uniform float uHit,uMix,uSym,uPunch,uLayer,uBlend,uKeep;
float top(vec3 c){return max(c.r,max(c.g,c.b));}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y; float asp=uRes.x/uRes.y;
  if(uSym>1.5){float a=atan(p.y,p.x)+PI*.5,s=6.2831853/uSym;a=abs(mod(a,s)-s*.5);p=length(p)*vec2(cos(a),sin(a));}
  p*=1.-uPunch*uBeat*.12-uHit*.22; vec2 q=vec2(p.x/asp,p.y)*.5+.5; q=1.-abs(1.-mod(q,2.));
  vec3 a=mix(texture(uB,q).rgb,texture(uA,q).rgb,uMix);
  if(uLayer>0.){vec3 b=texture(uL,q).rgb;
    if(uBlend<.5)a+=b*uLayer;
    else if(uBlend<1.5)a=mix(a,b,clamp(top(b)*3.,0.,1.)*uLayer);
    else if(uBlend<2.5)a+=b*(1.-clamp(top(a)*3.,0.,1.))*uLayer;
    else a=mix(a,b*clamp(top(a)*2.,0.,1.),uLayer);}
  a=max(a,texture(uAcc,gl_FragCoord.xy/uRes).rgb*uKeep);
  if(any(isnan(a))||any(isinf(a)))a=vec3(0); _o=vec4(min(a,vec3(32)),1);}`;
const BLUR = `
uniform sampler2D uA; uniform float uDirX,uDirY,uCut;
void main(){vec2 u=gl_FragCoord.xy/uRes,d=vec2(uDirX,uDirY)/uRes;vec3 c=vec3(0);float w=0.;
  for(int i=-6;i<=6;i++){float k=exp(-float(i*i)/14.);c+=max(texture(uA,u+d*float(i)).rgb-uCut,0.)*k;w+=k;}
  _o=vec4(min(c/w,vec3(8)),1);}`;
const FINAL = `
uniform sampler2D uA,uG; uniform float uHit,uFlash,uBright,uGlow;
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 c=texture(uA,u).rgb+texture(uG,u).rgb*uGlow*(1.+uBeat*.6);
  c*=uBright*(1.+uFlash*(uBeat*.9+uHit*4.)); c=1.-exp(-c*1.35);
  _o=vec4(c+(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.,1);}`;
// Shadertoy compatibility: anything with a mainImage() runs unchanged. The last line undoes the final pass's tone curve.
const TOY = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 _o; uniform vec2 uRes; uniform float uTime,uDt,uFrame; uniform vec4 uDate; uniform sampler2D uC0,uC1,uC2,uC3; uniform vec3 uCR[4];
#define iTime uTime
#define iGlobalTime uTime
#define iTimeDelta uDt
#define iFrame int(uFrame)
#define iFrameRate (1./max(uDt,.001))
#define iResolution vec3(uRes,1.)
#define iMouse vec4(0)
#define iDate uDate
#define iSampleRate 48000.
#define iChannel0 uC0
#define iChannel1 uC1
#define iChannel2 uC2
#define iChannel3 uC3
#define iChannelResolution uCR
#define iChannelTime float[4](uTime,uTime,uTime,uTime)
`;
const TOYTAIL = `
void main(){vec4 c=vec4(0,0,0,1);mainImage(c,gl_FragCoord.xy);vec3 k=clamp(c.rgb,0.,.985);if(any(isnan(k)))k=vec3(0);_o=vec4(-log(1.-k)/1.35,1);}`;
export const isToy = src => /\bmainImage\s*\(/.test(src);
export const CHANNELS = ['audio', 'noise', 'image', 'previous'];
export function parse(src) {
  const params = [...src.matchAll(/^\/\/\s*@param\s+(\w+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*(.*)$/gm)].map(m => ({ id: m[1], min: +m[2], max: +m[3], def: +m[4], label: m[5].trim() || m[1] }));
  const channels = CHANNELS.map((d, i) => src.match(new RegExp(`^//\\s*@channel${i}\\s+(\\w+)`, 'm'))?.[1] || d), credit = src.match(/^\/\/\s*@credit\s+(.+)$/m)?.[1].trim();
  return { params, channels, credit, title: src.match(/^\/\/\s*@title\s+(.+)$/m)?.[1].trim() };
}
export class Gfx {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!g) throw Error('This browser has no WebGL2, which the visuals need.');
    this.canvas = canvas; this.half = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'));
    g.bindVertexArray(g.createVertexArray());
    this.specT = this.data(N, 1); this.waveT = this.data(N, 1); this.histT = this.data(N, HIST); this.row = 0;
    this.img = this.tex(g.LINEAR, g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    this.toyT = this.tex(g.LINEAR, g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.R8, N, 2, 0, g.RED, g.UNSIGNED_BYTE, new Uint8Array(N * 2));
    this.noiseT = this.tex(g.LINEAR, g.REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); const nz = new Uint8Array(262144); for (let o = 0; o < nz.length; o += 65536) crypto.getRandomValues(nz.subarray(o, o + 65536)); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, nz);
    this.aspect = 1; this.has = 0; this.mix = 1; this.black = 0; this.hitv = 0; this.jobs = new Map(); this.post = this.compile(HEAD + POST); [this.comp, this.blur, this.final] = [COMP, BLUR, FINAL].map(s => this.compile(HEAD + s)); this.palette = null; this.chain = [null, null, null]; this.chainT = null; this.layer = null; this.mirror = 0; this.resize(2, 2);
  }
  tex(f, w) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, w]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; }
  data(w, h) { const g = this.g, t = this.tex(g.LINEAR, h > 1 ? g.REPEAT : g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, new Float32Array(w * h)); return t; }
  begin(frag) {
    const g = this.g, p = g.createProgram(), sh = [];
    for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, frag]]) {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); sh.push(s);
    }
    g.linkProgram(p); return { p, sh };
  }
  finish(job) {
    const g = this.g, { p, sh } = job; if (job.done) return job.done;
    for (const s of sh) if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s).trim());
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); }
    return job.done = { p, u };
  }
  compile(frag) { return this.finish(this.begin(frag)); }
  source(src, params) { const toy = isToy(src); return (toy ? TOY : HEAD) + params.map(p => `uniform float ${p.id};\n`).join('') + '#line 1\n' + src + (toy ? TOYTAIL : TAIL); }
  // Compiled scenes are kept, and the rest are compiled in the background where the browser can do that without stalling.
  job(src, params) { const k = this.source(src, params); let j = this.jobs.get(k); if (!j) this.jobs.set(k, j = this.begin(k)); return j; }
  async warm(src, params) { const x = this.g.getExtension('KHR_parallel_shader_compile'); if (!x) return; const j = this.job(src, params); while (!j.done && !this.g.getProgramParameter(j.p, x.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 40)); }
  load(src, params, channels) {
    const next = this.finish(this.job(src, params));
    if (this.scene) { [this.from, this.cur] = [this.cur, this.from]; this.mix = 0; this.clear(this.cur); }
    this.scene = next; this.channels = channels || CHANNELS; this.frame = 0;
  }
  // A second scene, drawn at half size into its own pair of targets. null switches it off.
  setLayer(src, params, channels) {
    if (!src) { this.free(this.layer?.a, this.layer?.b); this.layer = null; return; }
    const scene = this.finish(this.job(src, params)); if (!this.layer) this.layer = this.layerTargets(); else this.clear(this.layer.a); Object.assign(this.layer, { scene, channels: channels || CHANNELS, params: Object.fromEntries((params || []).map(p => [p.id, p.def])) });
  }
  // Finishing effects, run in order on the finished picture. p holds the slider values and is read every frame.
  setEffect(i, id, p) {
    const prog = id ? this.finish(this.fxJobs?.[id] || ((this.fxJobs ??= {})[id] = this.begin(HEAD + code(id)))) : null; this.free(this.chain[i]?.a, this.chain[i]?.b); this.chain[i] = id ? { id, p, prog, a: null, b: null } : null;
    if (id) this.out ??= this.compile(HEAD + OUT); if (!this.chain.some(Boolean)) { this.free(...(this.chainT || [])); this.chainT = null; }
  }
  layerTargets() { const w = Math.max(2, this.w >> 1), h = Math.max(2, this.h >> 1), o = { a: this.target(w, h), b: this.target(w, h) }; this.clear(o.a); return o; }
  free(...l) { for (const x of l) if (x) { this.g.deleteTexture(x.t); this.g.deleteFramebuffer(x.f); } }
  target(w = this.w, h = this.h) { const g = this.g, t = this.tex(g.LINEAR, g.CLAMP_TO_EDGE), f = g.createFramebuffer();
    this.half ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  clear(x) { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, x.f); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); }
  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w == this.w && h == this.h) return;
    this.free(this.cur, this.from, this.spare, ...(this.fx || []), this.layer?.a, this.layer?.b, ...(this.chainT || []), ...this.chain.flatMap(c => c ? [c.a, c.b] : [])); this.fx = this.chainT = null; for (const c of this.chain) if (c) c.a = c.b = null;
    this.w = this.canvas.width = w; this.h = this.canvas.height = h; this.cur = this.target(); this.from = this.target(); this.spare = this.target(); this.mix = 1; if (this.layer) Object.assign(this.layer, this.layerTargets());
  }
  setImage(el) { this.media = el; this.has = el ? 1 : 0; this.dirty = !!el; if (el) this.aspect = (el.videoWidth || el.naturalWidth || el.width) / (el.videoHeight || el.naturalHeight || el.height) || 1; }
  draw(a, dt, v, params) {
    if (!this.scene) return; const g = this.g; if (this.frozen) { a = this.hold ??= { ...a, spec: a.spec.slice(), wave: a.wave.slice() }; } else this.hold = null;
    const up = (t, y, d) => { g.bindTexture(g.TEXTURE_2D, t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, N, 1, g.RED, g.FLOAT, d); };
    up(this.specT, 0, a.spec); up(this.waveT, 0, a.wave); up(this.histT, this.row, a.spec); const head = (this.row + .5) / HIST; this.row = (this.row + 1) % HIST;
    if (this.scene.u.uC0) { g.bindTexture(g.TEXTURE_2D, this.toyT); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, N, 2, g.RED, g.UNSIGNED_BYTE, a.toyTexture?.() || this.toyHold || (this.toyHold = new Uint8Array(N * 2))); }
    if (this.media && (this.dirty || this.media.getContext || this.media.videoWidth && this.media.readyState > 1)) { g.bindTexture(g.TEXTURE_2D, this.img); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.media); this.dirty = false; if (this.media.getContext) this.aspect = this.media.width / this.media.height; }
    this.time = (this.time || 0) + dt * v.speed; this.en = (this.en || 0) + (a.energy - (this.le || 0)) * v.speed; this.le = a.energy; this.mix = Math.min(1, this.mix + dt / 1.2);
    const all = { uTime: this.time, uFrame: this.frame++, uDt: dt, uEnergy: this.en, uBass: a.bass, uMid: a.mid, uHigh: a.high, uLevel: a.level, uBeat: a.beat, uBeats: a.beats, uHue: v.hue, uSpread: v.spread, uHead: head, uImageAspect: this.aspect, uHasImage: this.has, uHit: this.hitv, uMix: this.mix * this.mix * (3 - 2 * this.mix), uSym: v.sym, uPunch: v.punch, uFlash: v.flash, uBright: v.bright * (1 - this.black), uPalOn: this.palette ? 1 : 0, uMirror: this.mirror };
    const pass = (prog, fbo, tex, extra, w = this.w, h = this.h) => {
      g.useProgram(prog.p); g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.viewport(0, 0, w, h);
      Object.entries({ ...all, ...extra }).forEach(([k, x]) => prog.u[k] && g.uniform1f(prog.u[k], x)); if (prog.u.uRes) g.uniform2f(prog.u.uRes, w, h); if (this.palette && prog.u['uPal[0]']) g.uniform3fv(prog.u['uPal[0]'], this.palette);
      let i = 0; for (const [k, t] of Object.entries(tex)) if (prog.u[k]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(prog.u[k], i++); }
      g.activeTexture(g.TEXTURE0); g.drawArrays(g.TRIANGLES, 0, 3);
    };
    const channel = (names, scene, prev, w, h) => { const CT = { audio: [this.toyT, N, 2], noise: [this.noiseT, 256, 256], image: [this.img, this.media?.videoWidth || this.media?.naturalWidth || this.media?.width || 1, this.media?.videoHeight || this.media?.naturalHeight || this.media?.height || 1], previous: [prev, w, h] }, ch = names.map(c => CT[c] || CT.noise);
    g.useProgram(scene.p); if (scene.u['uCR[0]']) g.uniform3fv(scene.u['uCR[0]'], ch.flatMap(c => [c[1], c[2], 1])); if (scene.u.uDate) { const d = new Date(); g.uniform4f(scene.u.uDate, d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()); }
    return { uC0: ch[0][0], uC1: ch[1][0], uC2: ch[2][0], uC3: ch[3][0], uSpec: this.specT, uWave: this.waveT, uHist: this.histT, uPrev: prev, uImage: this.img }; };
    // With effects on, the picture goes to a texture first and blackout waits until the end.
    const chain = this.chain.filter(c => c && c.p.amt > 0); if (chain.length) this.chainT ??= [this.target(), this.target()];
    const base = chain.length ? this.chainT[0].f : null, bright = chain.length ? { uBright: v.bright } : {};
    const effects = () => {
      if (!chain.length) return; let [now, spare] = this.chainT;
      for (const c of chain) {
        const own = EFFECTS[c.id].history, fresh = own && !c.a; if (fresh) { c.a = this.target(); c.b = this.target(); this.clear(c.a); }
        const { amt, ...p } = c.p, to = own ? c.b : spare; pass(c.prog, to.f, { uA: now.t, uOwn: own ? c.a.t : now.t }, { ...p, uStrength: amt, uFresh: fresh ? 1 : 0 });
        if (own) [c.a, c.b] = [c.b, c.a]; else spare = now === this.chainT[0] || now === this.chainT[1] ? now : this.chainT.find(x => x !== to); now = to;
      }
      pass(this.out, null, { uA: now.t }, { uBlack: this.black });
    };
    const L = this.layer, on = L && v.lop > 0;
    if (!this.frozen) {
      pass(this.scene, this.spare.f, channel(this.channels, this.scene, this.cur.t, this.w, this.h), params); [this.cur, this.spare] = [this.spare, this.cur];
      if (on) { pass(L.scene, L.b.f, channel(L.channels, L.scene, L.a.t, L.a.w, L.a.h), L.params, L.a.w, L.a.h); [L.a, L.b] = [L.b, L.a]; }
    }
    if (!on && !(v.trails > 0) && !(v.glow > 0)) { this.free(...(this.fx || [])); this.fx = null; pass(this.post, base, { uA: this.cur.t, uB: this.from.t }, bright); return effects(); }
    if (!this.fx) { const w = Math.max(2, this.w >> 2), h = Math.max(2, this.h >> 2); this.fx = [this.target(), this.target(), this.target(w, h), this.target(w, h)]; this.fx.forEach(x => this.clear(x)); }
    const [acc, next, g1, g2] = this.fx;
    pass(this.comp, next.f, { uA: this.cur.t, uB: this.from.t, uL: on ? L.a.t : this.img, uAcc: acc.t }, { uLayer: on ? v.lop : 0, uBlend: this.blend || 0, uKeep: v.trails > 0 ? Math.pow(.7 + .29 * v.trails, dt * 60) : 0 }); this.fx[0] = next; this.fx[1] = acc;
    if (v.glow > 0) { pass(this.blur, g1.f, { uA: next.t }, { uDirX: 1.4, uDirY: 0, uCut: .25 }, g1.w, g1.h); pass(this.blur, g2.f, { uA: g1.t }, { uDirX: 0, uDirY: 1.4, uCut: 0 }, g1.w, g1.h); }
    pass(this.final, base, { uA: next.t, uG: g2.t }, { uGlow: v.glow * 1.6, ...bright }); effects();
  }
}
