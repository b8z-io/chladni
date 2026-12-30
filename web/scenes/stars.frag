// @param density 0.05 0.6 0.25 Density
// @param streak 1 12 4 Streak
vec3 scene(vec2 uv,vec2 p){
 vec3 c=pal(.6)*fbm(p*1.5+uTime*.05)*.1*(.3+uBass*3.);p*=rot(uTime*.04);
 for(float i=0.;i<9.;i++){float z=fract(i/9.+uEnergy*.09);vec2 q=p*mix(14.,.6,z);vec2 id=floor(q);vec2 f=fract(q)-.5;float h=hash(id+i*31.7);
  if(h<density){vec2 o=(vec2(hash(id+3.1+i),hash(id+8.7+i))-.5)*.6;vec2 d=f-o;vec2 dir=normalize(p+1e-4);float al=dot(d,dir),ac=dot(d,vec2(-dir.y,dir.x));
   float s=spec(.05+h/density*.88);float k=exp(-abs(ac)*28.-abs(al)*28./(1.+streak*z*(.3+uBass*2.)));c+=pal(h*3.)*k*(.6+s*5.)*smoothstep(0.,.25,z)*smoothstep(1.,.8,z);}}
 return c;}
