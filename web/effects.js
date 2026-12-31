// Finishing effects: each one takes the finished picture and changes it. Up to three run in a row. Web only.
// body defines vec3 fx(vec2 u): u is 0..1 across the picture, uA is the picture so far, and each param below is a uniform.
// history: the effect also gets uOwn, its own last frame, whose alpha holds the brightness of the picture it was given then.
const PRE = `
uniform sampler2D uA,uOwn; uniform float uStrength,uFresh;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 src(vec2 u){return texture(uA,1.-abs(1.-mod(u,2.))).rgb;}
float px(){return max(uRes.y/1080.,.25);}
`;
const POST = `
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 a=texture(uA,u).rgb,c=clamp(fx(u),0.,1.);if(any(isnan(c)))c=a;_o=vec4(mix(a,c,uStrength),lum(a));}`;
// The last pass: blackout goes here, after the effects, so nothing they remember can shine through it.
export const OUT = `
uniform sampler2D uA; uniform float uBlack;
void main(){_o=vec4(texture(uA,gl_FragCoord.xy/uRes).rgb*(1.-uBlack)+(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.,1);}`;

// Letters from light to heavy, five by five, packed into one number each.
const GLYPHS = ['..... ..... ..... ..... .....', '..... ..... ..... ..... ..#..', '..... ..#.. ..... ..#.. .....', '..... ..... .###. ..... .....', '..... ..#.. .###. ..#.. .....', '..... .###. ..... .###. .....', '.#.#. ..#.. .###. ..#.. .#.#.', '.###. #...# #...# #...# .###.', '##..# ##.#. ..#.. .#.## #..##', '.#.#. ##### .#.#. ##### .#.#.', '.###. #.### #.#.# #.### .###.', '##### ##.## #.#.# ##.## #####'];
const bits = GLYPHS.map(g => [...g.replace(/ /g, '')].reduce((n, c, i) => n + (c == '#' ? 2 ** i : 0), 0));

export const EFFECTS = {
  sort: { name: 'Pixel sort', params: [['len', 'Length', .02, 1, .45], ['cut', 'Starts at brightness', 0, 1, .12], ['ang', 'Direction', 0, 1, .25]], body: `
const float M=48.;
// Each strip of pixels is cut into runs brighter than the threshold. Counting how many samples fall below 16 levels gives the
// brightness that belongs at this position once the run is sorted; the second walk averages the colours near that brightness.
vec3 fx(vec2 u){
  vec3 me=texture(uA,u).rgb;
  float a=ang*2.*PI,L=max(len*uRes.y*.6,8.); vec2 d=vec2(cos(a),sin(a)),n=vec2(-d.y,d.x),q=gl_FragCoord.xy-uRes*.5;
  float w=max(1.,floor(2.*px())),row=floor(dot(q,n)/w),along=dot(q,d)+hash(vec2(row,7.))*L,at=fract(along/L)*M,mid=floor(at),lo=mid,hi=mid-1.;
  vec2 o=u+d*(.5-at)*L/M/uRes,s=d*L/M/uRes; const vec4 E=vec4(1,2,3,4)/16.; vec4 c0=vec4(0),c1=c0,c2=c0,c3=c0;
  for(int k=0;k<2;k++)for(float i=k==0?mid:mid-1.;i>=0.&&i<M;i+=k==0?1.:-1.){
    vec2 x=o+s*i; float v=lum(texture(uA,x).rgb); if(v<cut||x!=clamp(x,0.,1.))break; if(k==0)hi=i;else lo=i;
    vec4 y=vec4(v); c0+=step(y,E);c1+=step(y,E+.25);c2+=step(y,E+.5);c3+=step(y,E+.75);}
  if(hi<lo)return me;
  float want=at-lo,z=0.,past=0.; vec4 c[4]=vec4[4](c0,c1,c2,c3);
  for(int i=0;i<16;i++){float y=c[i>>2][i&3];if(y>=want){z=(float(i)+(want-past)/max(y-past,1e-3))/16.;break;}past=y;z=float(i+1)/16.;}
  vec4 sum=vec4(me,1)*1e-4; for(float i=lo;i<=hi;i++){vec3 x=texture(uA,o+s*i).rgb;float k=lum(x)-z;sum+=vec4(x,1)*exp(-k*k*900.);}
  vec3 r=sum.rgb/sum.a; return r*clamp(z/max(lum(r),.02),.7,1.3);}` },
  mosh: { name: 'Datamosh', history: true, params: [['hold', 'Hold', 0, 1, .8], ['push', 'Movement', 0, 4, 1.6], ['block', 'Block size', 4, 64, 18]], body: `
float now(vec2 u){return lum(texture(uA,u).rgb);}
vec3 fx(vec2 u){
  vec3 a=texture(uA,u).rgb; if(uFresh>.5)return a;
  float b=max(block*px(),3.); vec2 id=floor(gl_FragCoord.xy/b),c=(id+.5)*b; float d=max(b*.25,1.),xx=2e-4,yy=2e-4,xy=0.,xt=0.,yt=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 s=(c+vec2(i,j)*b*.6)/uRes,e=vec2(d,0)/uRes.x,f=vec2(0,d)/uRes.y;
    float gx=(now(s+e)-now(s-e))/(2.*d),gy=(now(s+f)-now(s-f))/(2.*d),gt=now(s)-texture(uOwn,s).a; xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;xt+=gx*gt;yt+=gy*gt;}
  float det=xx*yy-xy*xy; vec2 m=vec2(xy*yt-yy*xt,xy*xt-xx*yt)/max(det,1e-9); float l=length(m); m*=min(1.,b/max(l,1e-4));
  vec3 old=texture(uOwn,u-m*push/uRes).rgb;
  float rate=(1.-hold)*(1.-hold)*14.+.12+uBeat*5.*(1.-hold)*step(.6,hash(id+uBeats)),gone=1.-exp(-rate*uDt);
  float fresh=step(hash(id*1.7+fract(uTime*7.31)*91.),gone); return mix(old,a,max(fresh,gone*.35));}` },
  dither: { name: 'Dither', params: [['dot_', 'Pixel size', 1, 16, 4], ['steps', 'Shades', 2, 8, 3, 1], ['tint', 'Palette colours', 0, 1, 1]], body: `
float bayer(vec2 p){float v=0.,s=16.;for(int i=0;i<3;i++){vec2 q=mod(floor(p),2.);v+=s*(q.x<.5?(q.y<.5?0.:3.):(q.y<.5?2.:1.));s*=.25;p*=.5;}return (v+.5)/64.;}
vec3 fx(vec2 u){
  float s=max(1.,floor(dot_*px()+.5)); vec2 g=floor(gl_FragCoord.xy/s); vec3 c=max(texture(uA,(g+.5)*s/uRes).rgb-.02,0.); float n=steps-1.,t=bayer(g);
  float y=floor(pow(lum(c),.8)*n+t)/n; vec3 own=floor(pow(c,vec3(.8))*n+t)/n; vec3 two=mix(vec3(.02),mix(pal(.15+y*.5),vec3(1),max(0.,y-.6)*.6),y);
  return mix(own,two,tint);}` },
  ascii: { name: 'ASCII', params: [['cell', 'Letter size', 7, 48, 16], ['lift', 'Lift dark areas', .5, 4, 1.8], ['tint', 'Palette colours', 0, 1, 0]], body: `
const int G[12]=int[12](${bits.join(',')});
vec3 fx(vec2 u){
  float h=max(7.,floor(cell*px()+.5)); vec2 s=vec2(max(6.,floor(h*.86)),h),g=floor(gl_FragCoord.xy/s),f=gl_FragCoord.xy/s-g; vec3 c=vec3(0);
  for(int i=0;i<4;i++)c+=texture(uA,(g+vec2(i&1,i>>1)*.5+.25)*s/uRes).rgb*.25;
  float y=clamp(pow(lum(c),1./lift)*1.1,0.,1.); int k=int(y*11.99); vec2 p=floor(vec2(f.x*6.,(1.-f.y)*7.)-vec2(.5,1.)); float on=0.;
  if(p.x>=0.&&p.x<5.&&p.y>=0.&&p.y<5.)on=float((G[k]>>(int(p.y)*5+int(p.x)))&1);
  vec3 ink=mix(c/max(max(c.r,max(c.g,c.b)),.05)*(.35+.65*y),pal(y*.8)*(.4+.6*y),tint); return ink*on+c*.06;}` },
  kaleido: { name: 'Kaleidoscope', params: [['size', 'Tile size', .15, 1.5, .55], ['turn', 'Turn', 0, 1, 0], ['drift', 'Drift', 0, 1, .4]], body: `
vec2 N(int k){float a=PI*.5+float(k)*2.0943951;return vec2(cos(a),sin(a));}
vec3 fx(vec2 u){
  vec2 p=(u*2.-1.)*vec2(uRes.x/uRes.y,1); float r=size*.5,e=1e-4; vec2 a=N(0)*6.*r,b=N(1)*6.*r; float D=a.x*b.y-a.y*b.x;
  p-=a*floor((p.x*b.y-p.y*b.x)/D+.5)+b*floor((a.x*p.y-a.y*p.x)/D+.5);
  for(int i=0;i<8;i++)for(int k=0;k<3;k++){vec2 n=N(k);p-=2.*max(dot(p,n)-r,0.)*n;}
  vec2 q=rot(turn*2.*PI+uTime*.07*drift)*(p/r*.42)+drift*.55*vec2(sin(uTime*.19),cos(uTime*.27)); q.x*=uRes.y/uRes.x; return src(q*.5+.5);}` },
  refract: { name: 'Refraction', params: [['bands', 'Bands', 2, 60, 18], ['bend', 'Bend', 0, 1, .45], ['ang', 'Direction', 0, 1, 0]], body: `
vec3 fx(vec2 u){
  float a=ang*PI,asp=uRes.x/uRes.y; vec2 d=vec2(cos(a),sin(a)),p=(u*2.-1.)*vec2(asp,1); float x=dot(p,d)*bands*.5,f=fract(x)-.5,g=f*(1.+4.*f*f); vec3 c;
  for(int i=0;i<3;i++){vec2 q=p-d*g*bend*(.9+.12*float(i));c[i]=src(vec2(q.x/asp,q.y)*.5+.5)[i];}
  float edge=smoothstep(.36,.5,abs(f)); return c*(1.-edge*.35*bend)+smoothstep(.1,0.,abs(f+.28))*.1*bend*lum(c);}` },
  shift: { name: 'RGB shift', params: [['far', 'Distance', 0, 1, .25], ['ang', 'Direction', 0, 1, 0], ['tear', 'Tearing', 0, 1, .2]], body: `
vec3 fx(vec2 u){
  float a=ang*2.*PI,t=floor(uTime*9.),row=floor(u.y*(7.+9.*hash(vec2(t,3.)))),on=step(1.-tear*.6,hash(vec2(row,t))); vec2 d=vec2(cos(a)*uRes.y/uRes.x,sin(a))*far*.07;
  u.x+=on*(hash(vec2(t,row+9.))-.5)*tear*.35; d*=1.+on*1.5; return vec3(src(u+d).r,src(u).g,src(u-d).b);}` },
  tape: { name: 'VHS and CRT', params: [['wear', 'Tape wear', 0, 1, .5], ['lines', 'Screen lines', 0, 1, .5], ['curve', 'Curved screen', 0, 1, .3]], body: `
vec3 yiq(vec3 c){return vec3(lum(c),dot(c,vec3(.596,-.274,-.322)),dot(c,vec3(.211,-.523,.312)));}
vec3 fx(vec2 u){
  vec2 q=u*2.-1.; q*=1.+curve*.16*q.yx*q.yx; q*=1.-curve*.04; vec2 e=smoothstep(vec2(1.),vec2(1.)-.012*curve-1e-4,abs(q)); vec2 v=q*.5+.5; float t=uTime,line=floor(v.y*270.);
  float roll=fract(v.y+t*.06),band=smoothstep(.0,.03,roll)*smoothstep(.13,.05,roll); vec2 s=v;
  s.x+=wear*((noise(vec2(v.y*14.,t*2.3))-.5)*.007+(hash(vec2(line,floor(t*24.)))-.5)*(.0022+.05*band*band)); vec3 c=vec3(yiq(src(s)).x,0,0);
  for(int i=0;i<8;i++)c.yz+=yiq(src(s-vec2(float(i)*.0032*wear+.002*wear,0))).yz/8.;
  c.yz*=1.+wear*.25; float n=hash(vec2(floor(v.x*420.),line)+floor(t*24.)*3.7); c.x+=(n-.5)*wear*(.09+.35*band)+step(1.-.004*wear-.05*wear*band,n)*wear*.5;
  vec3 r=vec3(c.x+.956*c.y+.621*c.z,c.x-.272*c.y-.647*c.z,c.x-1.106*c.y+1.703*c.z);
  float k=min(270.,uRes.y/3.),b=.5+.5*cos(v.y*k*2.*PI); r*=(1.+lines*.3)*(1.-lines*.55*b); r*=1.-curve*.35*dot(q*q,q*q)*.5; return r*e.x*e.y;}` },
};
export const COMMON = ['amt', 'Strength', 0, 1, 1];
export const code = id => PRE + EFFECTS[id].params.map(p => `uniform float ${p[0]};\n`).join('') + EFFECTS[id].body + POST;
