// Living labyrinths: every point copies its near neighbours and opposes the far ones, so stripes and spots grow.
// @param size 2 9 4 Pattern size
// @param pace 0.2 2 0.9 Growth
// @param spots 0 1 0.45 Stripes to spots
float at(vec2 u){vec3 c=texture(uPrev,1.-abs(1.-mod(u,2.))).rgb;return clamp(max(c.r,max(c.g,c.b)),0.,1.);}
vec3 scene(vec2 uv,vec2 p){
 vec2 px=vec2(uRes.y/uRes.x,1.)*size*.0021;vec2 u=(uv-.5)*(1.-uBass*.004-uBeat*.004)+.5;float v=at(u),near=v,far=0.;
 for(int i=0;i<8;i++){float a=float(i)*.7854;near+=at(u+vec2(cos(a),sin(a))*px);}near/=9.;
 for(int i=0;i<14;i++){float a=float(i)*.4488+.2;vec2 d=vec2(cos(a),sin(a));far+=at(u+d*px*2.6)+at(u+d.yx*px*3.7);}far/=28.;
 v=mix(v,near,.35)+((near-far)*2.6-(spots-.45)*.05-(near-.5)*.04)*pace*(.35+uLevel*1.6)*min(uDt*60.,2.);
 v+=step(.994,hash(floor(p*34.)+floor(uTime*2.)))*(.02+uHigh*.3)*uDt*20.;
 vec2 b=vec2(hash(vec2(uBeats,3.))*2.-1.,hash(vec2(7.,uBeats))*2.-1.)*vec2(uRes.x/uRes.y,1.)*.85;v=mix(v,.5+.5*sin(length(p-b)*70./size),smoothstep(.34,.1,length(p-b))*smoothstep(.75,1.,uBeat));
 v=clamp(v,0.,1.);vec3 k=pal(length(p)*.35+uTime*.02+v*.25);float m=max(k.r,max(k.g,k.b));k=m>.08?k/m:vec3(1);
 return k*v;}
