// @param lines 10 120 48 Lines
// @param drift 0 1 0.35 Drift
vec3 scene(vec2 uv,vec2 p){vec2 o=vec2(cos(uEnergy*.3),sin(uEnergy*.41))*drift*(.4+uBass*.6);float a=length(p-o),b=length(p+o);float A=.5+.5*sin(a*lines*(1.+uMid*.05)-uEnergy*3.),B=.5+.5*sin(b*lines+uEnergy*2.);float k=smoothstep(.35,.65,A)*smoothstep(.35,.65,B);
 return pal(a*.4+b*.25)*(k*(.35+uLevel*1.5)+smoothstep(.95,1.,A*B)*uHigh*2.);}
