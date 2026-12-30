// A slow flight over a sea of cloud. Made for quiet music; it never flashes.
// @param cover 0 1 0.5 Cloud cover
// @param sun 0 1 0.35 Sun height
float n3(vec3 q){float i=floor(q.z),f=fract(q.z);f=f*f*(3.-2.*f);return mix(noise(q.xy+i*37.3),noise(q.xy+i*37.3+37.3),f);}
float den(vec3 q){vec3 r=vec3(q.x,q.z,q.y*1.4)*.55;float s=n3(r)*.56+n3(r*2.1+3.)*.28+n3(r*4.4+9.)*.16;return clamp((s-.62+cover*.3-q.y*.34+uBass*.05)*3.2,0.,1.);}
float lite(vec3 q){vec3 r=vec3(q.x,q.z,q.y*1.4)*.55;return clamp((n3(r)*.66+.17-.62+cover*.3-q.y*.34+uBass*.05)*3.2,0.,1.);}
vec3 scene(vec2 uv,vec2 p){
 float t=uTime*.45+uEnergy*.12;vec3 o=vec3(sin(t*.13)*2.,1.75,t),d=normalize(vec3(p.x+sin(uTime*.07)*.12,p.y*.9-.28,1.7));
 vec3 l=normalize(vec3(.35,.06+sun*.7,1.));float g=max(dot(d,l),0.);
 vec3 lo=pal(.06),hi=pal(.45),sky=mix(lo*.75+.12,hi*.22,smoothstep(-.05,.6,d.y));sky+=(lo*.6+.4)*(pow(g,400.)*3.+pow(g,24.)*.45+pow(g,4.)*.16)*(.8+uLevel*.4);
 vec3 c=vec3(0);float a=0.;
 if(d.y<-.005){float s=max(0.,(o.y-1.1)/-d.y),e=min((o.y+1.)/-d.y,34.),h=(e-s)/22.;s+=h*hash(gl_FragCoord.xy);
  if(h>0.)for(int i=0;i<22;i++){vec3 q=o+d*s;float k=den(q);
   if(k>.01){float lit=clamp((k-lite(q+l*.4))*1.3+.35,0.,1.);vec3 x=mix(hi*.16+.03,lo*.7+.42,lit)*(.75+.5*smoothstep(-.8,1.,q.y));x=mix(x,sky,1.-exp(-s*.055));float w=(1.-a)*(1.-exp(-k*h*3.4));c+=x*w;a+=w;if(a>.96)break;}
   s+=h;}}
 return c+sky*(1.-a);}
