// @param glow 0.2 3 1 Glow
// @param bars 16 128 64 Bars
vec3 scene(vec2 uv,vec2 p){
 float n=floor(bars),x=uv.x*n,b=(floor(x)+.5)/n;float h=spec(b)*.42;
 float m=step(.12,fract(x))*step(fract(x),.88);vec3 c=pal(b*.6)*m*step(uv.y,h+.004)*(.2+uv.y*1.9);
 float w=.68+wave(uv.x)*.2;float dx=.0015;float sl=(wave(uv.x+dx)-wave(uv.x-dx))*.2/(2.*dx*uRes.x/uRes.y);
 float d=abs(uv.y-w)/sqrt(1.+sl*sl);c+=pal(.1+uv.x*.3)*(smoothstep(.0035,.001,d)+glow*.0035/(d+.008));
 return c;}
