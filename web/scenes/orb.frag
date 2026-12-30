// @param spikes 0 1.5 0.6 Displacement
// @param detail 1 8 3 Detail
float orb(vec3 q){float r=length(q);vec3 n=q/max(r,.001);
 float band=.5+.5*n.y; float x=.08+band*.8;float s=(spec(x-.05)+spec(x-.025)+spec(x)+spec(x+.025)+spec(x+.05))*.2;
 float f=sin(n.x*detail*2.+uEnergy)*sin(n.y*detail*2.3-uEnergy*.7)*sin(n.z*detail*2.+uTime*.3);
 return r-.75-uBass*.22-spikes*f*(.1+s*.55);}
vec3 scene(vec2 uv,vec2 p){
 vec3 ro=vec3(0,0,-3.),rd=normalize(vec3(p,1.9));mat2 a=rot(uTime*.2),b=rot(sin(uTime*.13)*.5);
 float t=1.2,near=9.;vec3 q=ro;bool hit=false;
 for(int i=0;i<80;i++){q=ro+rd*t;q.xz*=a;q.xy*=b;float d=orb(q);near=min(near,d);if(d<.002){hit=true;break;}t+=d*.45;if(t>5.)break;}
 vec3 c=pal(length(p)*.3)*exp(-near*7.)*(.15+uLevel*.6);
 c+=pal(.5)*pow(max(0.,1.-length(p)*.5),3.)*uBass*.12;
 if(hit){vec2 e=vec2(.004,0);vec3 n=normalize(vec3(orb(q+e.xyy)-orb(q-e.xyy),orb(q+e.yxy)-orb(q-e.yxy),orb(q+e.yyx)-orb(q-e.yyx)));
  vec3 v=rd;v.xz*=a;v.xy*=b;float fr=pow(1.-max(0.,dot(n,-v)),2.5);
  float k=max(0.,dot(n,normalize(vec3(.6,.8,-.5))));vec3 r=reflect(v,n);
  c=pal(length(q)*1.1+.1)*(.06+k*.55)+pal(r.y*.4+.6)*fr*1.6+pow(max(0.,r.y),24.)*1.2;}
 return c;}
