// Smoke poured off a pulsing ring and carried by a swirling wind.
// @param lift 0 2 1 Outward push
// @param curl 0 3 1.4 Curl
// @param linger 0.95 0.998 0.988 Linger
float psi(vec2 q){return fbm(q*2.1+vec2(uTime*.11,-uTime*.07))+.45*noise(q*6.5-uTime*.35);}
vec3 scene(vec2 uv,vec2 p){
 float asp=uRes.x/uRes.y,r=length(p);vec2 e=vec2(.02,0),n=p/max(r,.05);
 vec2 w=vec2(psi(p+e.yx)-psi(p-e.yx),psi(p-e)-psi(p+e))/.04;vec2 v=w*curl*(.0022+uMid*.005)+n*lift*(.0022+uBass*.011+uBeat*.008);
 vec3 c=texture(uPrev,uv-v/vec2(asp,1.)*.5*min(uDt*60.,3.)).rgb*pow(linger,uDt*60.);c=max(c-.0005*uDt*60.,0.);
 float a=atan(p.y,p.x)/6.2832+.5,s=spec(.06+.86*abs(a*2.-1.)),R=.27+uBass*.09+s*.05,k=smoothstep(.028+s*.03,0.,abs(r-R));
 float grain=.35+.95*noise(p*26.+uTime*3.);c+=pal(abs(a-.5)*.9+uTime*.015)*k*grain*(.05+s*.34+uBeat*.2);
 return min(c,vec3(3));}
