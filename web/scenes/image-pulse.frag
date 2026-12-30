// Your logo, photo or video, driven by the music. Shows a test card until you choose one.
// @param scale 0.3 2 0.8 Size
// @param warp 0 2 0.6 Warp
// @param split 0 2 0.5 Colour split
// @param echo 0 0.96 0.7 Echo
vec4 im(vec2 p){if(uHasImage>.5)return image(p);float r=max(abs(p.x),abs(p.y));float k=step(r,.7)*max(step(.62,r),step(abs(abs(p.x)-abs(p.y)),.05));return vec4(vec3(k),k);}
vec3 scene(vec2 uv,vec2 p){
 vec2 q=p/(scale*(1.+uBass*.22+uBeat*.05));float s=spec(abs(q.y)*.7+.1);
 q.x+=warp*(s*.16*sin(q.y*9.+uEnergy*2.)+wave(uv.y)*.05*uMid*2.);q.y+=warp*.05*sin(q.x*7.+uEnergy)*uMid*2.;
 vec2 d=q*split*(.01+uHigh*.12);vec4 r=im(q-d),g=im(q),b=im(q+d);
 vec3 c=vec3(r.r*r.a,g.g*g.a,b.b*b.a)*(.75+uLevel*.9);
 vec3 e=texture(uPrev,(uv-.5)*(.985-uBass*.03)+.5).rgb*echo*mix(vec3(1),pal(uTime*.05)*1.5,.25);
 return max(c,e*.97);}
