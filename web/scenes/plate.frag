// Sand settling on a vibrating plate: the pitch content picks the pattern.
// @param complexity 1 10 4 Complexity
// @param line 0.02 0.4 0.12 Line width
float mode(vec2 p,float n,float m){return cos(n*PI*p.x)*cos(m*PI*p.y)-cos(m*PI*p.x)*cos(n*PI*p.y);}
vec3 scene(vec2 uv,vec2 p){
 p=rot(uTime*.05)*p*.62;float v=0.,w=0.;
 for(int i=0;i<6;i++){float f=float(i);float a=spec(.12+f*.14)+.08;float n=1.+f*complexity*.32,m=n+1.+mod(f*2.,3.)+complexity*.35;v+=a*mode(p,n,m+.3*sin(uEnergy*.3+f));w+=a;}
 v/=w;float l=smoothstep(line,0.,abs(v));float grain=.55+.9*hash(floor(gl_FragCoord.xy/1.5)+floor(uTime*24.));
 vec3 c=pal(.12+length(p)*.35)*l*grain*(.5+uLevel*1.8);c+=pal(.55+v*.3)*.13*abs(v)*(.4+uBass*3.);
 return c;}
