// @param tiles 4 40 16 Tiles
// @param lift 0 2 1 Lift
// @param scale 0.3 2 0.9 Size
vec4 im(vec2 p){if(uHasImage>.5)return image(p);float r=length(p);return vec4(vec3(1),smoothstep(.72,.7,r)*smoothstep(.4,.42,r));}
vec3 scene(vec2 uv,vec2 p){float n=floor(tiles)*.5;vec2 q=p/scale*n;vec2 id=floor(q);float h=hash(id),s=spec(.05+h*.87);vec2 f=fract(q)-.5;float k=1.+lift*s*.8;f=rot(lift*s*(h-.5)*3.)*f*k;float m=step(max(abs(f.x),abs(f.y)),.47);vec4 c=im((id+.5+f/k*.98)/n);
 return c.rgb*c.a*m*(.6+s*1.9)+pal(h)*c.a*m*s*s*.6;}
