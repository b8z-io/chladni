// @param petals 3 16 7 Petals
// @param layers 2 12 8 Layers
vec3 scene(vec2 uv,vec2 p){vec3 c=vec3(0);float r=length(p),a=atan(p.y,p.x),n=floor(petals),L=floor(layers);
 for(float i=0.;i<L;i++){float f=i/L;float s=spec(.06+f*.84);float R=(.18+f*.75)*(.75+s*.5+uBass*.12);float k=abs(cos(a*n*.5+i*.45+uTime*(.15+f*.1)*(mod(i,2.)*2.-1.)));float edge=R*(.45+.55*pow(k,.6));float d=r-edge;
  c+=pal(f*.75+.05)*(smoothstep(.008,0.,abs(d))*(.5+s*1.6)+smoothstep(0.,-.35,d)*smoothstep(-.5,0.,d)*s*.35);}
 return c;}
