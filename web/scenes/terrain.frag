// The last four seconds of the spectrum as a landscape, newest at the front.
// @param height 0.1 1.5 0.6 Height
// @param lines 20 90 48 Lines
vec3 scene(vec2 uv,vec2 p){
 vec3 c=pal(.6)*.1*smoothstep(-.2,1.,p.y)*(.5+uBass*2.);float px=2./uRes.y;
 float L=floor(lines);
 for(float i=0.;i<L;i++){float z=i/L;float s=1./(1.+z*2.6);float x=p.x/(s*1.95);if(abs(x)>1.)continue;
  float base=.42-1.32*s;float h=hist(.04+abs(x)*.88,z*.92);float y=base+h*height*s*(1.-.35*abs(x));
  float w=px*(1.4+2.*s);float e=smoothstep(1.,.85,abs(x));
  float l=smoothstep(w,0.,abs(p.y-y));if(p.y<y+w){vec3 k=pal(h*.7+z*.3)*(.45+h*2.6)*(1.-z*.75)*e;return k*max(l,.0)+pal(h*.7+z*.3)*.05*h*e;}}
 return c;}
