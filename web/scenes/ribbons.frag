// @param strands 3 40 22 Strands
// @param reach 0.05 0.8 0.35 Reach
vec3 scene(vec2 uv,vec2 p){vec3 c=vec3(0);float n=floor(strands);float env=pow(sin(uv.x*PI),1.5);
 for(float i=0.;i<n;i++){float f=i/n;float y=env*reach*1.8*(wave(fract(uv.x*.5+f*.3))*(1.-f)*1.3+sin(uv.x*5.+f*4.+uEnergy*.8)*(f-.3)*(.5+uMid*2.)+(spec(.05+uv.x*.9)*(f-.5)*1.4));float d=abs(p.y-y);c+=pal(f*.6+uv.x*.2)*(.0032/(d+.003))*(.55+uLevel*1.6);}
 return c*(9./(n+4.))*.8*(.15+env);}
