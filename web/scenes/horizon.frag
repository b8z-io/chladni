// Light bending round a dark centre, with the spectrum as the glowing disc.
// @param pull 0 1.5 0.7 Pull
// @param tilt 0.05 0.9 0.22 Tilt
vec3 scene(vec2 uv,vec2 p){p=rot(-.25+sin(uTime*.1)*.1)*p*1.25;float r=length(p);
 float R=.3+uBass*.05;vec2 q=p*(1.+pull*R*R/(r*r+.02));vec3 c=vec3(0);
 vec2 g=q*14.;float h=hash(floor(g));c+=step(.965,h)*smoothstep(.3,0.,length(fract(g)-.5))*(.4+uHigh*2.)*smoothstep(R,R+.2,r);
 vec2 d=vec2(p.x,p.y/tilt);float dr=length(d),a=atan(d.y,d.x);float s=spec(clamp((dr-R)*.75,.02,.98));
 float n=fbm(vec2(dr*9.,a*2.+uEnergy*1.2/(dr+.2)));float disc=smoothstep(R*1.25,R*1.7,dr)*smoothstep(1.8,.8,dr);
 float front=max(step(p.y,0.),smoothstep(R*.98,R,r));vec3 dc=pal(dr*.45)*disc*(n*n*1.6)*(.5+s*2.6)*(1.+.7*cos(a));
 float halo=exp(-abs(r-R*1.18)*26.)*(.6+uLevel*2.);c*=smoothstep(R,R*1.05,r);c+=dc*front+pal(.1)*halo*smoothstep(R*.97,R*1.05,r);return c;}
