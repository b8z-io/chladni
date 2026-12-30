// @param cells 2 14 6 Cells
// @param edge 0.01 0.3 0.07 Edge
vec3 scene(vec2 uv,vec2 p){p*=cells*.5*(1.-uBass*.1);vec2 i=floor(p),f=fract(p);float d1=9.,d2=9.;vec2 id=vec2(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 k=i+g;vec2 o=.5+.42*sin(uEnergy*.6+6.28*vec2(hash(k),hash(k+17.3)));float d=length(g+o-f);if(d<d1){d2=d1;d1=d;id=k;}else if(d<d2)d2=d;}
 float h=hash(id+3.7),s=spec(.06+h*.86);float e=smoothstep(edge,0.,d2-d1);
 return pal(h*.8)*(s*s*2.6+.09)*(1.-d1*.7)+pal(.2)*e*(.12+uMid*1.2);}
