// @param twist -3 3 0.8 Twist
// @param ribs 2 24 10 Ribs
vec3 scene(vec2 uv,vec2 p){
 p+=vec2(sin(uTime*.4),cos(uTime*.31))*.22;float r=length(p)+.001,a=atan(p.y,p.x);
 float z=.55/r,d=z+uEnergy*.9;float an=a/6.2832+twist*z*.06;
 float side=abs(fract(an*2.)*2.-1.);float s=hist(side*.85+.05,min(z*.09,.95));
 float rib=pow(.5+.5*cos(d*ribs*.7),12.);float st=pow(.5+.5*cos(an*6.2832*12.),18.);
 vec3 c=pal(d*.06+side*.3)*(s*1.5+rib*(.12+uMid*.8)+st*(.1+uHigh*1.3));
 c*=smoothstep(.0,.55,r);return c+pal(.2)*exp(-r*9.)*(.3+uBass*2.4);}
