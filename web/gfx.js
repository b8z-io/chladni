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
uniform sampler2D uA,uB,uL,uAcc,uT; uniform float uHit,uMix,uSym,uPunch,uLayer,uBlend,uKeep,uKind,uSeed,uText,uTStyle;
// How early each place changes over, 0 first and 1 last. The edge sweeps through these values.
float order(vec2 u,vec2 p,float asp){float r=length(p)/length(vec2(asp,1)),a=atan(p.x,p.y)/6.2831853+.5;
  if(uKind<1.5){float t=uSeed*6.2831853;vec2 d=vec2(cos(t),sin(t));return .5+.5*dot(u*2.-1.,d)/(abs(d.x)+abs(d.y));}
  if(uKind<2.5)return uSeed<.5?r:1.-r;
  if(uKind<3.5)return fract(a+.5);
  if(uKind<4.5)return clamp((fbm(p*2.2+uSeed*40.)-.2)*1.55,0.,1.);
  if(uKind<5.5)return hash(floor(u*vec2(asp,1)*8.)+uSeed*50.);
  if(uKind<6.5)return clamp(.8*r+.2*fract(a+r*2.5),0.,1.);
  if(uKind<7.5)return fract((uSeed<.5?u.x*asp:u.y)*7.);
  if(uKind<8.5){float k=floor(5.+uSeed*4.);return clamp(r*(1.1+.5*cos(a*6.2831853*k)),0.,1.);}
  return clamp(1.-max(texture(uB,u).r,max(texture(uB,u).g,texture(uB,u).b))*.9,0.,1.);}
float top(vec3 c){return max(c.r,max(c.g,c.b));}
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y; float asp=uRes.x/uRes.y;
  if(uSym>1.5){float a=atan(p.y,p.x)+PI*.5,s=6.2831853/uSym;a=abs(mod(a,s)-s*.5);p=length(p)*vec2(cos(a),sin(a));}
  p*=1.-uPunch*uBeat*.12-uHit*.22; vec2 q=vec2(p.x/asp,p.y)*.5+.5; q=1.-abs(1.-mod(q,2.));
  vec3 a; vec2 su=gl_FragCoord.xy/uRes;
  if(uMix>=1.||uKind<.5)a=mix(texture(uB,q).rgb,texture(uA,q).rgb,uMix);
  else if(uKind>9.5&&uKind<10.5){float m=uMix;vec2 c=q-.5;a=mix(texture(uB,1.-abs(1.-mod(c*(1.-m*.85)+.5,2.))).rgb,texture(uA,1.-abs(1.-mod(c*(1.+(1.-m)*2.)+.5,2.))).rgb,smoothstep(.3,.7,m));}
  else if(uKind>10.5){float y=floor(su.y*24.),j=(hash(vec2(y,floor(uTime*18.)))-.5)*sin(uMix*PI);a=hash(vec2(y,uSeed*9.))<uMix?texture(uA,vec2(1.-abs(1.-mod(q.x+j*.5,2.)),q.y)).rgb:texture(uB,vec2(1.-abs(1.-mod(q.x+j*.5,2.)),q.y)).rgb;}
  else{float s=.07,o=order(su,(gl_FragCoord.xy*2.-uRes)/uRes.y,asp),k=uMix*(1.+2.*s)-s,m=smoothstep(o-s,o+s,k);a=mix(texture(uB,q).rgb,texture(uA,q).rgb,m)+pal(.1)*m*(1.-m)*1.1;}
  if(uLayer>0.){vec3 b=texture(uL,q).rgb;
    if(uBlend<.5)a+=b*uLayer;
    else if(uBlend<1.5)a=mix(a,b,clamp(top(b)*3.,0.,1.)*uLayer);
    else if(uBlend<2.5)a+=b*(1.-clamp(top(a)*3.,0.,1.))*uLayer;
    else a=mix(a,b*clamp(top(a)*2.,0.,1.),uLayer);}
  if(uText>0.){float t=texture(uT,vec2(su.x,1.-su.y)).r;vec3 w=uTStyle<.5?vec3(1.6):uTStyle<1.5?pal(su.x*.5+.1)*1.5+.15:uTStyle<2.5?a*1.5:max(vec3(1.2)-a*1.6,0.);
    a=uTStyle>1.5&&uTStyle<2.5?a*mix(1.,mix(.04,1.5,t),uText):mix(a,w,t*uText);}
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
// One clip layer over what is below it. Media is fitted to the frame; a scene already fills it. Most blends work on finished colours, so they look the way they do elsewhere.
const CLIP = `
uniform sampler2D uA,uC; uniform float uOp,uMode,uFit,uAspect,uIsScene,uKey;
vec3 on(vec3 c){return 1.-exp(-c*1.35);} vec3 off(vec3 c){return -log(1.-clamp(c,0.,.985))/1.35;}
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 b=texture(uA,u).rgb,c;float a=1.,asp=uRes.x/uRes.y;
  if(uIsScene>.5)c=texture(uC,u).rgb;
  else{vec2 q=u-.5;bool wide=uAspect>asp;if(wide==(uFit<.5))q.y*=uAspect/asp;else q.x*=asp/uAspect;q+=.5;vec4 t=texture(uC,vec2(q.x,1.-q.y));a=t.a*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);c=off(t.rgb);}
  vec3 f=on(c),g=on(b);if(uKey>0.)a*=smoothstep(uKey*.7,uKey*.7+.12,max(f.r,max(f.g,f.b)));
  vec3 r=uMode<.5?c:uMode<1.5?b+c:uMode<2.5?off(1.-(1.-g)*(1.-f)):uMode<3.5?off(g*f):uMode<4.5?off(abs(g-f)):uMode<5.5?max(b,c):b*dot(f,vec3(.3,.59,.11));
  if(uMode>5.5)a=1.; _o=vec4(mix(b,r,a*uOp),1);}`;
export const CLIP_BLENDS = ['Normal', 'Add', 'Screen', 'Multiply', 'Difference', 'Lighten', 'Mask'];
// Projection mapping and domes: the very last pass.
const MAP = `
uniform sampler2D uA,uQ0,uQ1,uQ2,uQ3,uMaskT; uniform mat3 uH[4]; uniform float uN,uDome,uGrid,uBlack,uF0,uF1,uF2,uF3,uMasked;
vec3 pic(vec2 s,int i){if(uGrid<.5)return i==1?texture(uQ1,s).rgb:i==2?texture(uQ2,s).rgb:i==3?texture(uQ3,s).rgb:texture(uQ0,s).rgb; vec2 g=abs(fract(s*vec2(16,9))-.5),e=abs(s-.5);float l=max(step(.47,max(g.x,g.y)),step(.492,max(e.x,e.y)));float r=length((s-.5)*vec2(16,9)/9.);l=max(l,smoothstep(.008,.002,abs(r-.4)));l=max(l,smoothstep(.004,.001,abs(s.x-s.y)));return mix(vec3(s*.35,.25),vec3(1),l);}
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 c=vec3(0);
  if(uDome>.5){vec2 p=(gl_FragCoord.xy*2.-uRes)/min(uRes.x,uRes.y);float r=length(p);vec2 s=uDome<1.5?p*.5+.5:vec2(abs(atan(p.x,-p.y))/PI,1.-r);c=pic(clamp(s,0.,1.),0)*smoothstep(1.,.995,r);}
  else for(int i=0;i<4;i++){if(float(i)>=uN)break;vec3 q=uH[i]*vec3(u,1);vec2 s=q.xy/q.z;if(q.z>0.&&s==clamp(s,0.,1.)){float f=i==0?uF0:i==1?uF1:i==2?uF2:uF3;vec2 e=min(s,1.-s);float k=f>0.?smoothstep(0.,f*.5,e.x)*smoothstep(0.,f*.5,e.y):1.;c=mix(c,pic(s,i),k);}}
  if(uMasked>.5)c*=texture(uMaskT,vec2(u.x,1.-u.y)).r;
  _o=vec4(c*(1.-uBlack)+(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.,1);}`;
// Particles: every position is worked out from the particle's number, so there is nothing to store and they never clump.
const SWARMV = `
uniform float shape,turb,dotsize,amount,trail,uHit; out vec3 vC;
uint mixu(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;}
float r(uint k){return float(mixu(uint(gl_VertexID)*5u+k))/4294967295.;}
vec3 form(int i,float a,float b,float c){float t=a*6.2831853;
  if(i==0){float z=b*2.-1.,q=sqrt(1.-z*z);return vec3(cos(t)*q,z,sin(t)*q)*(1.+.5*spec(.05+b*.9));}
  if(i==1){float R=.08+sqrt(b)*1.6,w=floor(c*3.)*2.0943951+R*2.4+(a-.5)*(a-.5)*sign(a-.5)*3.4;return vec3(cos(w)*R,(fract(c*37.)-.5)*.34*exp(-R*1.3)+.16*(hist(.05+b*.8,b*.3)-.2)*(a-.5),sin(w)*R);}
  if(i==2){float k=t*2.,w=c*6.2831853,q=.13*sqrt(b)*(1.+spec(.05+a*.9)*2.);vec3 o=vec3(cos(k)*(1.+.42*cos(1.5*k)),.55*sin(1.5*k),sin(k)*(1.+.42*cos(1.5*k)));return o+q*(cos(w)*normalize(vec3(o.x,0,o.z))+sin(w)*vec3(0,1,0));}
  return vec3((a-.5)*3.8,hist(.04+abs(a-.5)*1.8,b*.8)*1.1-.55,(b-.5)*3.4);}
void main(){float a=r(0u),b=r(1u),c=r(2u),d=r(3u);float s=clamp(shape,0.,3.);int i=int(min(floor(s),2.));vec3 p=mix(form(i,a,b,c),form(i+1,a,b,c),smoothstep(0.,1.,s-float(i)));
  float e=uEnergy*.5,k=turb*(.25+uBass*.9);vec3 q=p*2.1;p+=k*.32*vec3(sin(q.y*1.7+e)+cos(q.z*2.3-e*.7),sin(q.z*1.9+e*1.1)+cos(q.x*2.1+e*.6),sin(q.x*1.6-e*.9)+cos(q.y*2.2+e));p+=normalize(p+1e-4)*(uBeat*.14+uHit*.5)*(.3+d);
  p.xz*=rot(uTime*.16);p.yz*=rot(.42+sin(uTime*.11)*.25);float z=p.z+3.6,v=spec(.05+d*.88);gl_Position=vec4(p.x*1.75*uRes.y/uRes.x,p.y*1.75,0.,1.)/vec4(z,z,1.,1.);
  gl_PointSize=clamp(dotsize*uRes.y/1080.*(1.+v*3.)*3.6/z,1.,40.);if(z<.3)gl_Position=vec4(9);vC=pal(d*.5+length(p)*.22)*(.1+v*1.1)*sqrt(70./max(amount,1.))*(1.-trail*.85)*1.8*min(1.,2.4/z);}`;
const SWARMF = `#version 300 es
precision highp float; in vec3 vC; out vec4 _o; void main(){float d=length(gl_PointCoord-.5);_o=vec4(vC*smoothstep(.5,.05,d),1);}`;
export const TRANSITIONS = ['Fade', 'Wipe', 'Iris', 'Clock', 'Plasma', 'Blocks', 'Snail', 'Blinds', 'Star', 'Dark parts last', 'Zoom through', 'Glitch'];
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
    this.aspect = 1; this.has = 0; this.mix = 1; this.black = 0; this.hitv = 0; this.jobs = new Map(); this.post = this.compile(HEAD + POST); [this.comp, this.blur, this.final] = [COMP, BLUR, FINAL].map(s => this.compile(HEAD + s)); this.palette = null; this.chain = [null, null, null]; this.chainT = null; this.layer = null; this.mirror = 0; this.kind = 0; this.seed = 0; this.map = null; this.words = null; this.clips = [null, null, null]; this.clipP = this.begin(HEAD + CLIP); this.resize(2, 2);
  }
  tex(f, w) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, w]]) g.texParameteri(g.TEXTURE_2D, k, v); return t; }
  data(w, h) { const g = this.g, t = this.tex(g.LINEAR, h > 1 ? g.REPEAT : g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.FLOAT, new Float32Array(w * h)); return t; }
  begin(frag, vert = VERT) {
    const g = this.g, p = g.createProgram(), sh = [];
    for (const [type, src] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]]) {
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
    const next = this.finish(this.job(src, params)); this.swarm(next, src);
    if (this.scene) { this.seed = Math.random(); this.now = this.kind < 0 ? Math.floor(Math.random() * TRANSITIONS.length) : this.kind; [this.from, this.cur] = [this.cur, this.from]; this.mix = 0; this.clear(this.cur); }
    this.scene = next; this.channels = channels || CHANNELS; this.frame = 0;
  }
  swarm(scene, src) { scene.swarm = /^\/\/ @swarm/m.test(src); if (scene.swarm) this.swarmP ??= this.finish(this.begin(SWARMF, HEAD + SWARMV)); }
  // A second scene, drawn at half size into its own pair of targets. null switches it off.
  setLayer(src, params, channels) {
    if (!src) { this.free(this.layer?.a, this.layer?.b); this.layer = null; return; }
    const scene = this.finish(this.job(src, params)); this.swarm(scene, src); if (!this.layer) this.layer = this.layerTargets(); else this.clear(this.layer.a); Object.assign(this.layer, { scene, channels: channels || CHANNELS, params: Object.fromEntries((params || []).map(p => [p.id, p.def])) });
  }
  // Finishing effects, run in order on the finished picture. p holds the slider values and is read every frame.
  setEffect(i, id, p) {
    const prog = id ? this.finish(this.fxJobs?.[id] || ((this.fxJobs ??= {})[id] = this.begin(HEAD + code(id)))) : null; this.free(this.chain[i]?.a, this.chain[i]?.b); this.chain[i] = id ? { id, p, prog, a: null, b: null } : null;
    if (id) this.out ??= this.compile(HEAD + OUT); if (!this.chain.some(Boolean) && !this.map) { this.free(...(this.chainT || [])); this.chainT = null; }
  }
  // map: { quads: [column-major 3x3, ...], dome: 0|1|2, grid: 0|1 } or null
  setMap(m) { this.map = m; if (m) { this.mapP ??= this.compile(HEAD + MAP); this.mapH = new Float32Array(36); m.quads.forEach((q, i) => this.mapH.set(q, i * 9)); if (!m.src?.some(Boolean)) { this.free(...(this.soloT || [])); this.soloT = null; } } else if (!this.chain.some(Boolean)) { this.free(...(this.chainT || [])); this.chainT = null; } }
  setWords(canvas) { const g = this.g; if (!canvas) { this.words = null; return; } this.wordT ??= this.tex(g.LINEAR, g.CLAMP_TO_EDGE); g.bindTexture(g.TEXTURE_2D, this.wordT); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas); this.words = true; }
  setMilk(canvas) { const g = this.g; this.milkT ??= this.tex(g.LINEAR, g.CLAMP_TO_EDGE); g.bindTexture(g.TEXTURE_2D, this.milkT); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas); }
  get usesMilk() { return !!(this.scene?.u.uMilk || this.layer?.scene.u.uMilk || this.clips.some(l => l?.slots.some(s => s.scene?.u.uMilk))); }
  // Clip layers: clips[i] = { op, blend, slots: [{ k: how far faded in, fit, key, scene | el, ... }] }, oldest slot first
  clipScene(src, m, params) { const scene = this.finish(this.job(src, m.params)); this.swarm(scene, src); return { scene, channels: m.channels, params, ...this.layerTargets() }; }
  clipMedia(el) { return { el, tex: this.tex(this.g.LINEAR, this.g.CLAMP_TO_EDGE), fresh: true }; }
  freeSlot(s) { if (s.tex) this.g.deleteTexture(s.tex); this.free(s.a, s.b); }
  get clipsOn() { return this.clips.some(l => l && l.op > 0 && l.slots.some(s => s.k > 0)); }
  setMask(canvas) { const g = this.g; if (!canvas) { this.masked = false; return; } this.maskT ??= this.tex(g.LINEAR, g.CLAMP_TO_EDGE); g.bindTexture(g.TEXTURE_2D, this.maskT); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas); this.masked = true; }
  layerTargets(W = this.w, H = this.h) { const w = Math.max(2, W >> 1), h = Math.max(2, H >> 1), o = { a: this.target(w, h), b: this.target(w, h) }; this.clear(o.a); return o; }
  free(...l) { for (const x of l) if (x) { this.g.deleteTexture(x.t); this.g.deleteFramebuffer(x.f); } }
  target(w = this.w, h = this.h) { const g = this.g, t = this.tex(g.LINEAR, g.CLAMP_TO_EDGE), f = g.createFramebuffer();
    this.half ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  clear(x) { const g = this.g; g.bindFramebuffer(g.FRAMEBUFFER, x.f); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); }
  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w == this.w && h == this.h) return;
    this.free(this.cur, this.from, this.spare, ...(this.fx || []), this.layer?.a, this.layer?.b, ...(this.chainT || []), ...(this.mixT || []), ...(this.soloT || []), ...this.chain.flatMap(c => c ? [c.a, c.b] : [])); this.mixT = this.soloT = null; for (const l of this.clips) for (const s of l?.slots || []) if (s.a) { this.free(s.a, s.b); Object.assign(s, this.layerTargets(Math.round(w), Math.round(h))); } this.fx = this.chainT = null; for (const c of this.chain) if (c) c.a = c.b = null;
    this.w = this.canvas.width = w; this.h = this.canvas.height = h; this.cur = this.target(); this.from = this.target(); this.spare = this.target(); this.mix = 1; if (this.layer) Object.assign(this.layer, this.layerTargets());
  }
  setImage(el) { this.media = el; this.has = el ? 1 : 0; this.dirty = !!el; if (el) this.aspect = (el.videoWidth || el.naturalWidth || el.width) / (el.videoHeight || el.naturalHeight || el.height) || 1; }
  draw(a, dt, v, params) {
    if (!this.scene) return; const g = this.g; if (this.frozen) { a = this.hold ??= { ...a, spec: a.spec.slice(), wave: a.wave.slice() }; } else this.hold = null;
    const up = (t, y, d) => { g.bindTexture(g.TEXTURE_2D, t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, N, 1, g.RED, g.FLOAT, d); };
    up(this.specT, 0, a.spec); up(this.waveT, 0, a.wave); up(this.histT, this.row, a.spec); const head = (this.row + .5) / HIST; this.row = (this.row + 1) % HIST;
    if (this.scene.u.uC0) { g.bindTexture(g.TEXTURE_2D, this.toyT); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, N, 2, g.RED, g.UNSIGNED_BYTE, a.toyTexture?.() || this.toyHold || (this.toyHold = new Uint8Array(N * 2))); }
    if (this.media && (this.dirty || this.media.getContext || this.media.videoWidth && this.media.readyState > 1)) { g.bindTexture(g.TEXTURE_2D, this.img); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, this.media); this.dirty = false; if (this.media.getContext) this.aspect = this.media.width / this.media.height; }
    this.time = (this.time || 0) + dt * v.speed; this.en = (this.en || 0) + (a.energy - (this.le || 0)) * v.speed; this.le = a.energy; this.mix = Math.min(1, this.mix + dt / Math.max(.05, v.fade));
    const all = { uTime: this.time, uFrame: this.frame++, uDt: dt, uEnergy: this.en, uBass: a.bass, uMid: a.mid, uHigh: a.high, uLevel: a.level, uBeat: a.beat, uBeats: a.beats, uHue: v.hue, uSpread: v.spread, uHead: head, uImageAspect: this.aspect, uHasImage: this.has, uHit: this.hitv, uMix: this.mix * this.mix * (3 - 2 * this.mix), uSym: v.sym, uPunch: v.punch, uFlash: v.flash, uBright: v.bright * (1 - this.black), uPalOn: this.palette ? 1 : 0, uMirror: this.mirror };
    const pass = (prog, fbo, tex, extra, w = this.w, h = this.h) => {
      g.useProgram(prog.p); g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.viewport(0, 0, w, h);
      Object.entries({ ...all, ...extra }).forEach(([k, x]) => prog.u[k] && g.uniform1f(prog.u[k], x)); if (prog.u.uRes) g.uniform2f(prog.u.uRes, w, h); if (this.palette && prog.u['uPal[0]']) g.uniform3fv(prog.u['uPal[0]'], this.palette); if (prog.u['uH[0]']) g.uniformMatrix3fv(prog.u['uH[0]'], false, this.mapH);
      let i = 0; for (const [k, t] of Object.entries(tex)) if (prog.u[k]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(prog.u[k], i++); }
      g.activeTexture(g.TEXTURE0); g.drawArrays(g.TRIANGLES, 0, 3);
    };
    const channel = (names, scene, prev, w, h) => { const CT = { audio: [this.toyT, N, 2], noise: [this.noiseT, 256, 256], image: [this.img, this.media?.videoWidth || this.media?.naturalWidth || this.media?.width || 1, this.media?.videoHeight || this.media?.naturalHeight || this.media?.height || 1], previous: [prev, w, h] }, ch = names.map(c => CT[c] || CT.noise);
    g.useProgram(scene.p); if (scene.u['uCR[0]']) g.uniform3fv(scene.u['uCR[0]'], ch.flatMap(c => [c[1], c[2], 1])); if (scene.u.uDate) { const d = new Date(); g.uniform4f(scene.u.uDate, d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()); }
    return { uC0: ch[0][0], uC1: ch[1][0], uC2: ch[2][0], uC3: ch[3][0], uSpec: this.specT, uWave: this.waveT, uHist: this.histT, uPrev: prev, uImage: this.img, uMilk: this.milkT || this.img }; };
    const points = (fbo, params, w, h) => { const P = this.swarmP; g.useProgram(P.p); g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.viewport(0, 0, w, h); Object.entries({ ...all, ...params }).forEach(([k, x]) => P.u[k] && g.uniform1f(P.u[k], x)); if (P.u.uRes) g.uniform2f(P.u.uRes, w, h); if (this.palette && P.u['uPal[0]']) g.uniform3fv(P.u['uPal[0]'], this.palette);
      let i = 0; for (const [k, t] of [['uSpec', this.specT], ['uHist', this.histT]]) if (P.u[k]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(P.u[k], i++); } g.activeTexture(g.TEXTURE0); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.drawArrays(g.POINTS, 0, Math.round(params.amount * 1000)); g.disable(g.BLEND); };
    const stack = (l, from, to) => { let a = from, b = to; for (const s of l.slots) { if (!(s.k > 0)) continue; const tex = s.scene ? s.a.t : s.tex; pass(this.finish(this.clipP), b.f, { uA: a.t, uC: tex }, { uOp: l.op * s.k, uMode: l.blend, uFit: s.fit ? 1 : 0, uAspect: s.aspect || 1, uIsScene: s.scene ? 1 : 0, uKey: s.key || 0 }); a = b; b = this.mixT.find(x => x !== a); } return a; }; // never draws back over the picture it was handed, which trails still need
    // What a surface shows when it is not showing everything: 1 the scene alone, 2 to 4 a clip layer alone.
    const solo = n => { if (!n) return null; this.soloT ??= []; const out = this.soloT[n] ??= this.target(); if (n == 1) pass(this.post, out.f, { uA: this.cur.t, uB: this.from.t }, { uBright: v.bright }); else { this.mixT ??= [this.target(), this.target()]; this.clear(this.mixT[0]); const l = this.clips[n - 2], r = l ? stack({ ...l, blend: 0 }, ...this.mixT) : this.mixT[0]; pass(this.final, out.f, { uA: r.t, uG: r.t }, { uGlow: 0, uBright: v.bright }); } return out.t; };
    // With effects on, the picture goes to a texture first and blackout waits until the end.
    const chain = this.chain.filter(c => c && c.p.amt > 0), late = chain.length || this.map; if (late) this.chainT ??= [this.target(), this.target()];
    const base = late ? this.chainT[0].f : null, bright = late ? { uBright: v.bright } : {};
    const effects = () => {
      if (!late) return; let [now, spare] = this.chainT;
      for (const c of chain) {
        const own = EFFECTS[c.id].history, fresh = own && !c.a; if (fresh) { c.a = this.target(); c.b = this.target(); this.clear(c.a); }
        const { amt, ...p } = c.p, to = own ? c.b : spare; pass(c.prog, to.f, { uA: now.t, uOwn: own ? c.a.t : now.t }, { ...p, uStrength: amt, uFresh: fresh ? 1 : 0 });
        if (own) [c.a, c.b] = [c.b, c.a]; else spare = now === this.chainT[0] || now === this.chainT[1] ? now : this.chainT.find(x => x !== to); now = to;
      }
      this.map ? pass(this.mapP, null, { uA: now.t, ...Object.fromEntries([0, 1, 2, 3].map(i => ['uQ' + i, solo(this.map.src?.[i]) || now.t])), uMaskT: this.maskT || this.img }, { ...Object.fromEntries([0, 1, 2, 3].map(i => ['uF' + i, this.map.feather?.[i] || 0])), uMasked: this.masked ? 1 : 0, uBlack: this.black, uN: this.map.quads.length, uDome: this.map.dome || 0, uGrid: this.map.grid ? 1 : 0 }) : pass(this.out ??= this.compile(HEAD + OUT), null, { uA: now.t }, { uBlack: this.black });
    };
    const L = this.layer, on = L && v.lop > 0;
    if (!this.frozen) {
      pass(this.scene, this.spare.f, channel(this.channels, this.scene, this.cur.t, this.w, this.h), params); if (this.scene.swarm) points(this.spare.f, params, this.w, this.h); [this.cur, this.spare] = [this.spare, this.cur];
      if (on) { pass(L.scene, L.b.f, channel(L.channels, L.scene, L.a.t, L.a.w, L.a.h), L.params, L.a.w, L.a.h); if (L.scene.swarm) points(L.b.f, L.params, L.a.w, L.a.h); [L.a, L.b] = [L.b, L.a]; }
      for (const l of this.clips) for (const s of l?.slots || []) { if (s.scene) { pass(s.scene, s.b.f, channel(s.channels, s.scene, s.a.t, s.a.w, s.a.h), s.params, s.a.w, s.a.h); if (s.scene.swarm) points(s.b.f, s.params, s.a.w, s.a.h); [s.a, s.b] = [s.b, s.a]; } else { const e = s.el; if (s.fresh || e.videoWidth && e.readyState > 1) { g.bindTexture(g.TEXTURE_2D, s.tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, e); s.aspect = (e.videoWidth || e.naturalWidth) / (e.videoHeight || e.naturalHeight) || 1; s.fresh = false; } } }
    }
    const text = this.words ? v.topa : 0, kind = this.mix < 1 ? this.now || 0 : 0;
    if (!on && !(v.trails > 0) && !(v.glow > 0) && !text && !kind && !this.clipsOn) { this.free(...(this.fx || [])); this.fx = null; pass(this.post, base, { uA: this.cur.t, uB: this.from.t }, bright); return effects(); }
    if (!this.fx) { const w = Math.max(2, this.w >> 2), h = Math.max(2, this.h >> 2); this.fx = [this.target(), this.target(), this.target(w, h), this.target(w, h)]; this.fx.forEach(x => this.clear(x)); }
    const [acc, next, g1, g2] = this.fx;
    pass(this.comp, next.f, { uA: this.cur.t, uB: this.from.t, uL: on ? L.a.t : this.img, uAcc: acc.t, uT: this.wordT || this.img }, { uKind: kind, uSeed: this.seed, uText: text, uTStyle: this.wordStyle || 0, uLayer: on ? v.lop : 0, uBlend: this.blend || 0, uKeep: v.trails > 0 ? Math.pow(.7 + .29 * v.trails, dt * 60) : 0 }); this.fx[0] = next; this.fx[1] = acc; let top = next;
    if (this.clipsOn) { this.mixT ??= [this.target(), this.target()]; for (const l of this.clips) if (l && l.op > 0) top = stack(l, top, this.mixT.find(x => x !== top)); }
    if (v.glow > 0) { pass(this.blur, g1.f, { uA: top.t }, { uDirX: 1.4, uDirY: 0, uCut: .25 }, g1.w, g1.h); pass(this.blur, g2.f, { uA: g1.t }, { uDirX: 0, uDirY: 1.4, uCut: 0 }, g1.w, g1.h); }
    pass(this.final, base, { uA: top.t, uG: g2.t }, { uGlow: v.glow * 1.6, ...bright }); effects();
  }
}
