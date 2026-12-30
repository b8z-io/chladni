// @param trail 0.8 0.995 0.975 Trail length
// @param swirl 0 3 1.2 Swirl
vec3 scene(vec2 uv,vec2 p){
 float asp=uRes.x/uRes.y;float a=fbm(p*1.6+uTime*.12)*12.566+uEnergy*.15;
 vec2 flow=vec2(cos(a),sin(a))*swirl*.0035*(.4+uLevel*3.);vec2 q=uv-flow/vec2(asp,1.)-(uv-.5)*(.004+uBass*.012);
 vec3 c=texture(uPrev,q).rgb*trail;
 for(int i=0;i<6;i++){float f=float(i),s=spec(.08+f*.15);float t=uEnergy*(.35+f*.05)+f*1.047;
  vec2 e=vec2(cos(t)*(.35+.35*sin(f*1.7+uTime*.2))*asp*.7,sin(t*1.13)*(.65));float d=length(p-e);
  c+=pal(f*.17+uTime*.02)*smoothstep(.07+s*.3,0.,d)*(s+.06)*.4;}
 return min(c,vec3(4));}
