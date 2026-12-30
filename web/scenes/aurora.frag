// @param curtains 1 6 4 Curtains
// @param sway 0 2 0.8 Sway
vec3 scene(vec2 uv,vec2 p){vec3 c=vec3(.004,.008,.018)*(1.+uv.y);float n=floor(curtains+.5);
 for(float i=0.;i<n;i++){float x=uv.x*2.+i*.37;float w=fbm(vec2(x*1.4+i*5.,uEnergy*.18+i))*sway;float base=.18+i*.07+(w-.4)*.5;float s=spec(fract(uv.x*.8+i*.17+w*.12)*.85+.06);
  float y=uv.y-base;float fold=.35+.65*noise(vec2(x*22.+w*18.,uTime*.6+i));float b=smoothstep(0.,.02,y)*exp(-y*(5.5-s*4.));c+=pal(y*.9+i*.12+.25)*b*fold*(.18+s*1.7)/sqrt(n)*1.4;}
 float st=step(.9975,hash(floor(uv*uRes/3.)));return c+st*.3*uv.y*(.5+uHigh*3.);}
