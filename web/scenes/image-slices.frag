// @param slices 4 90 34 Slices
// @param shift 0 2 0.8 Shift
// @param scale 0.3 2 0.9 Size
vec4 im(vec2 p){if(uHasImage>.5)return image(p);float r=length(p);return vec4(vec3(1),step(r,.7)*step(.5,fract(r*6.)));}
vec3 scene(vec2 uv,vec2 p){vec2 q=p/scale;float n=floor(slices);float id=floor((q.y*.5+.5)*n);float s=hist(.06+.86*hash(vec2(id,2.)),abs(q.x)*.05);float d=(hash(vec2(id,floor(uBeats/2.)))-.5)*2.*shift*s*.9;vec4 a=im(q+vec2(d*1.08,0)),b=im(q+vec2(d,0)),c=im(q+vec2(d*.92,0));vec3 o=vec3(a.r*a.a,b.g*b.a,c.b*c.a);return o*(.75+s)+pal(id/n)*b.a*s*.35;}
