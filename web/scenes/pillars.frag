// @param columns 6 64 24 Columns
// @param blocks 6 50 22 Blocks
vec3 scene(vec2 uv,vec2 p){float n=floor(columns),m=floor(blocks);float x=abs(uv.x*2.-1.);vec2 g=vec2(x*n,abs(uv.y*2.-1.)*m);vec2 id=floor(g),f=fract(g);float s=spec(.04+(id.x+.5)/n*.9);float pk=0.;for(float i=0.;i<8.;i++)pk=max(pk,hist(.04+(id.x+.5)/n*.9,i*.012)-i*.05);
 float on=step(id.y+.5,s*m*.95);float cap=1.-step(.6,abs(id.y-floor(pk*m*.95)));vec2 b=smoothstep(vec2(.5),vec2(.4),abs(f-.5));return pal(id.y/m*.7+x*.2)*b.x*b.y*(.035+on*(.45+id.y/m*1.4)+cap*step(.03,pk)*1.1);}
