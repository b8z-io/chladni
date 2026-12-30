// Source of web/model.js. Rebuild with tools/build-model.sh. The model is drawn to a canvas used as the image layer.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export const STYLES = ['chrome', 'shards', 'hologram', 'dust', 'original'];
const VERT = `
attribute vec3 centre; attribute float rnd; uniform float uTime,uBass,uHigh,uBeat,uReact,uMode; uniform sampler2D uSpec; varying vec3 vN,vV; varying float vR,vS,vY;
mat3 rotm(vec3 a,float t){float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s,o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s,o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
void main(){vec3 p=position,n=normal;float s=texture2D(uSpec,vec2(.05+rnd*.85,.5)).r;vS=s;vR=rnd;
 if(uMode==1.){vec3 d=normalize(centre+vec3(1e-4));float k=uReact*(s*.55+uBass*.25);mat3 m=rotm(normalize(vec3(rnd-.5,fract(rnd*7.)-.5,fract(rnd*13.)-.5)+1e-3),k*4.);p=m*(p-centre)*(1.-k*.25)+centre+d*k;n=m*n;}
 else if(uMode==3.){p+=n*uReact*(s*.7+.03*sin(uTime*2.+rnd*40.))+vec3(sin(rnd*90.+uTime),cos(rnd*70.+uTime),sin(rnd*50.-uTime))*.02*uReact;}
 else{float w=sin(p.x*5.+uTime*2.)*sin(p.y*6.-uTime*1.7)*sin(p.z*5.+uTime);p+=n*uReact*w*(.02+uBass*.16);if(uMode==2.)p.x+=uReact*uBeat*.15*step(.92,fract(sin(floor(p.y*14.)+floor(uTime*20.))*43.));}
 vY=p.y;vec4 v=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*n);vV=normalize(-v.xyz);gl_Position=projectionMatrix*v;gl_PointSize=(1.5+s*5.*uReact)*uPx/-v.z;}`.replace('uniform float', 'uniform float uPx,');
const FRAG = `
uniform float uTime,uHue,uSpread,uMode,uHigh,uLevel; varying vec3 vN,vV; varying float vR,vS,vY;
vec3 pal(float t){return .5+.5*cos(6.2832*(uHue+t*uSpread+vec3(0,.33,.67)));}
void main(){vec3 n=normalize(vN),v=normalize(vV);if(!gl_FrontFacing)n=-n;float f=pow(1.-max(dot(n,v),0.),3.);
 if(uMode==3.){vec2 c=gl_PointCoord-.5;float a=smoothstep(.5,.1,length(c));if(a<.05)discard;gl_FragColor=vec4(pal(vR*.8+vS)*(.5+vS*2.),a);return;}
 if(uMode==2.){float l=.55+.45*sin(vY*90.-uTime*8.);gl_FragColor=vec4(pal(.4+vY*.2)*(f*2.2+.25)*l*(.7+uLevel),clamp(f*1.6+.22,0.,1.)*l);return;}
 vec3 r=reflect(-v,n);float box=smoothstep(.55,.62,abs(r.y))*smoothstep(.0,.25,abs(r.x)+.12)+smoothstep(.93,.96,sin(r.x*7.+r.y*2.))*.8;
 vec3 c=mix(vec3(.02),pal(r.y*.5+r.x*.25),.35+.35*r.y)+box*mix(vec3(1),pal(.2),.25)*1.1+f*pal(.6)*.9;if(uMode==1.)c+=pal(vR)*vS*.9;gl_FragColor=vec4(c,1.);}`;
export class Model {
  constructor(N) {
    this.canvas = document.createElement('canvas'); this.r = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true }); this.r.setClearColor(0, 0);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(35, 1, .1, 50); this.cam.position.z = 4.2; this.pivot = new T.Group(); this.scene.add(this.pivot);
    this.spec = new T.DataTexture(new Float32Array(N), N, 1, T.RedFormat, T.FloatType); const u = this.u = { uSpec: { value: this.spec } }; for (const k of ['uTime', 'uBass', 'uHigh', 'uBeat', 'uReact', 'uMode', 'uHue', 'uSpread', 'uLevel', 'uPx']) u[k] = { value: 0 };
    this.mat = new T.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide }); this.holo = this.mat.clone(); this.holo.uniforms = u; Object.assign(this.holo, { transparent: true, depthWrite: false });
    this.scene.environment = new T.PMREMGenerator(this.r).fromScene(new RoomEnvironment(), .04).texture; this.time = 0; this.style = 'chrome';
  }
  builtin() { this.use(new T.Mesh(new T.TorusKnotGeometry(1, .32, 220, 28, 2, 3), new T.MeshStandardMaterial({ metalness: .6, roughness: .3, color: 0xddeeff }))); }
  async load(files) { // [{name,url}]: the model plus any textures or .bin it refers to
    const ext = n => n.split('.').pop().toLowerCase(), main = files.find(f => /^(glb|gltf|fbx|obj|stl|ply)$/.test(ext(f.name))); if (!main) throw Error('Choose a GLB, GLTF, FBX, OBJ, STL or PLY file.');
    const m = new T.LoadingManager(); m.setURLModifier(u => { const n = decodeURIComponent(u).split(/[\\/]/).pop(); return files.find(f => f != main && f.name == n)?.url || u; });
    const go = l => l.loadAsync(main.url), mesh = g => { g.attributes.normal || g.computeVertexNormals(); return new T.Mesh(g, new T.MeshStandardMaterial({ metalness: .3, roughness: .45, vertexColors: !!g.attributes.color })); }; let o, anim;
    switch (ext(main.name)) {
      case 'stl': o = mesh(await go(new STLLoader(m))); break; case 'ply': o = mesh(await go(new PLYLoader(m))); break; case 'obj': o = await go(new OBJLoader(m)); break; case 'fbx': o = await go(new FBXLoader(m)); anim = o.animations; break;
      default: { const d = new DRACOLoader(m).setDecoderPath('vendor/draco/'), g = await go(new GLTFLoader(m).setDRACOLoader(d).setMeshoptDecoder(MeshoptDecoder)); o = g.scene; anim = g.animations; d.dispose(); } }
    this.use(o, anim);
  }
  use(o, anim) {
    const pos = [], nor = []; let count = 0; o.updateMatrixWorld(true); const v = new T.Vector3(), nm = new T.Matrix3();
    o.traverse(m => { if (!m.isMesh) return; let g = m.geometry; if (!g.attributes.normal) { g = g.clone(); g.computeVertexNormals(); } const P = g.attributes.position, Q = g.attributes.normal, I = g.index, n = I ? I.count : P.count; count += n; if (count > 9e6) throw Error('That model is too heavy: keep it under 3 million triangles.'); nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < n; i++) { const k = I ? I.getX(i) : i; m.isSkinnedMesh ? m.getVertexPosition(k, v) : v.fromBufferAttribute(P, k); v.applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(Q, k).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); } });
    if (!count) throw Error('No solid meshes were found in that file.');
    const g = new T.BufferGeometry(), P = new Float32Array(pos); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3)); g.computeBoundingSphere(); const s = 1 / g.boundingSphere.radius, c = g.boundingSphere.center.clone(); 
    const C = new Float32Array(P.length), R = new Float32Array(count); for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] = (P[i + k] - c.getComponent(k)) * s;
    for (let t = 0; t < count - 2; t += 3) { const r = Math.random(); for (let k = 0; k < 3; k++) { const a = (P[t * 3 + k] + P[t * 3 + 3 + k] + P[t * 3 + 6 + k]) / 3; C[t * 3 + k] = C[t * 3 + 3 + k] = C[t * 3 + 6 + k] = a; R[t + k] = r; } }
    g.setAttribute('centre', new T.BufferAttribute(C, 3)); g.setAttribute('rnd', new T.BufferAttribute(R, 1)); this.geo?.dispose(); this.geo = g; this.pivot.clear();
    this.mesh = new T.Mesh(g, this.mat); const dr = R.slice().map(() => Math.random()), dg = g.clone(); dg.setAttribute('rnd', new T.BufferAttribute(dr, 1)); if (count > 90000) dg.setDrawRange(0, count); this.dust = new T.Points(dg, this.holo);
    const wrap = new T.Group(); wrap.add(o); wrap.scale.setScalar(s); wrap.position.copy(c).multiplyScalar(-s); this.orig = wrap; for (const x of [this.mesh, this.dust]) x.frustumCulled = false; this.pivot.add(this.mesh, this.dust, wrap);
    this.mixer = anim?.length ? new T.AnimationMixer(o) : null; this.mixer?.clipAction(anim[0]).play();
  }
  draw(a, dt, v, w, h) {
    if (!this.geo) return; const k = Math.min(1, 1080 / h); w = Math.round(w * k); h = Math.round(h * k); if (this.canvas.width != w || this.canvas.height != h) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    const i = STYLES.indexOf(this.style), u = this.u; this.time += dt * v.speed; this.spec.image.data.set(a.spec); this.spec.needsUpdate = true;
    Object.entries({ uTime: this.time, uBass: a.bass, uHigh: a.high, uBeat: a.beat, uReact: v.react, uMode: i, uHue: v.hue, uSpread: v.spread, uLevel: a.level, uPx: h / 260 }).forEach(([n, x]) => u[n].value = x);
    this.mesh.visible = i < 3; this.mesh.material = i == 2 ? this.holo : this.mat; this.dust.visible = i == 3; this.orig.visible = i == 4; this.mixer?.update(dt * v.speed);
    this.pivot.rotation.y += dt * v.spin * (.4 + a.level); this.pivot.rotation.x = Math.sin(this.time * .3) * .25 * Math.min(1, Math.abs(v.spin)); this.pivot.scale.setScalar(1 + a.bass * .1 * v.react); this.r.render(this.scene, this.cam);
  }
}
