// A skyline where each tower is one band of the spectrum.
// @param rise 0.2 3 1.4 Height
// @param cruise 0 3 1 Travel
float tower(vec2 id){float h=hash(id);return .12+rise*spec(.04+h*.88)*(.6+.6*hash(id+9.));}
vec3 scene(vec2 uv,vec2 p){vec3 ro=vec3(0,1.7,uEnergy*cruise),rd=normalize(vec3(p.x,p.y-.55,1.6));rd.xz*=rot(sin(uTime*.1)*.25);
 float t=.0;vec3 c=pal(.6)*.09*exp(-abs(rd.y+.05)*6.)*(1.+uBass*3.);vec2 sg=sign(rd.xz),inv=1./max(abs(rd.xz),1e-4);vec2 id=floor(ro.xz);vec2 side=(sg*(id-ro.xz)+sg*.5+.5)*inv;vec2 ax=vec2(0);float glow=0.;
 for(int i=0;i<54;i++){float h=tower(id),nx=min(side.x,side.y);vec2 m=vec2(.14);vec2 lo=(id+m-ro.xz)/rd.xz,hi=(id+1.-m-ro.xz)/rd.xz;vec2 a=min(lo,hi),b=max(lo,hi);float tn=max(max(a.x,a.y),t),tf=min(b.x,b.y);
  if(tn<tf){float yn=ro.y+rd.y*tn;float tt=(h-ro.y)/rd.y;bool top=yn>h&&rd.y<0.&&tt>tn&&tt<tf;
   if(yn<h||top){float th=top?tt:tn;vec3 q=ro+rd*th;float u=a.x>a.y?q.z:q.x;float k=hash(id);vec3 b=pal(k*.7);vec2 w=vec2(fract(u*8.),fract(q.y*9.));float win=step(.25,w.x)*step(.3,w.y)*step(.45,hash(vec2(floor(u*8.),floor(q.y*9.))+id*7.));
    vec3 col=top?b*(.25+h):b*(.03+win*(.25+h*.8)*.9)+b*smoothstep(h-.05,h,q.y)*1.2;return mix(c,col,exp(-th*.085));}}
  t=nx;if(side.x<side.y){side.x+=inv.x;id.x+=sg.x;}else{side.y+=inv.y;id.y+=sg.y;}if(ro.y+rd.y*t<0.||t>40.)break;}
 return c;}
