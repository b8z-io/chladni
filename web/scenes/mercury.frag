// @param flow 0.3 3 1 Flow
// @param gloss 4 60 24 Gloss
float M(vec2 p){vec2 q=vec2(fbm(p+uEnergy*.12),fbm(p+4.2-uEnergy*.1));return fbm(p+q*flow*2.+uTime*.05)+spec(.1+.8*q.x)*.16+uBass*.12*q.y;}
vec3 scene(vec2 uv,vec2 p){p*=1.3;vec2 e=vec2(.012,0);float h=M(p);vec3 n=normalize(vec3(M(p+e.xy)-h,M(p+e.yx)-h,.016));vec3 l=normalize(vec3(sin(uTime*.3)*.8,.7,.6));
 float sp=pow(max(0.,dot(reflect(vec3(0,0,-1),n),l)),gloss);float band=smoothstep(.3,1.,sin(n.y*6.+n.x*3.));return pal(h*1.2+n.x*.25)*(.05+band*.38*(.5+uLevel))+sp*(1.1+uHigh*2.)*mix(vec3(1),pal(.1),.3);}
