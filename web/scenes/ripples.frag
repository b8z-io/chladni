// Each moment of sound travels outward, like rain on a pond.
// @param reach 0.3 1.5 0.8 Reach
// @param relief 0.2 3 1.2 Relief
float H(vec2 p){float r=length(p);return hist(.12+.1*sin(atan(p.y,p.x)*3.+uTime*.2),r*.45/reach)+.6*hist(.45,r*.45/reach);}
vec3 scene(vec2 uv,vec2 p){vec2 e=vec2(.012,0);float h=H(p);vec3 n=normalize(vec3(H(p-e.xy)-h,H(p-e.yx)-h,.05/relief));float r=length(p);
 float k=pow(max(0.,dot(n,normalize(vec3(.5,.6,.7)))),14.);vec3 c=pal(r*.35+h*.3)*(.04+h*.55)+pal(.6+n.x*.2)*k*.65;return c*smoothstep(2.2,.3,r);}
