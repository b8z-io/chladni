// An endless flight through folded stone chambers.
// @param twist 0 1 0.35 Twist
// @param carve 0.6 1.6 1.05 Carving
float tr;
float map(vec3 q){q.xy*=rot(q.z*.12*twist);float hole=.62-length(q.xy);q.z=mod(q.z,5.)-2.5;float s=1.;tr=9.;
 for(int i=0;i<6;i++){q=abs(q)-vec3(1.15,1.3,.9)*carve;if(q.x<q.y)q.xy=q.yx;if(q.x<q.z)q.xz=q.zx;q.xy*=rot(.38);q=q*1.55-vec3(.35,.12,.2);s*=1.55;tr=min(tr,length(q)*.32);}
 return max((max(abs(q.x)-1.3,max(abs(q.y)-1.1,abs(q.z)-1.5)))/s,hole);}
vec3 scene(vec2 uv,vec2 p){
 float go=uTime*.55+uEnergy*.55;vec3 o=vec3(0,0,go),d=normalize(vec3(p,1.25-uBeat*.08));d.xy*=rot(sin(uTime*.08)*.6);d.xz*=rot(sin(uTime*.11)*.16);
 float t=.05,n=0.,h=1.;for(int i=0;i<84;i++){h=map(o+d*t);if(h<.0015*t||t>14.)break;t+=h*.8;n+=1.;}
 vec3 fog=pal(.62)*(.05+uBass*.16),c=fog;
 if(t<14.){vec3 q=o+d*t;float T=(map(q),tr);vec2 e=vec2(1,-1)*.002;vec3 N=normalize(e.xyy*map(q+e.xyy)+e.yyx*map(q+e.yyx)+e.yxy*map(q+e.yxy)+e.xxx*map(q+e.xxx));
  float D=max(dot(N,-d),0.),band=spec(.08+.8*fract(q.z*.1));float ao=1.-n/110.;
  c=pal(T*.7+q.z*.02)*(.1+D*1.15)*ao/(1.+t*t*.035);c+=pal(T+.4)*smoothstep(.34,.04,T)*(.15+band*2.2);c+=pow(D,24.)*.25;c=mix(fog,c,exp(-t*.17));}
 return c+pal(.3)*pow(n/84.,3.)*(.15+uHigh*.8);}
