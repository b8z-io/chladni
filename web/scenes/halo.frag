// @param size 0.2 0.9 0.5 Size
// @param rays 16 160 90 Rays
vec3 scene(vec2 uv,vec2 p){
 float r=length(p),a=atan(p.x,p.y)/PI;float x=abs(a);float n=floor(rays);float b=(floor(x*n)+.5)/n;
 float R=size*(1.+uBass*.18),s=spec(.05+b*.85);float g=abs(fract(x*n)-.5);float w=smoothstep(.36,.26,g);
 float bar=w*smoothstep(R,R+.005,r)*smoothstep(R+.02+s*.75,R+.015+s*.7,r);
 vec3 c=pal(b*.7+uTime*.02)*bar*(.5+1.4*(r-R)/(s*.7+.02));
 c+=pal(.1)*.006/(abs(r-R+.02+wave(x)*.05)+.004)*(.4+uLevel);
 vec2 q=(uv-.5)*(.975-uBass*.02)+.5;c+=texture(uPrev,q).rgb*.62*step(R,r);return min(c,vec3(5));}
