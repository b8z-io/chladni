// Folded space: a fractal that opens with the bass.
// @param open 0.5 1.6 1 Openness
// @param depth 4 11 8 Depth
vec3 scene(vec2 uv,vec2 p){vec3 c=vec3(0);p*=1.15;vec2 q=p;float sc=1.,m=9.;float n=floor(depth);float a=.6+uTime*.06+uBass*.12;
 for(float i=0.;i<n;i++){q=abs(q)-vec2(.62,.4)*open*(1.+.1*sin(uEnergy*.4+i));q=rot(a+i*.12)*q;float s=spec(.06+i/n*.86);q*=1.32;sc*=1.32;float d=abs(q.x)/sc;m=min(m,length(q)/sc);c+=pal(i*.11+length(p)*.25)*(.0016+s*.0055)/(d+.0035);}
 return c*.55+pal(.7)*exp(-m*20.)*uMid;}
