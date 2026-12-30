// @param beams 2 24 12 Beams
// @param haze 0 2 0.8 Haze
vec3 scene(vec2 uv,vec2 p){vec3 c=vec3(0);float n=floor(beams);float hz=.35+haze*fbm(p*2.5+vec2(uTime*.2,-uTime*.1));
 for(float i=0.;i<n;i++){float f=i/n;float s=spec(.06+f*.85);vec2 o=vec2((mod(i,2.)*2.-1.)*1.5,-1.05);float sw=(f-.5)*2.2+sin(uEnergy*.5+floor(uBeats/4.)*1.7+i*.6)*.6;vec2 d=normalize(vec2(-o.x*.55+sw,1.5));vec2 q=p-o;float al=dot(q,d),ac=abs(dot(q,vec2(-d.y,d.x)));
  if(al>0.)c+=pal(f*.8+.1)*(smoothstep(.006,.0,ac)+.0045/(ac+.012))*(.06+s)*hz*2.4*exp(-al*.18);}
 return c+pal(.5)*.05*hz*uBass*smoothstep(1.,-1.,p.y);}
