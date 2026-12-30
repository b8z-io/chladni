// @param dots 20 140 64 Dots
// @param colour 0 1 0.6 Own colour
// @param scale 0.3 2 1 Size
vec4 im(vec2 p){if(uHasImage>.5)return image(p);return vec4(vec3(.5+.5*sin(p.x*5.+uEnergy)*sin(p.y*5.)),step(max(abs(p.x),abs(p.y)),.8));}
vec3 scene(vec2 uv,vec2 p){mat2 r=rot(.35);vec2 q=r*p*dots*.5;vec2 id=floor(q)+.5;vec2 c=id/(dots*.5)*r;c+=normalize(c+1e-4)*sin(length(c)*9.-uEnergy*4.)*uBass*.03;vec4 t=im(c/scale);float l=dot(t.rgb,vec3(.3,.6,.1))*t.a;float s=spec(.05+.85*fract(length(c)*.6));float R=sqrt(l)*(.4+s*.4);return mix(pal(l*.8+length(c)*.2),t.rgb*1.3,colour)*smoothstep(R,R-.12,length(q-id))*step(.02,l);}
