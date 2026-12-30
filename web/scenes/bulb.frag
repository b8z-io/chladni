// A Mandelbulb: the 3D cousin of the Mandelbrot set. Its power drifts with the music, so the surface keeps regrowing.
// @param power 3 12 7 Power
// @param near 0 1 0.35 Closeness
float P;
vec2 map(vec3 q){vec3 z=q;float r=length(z),d=1.,m=9.;for(int i=0;i<6;i++){r=length(z);if(r>2.)break;m=min(m,r);float th=acos(clamp(z.z/max(r,1e-5),-1.,1.))*P,ph=atan(z.y,z.x)*P;d=pow(r,P-1.)*P*d+1.;z=pow(r,P)*vec3(sin(th)*cos(ph),sin(th)*sin(ph),cos(th))+q;}
 return vec2(.5*log(max(r,1e-5))*r/d,m);}
vec3 scene(vec2 uv,vec2 p){
 P=power+sin(uEnergy*.16)*1.3+uBass*.35;float R=2.85-near*1.15-uBass*.08;vec3 o=vec3(0,0,-R),d=normalize(vec3(p,1.75));
 mat2 a=rot(uEnergy*.09+uTime*.05),b=rot(.55*sin(uTime*.09));o.yz=b*o.yz;d.yz=b*d.yz;o.xz=a*o.xz;d.xz=a*d.xz;
 float t=max(0.,R-1.35),k=0.,n=0.;vec2 h=vec2(1,1);for(int i=0;i<72;i++){h=map(o+d*t);if(h.x<.0012*t||t>5.)break;t+=h.x*.9;n+=1.;}
 float r2=length(p);vec3 c=pal(.6)*.07*(.4+uLevel)*exp(-r2*1.1)+pal(.2)*pow(n/72.,2.)*(.35+uHigh*1.2);
 if(t<5.){vec3 q=o+d*t;vec2 e=vec2(1,-1)*.0016;vec3 N=normalize(e.xyy*map(q+e.xyy).x+e.yyx*map(q+e.yyx).x+e.yxy*map(q+e.yxy).x+e.xxx*map(q+e.xxx).x);
  vec3 l=normalize(vec3(-.5,.8,-.6));l.yz=b*l.yz;l.xz=a*l.xz;float D=max(dot(N,l),0.),F=pow(1.-max(dot(N,-d),0.),3.),S=pow(max(dot(reflect(d,N),l),0.),28.);float ao=1.-n/90.;
  c=pal(h.y*1.1+.05)*(D*1.15+.13)*ao+pal(h.y+.5)*F*(.35+uMid*1.5)+S*(.35+uHigh*1.4)+pal(.9)*smoothstep(.62,.2,h.y)*uBass*.9;}
 return c;}
