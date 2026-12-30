// Turns your camera, video, photo or logo into liquid metal.
// @param scale 0.3 2.5 1 Size
// @param relief 0.2 3 1.2 Relief
// @param ripple 0 2 0.6 Ripple
// @param keep 0 1 0.15 Original picture
vec4 im(vec2 p){if(uHasImage>.5)return image(p);float r=length(p);float k=smoothstep(.62,.58,r)*(.55+.45*sin(r*26.-uEnergy*2.));return vec4(vec3(k),smoothstep(.64,.6,r));}
float H(vec2 q){float s=0.;for(int i=0;i<6;i++){float a=float(i)*1.0472;vec4 c=im(q+vec2(cos(a),sin(a))*.012);s+=dot(c.rgb,vec3(.3,.59,.11))*c.a;}return s/6.+(noise(q*4.+uTime*.4)*.1+wave(.5+q.x*.3)*.05*uMid)*ripple;}
vec3 scene(vec2 uv,vec2 p){vec2 q=p/(scale*(1.+uBass*.07+uBeat*.03));q+=ripple*.03*vec2(sin(q.y*7.+uEnergy*1.6),cos(q.x*6.-uEnergy*1.3))*(.25+uBass*1.6);
 vec2 e=vec2(.012,0);vec3 n=normalize(vec3(H(q-e)-H(q+e),H(q-e.yx)-H(q+e.yx),.075/relief));vec3 r=reflect(vec3(0,0,-1),n);float h=H(q);
 float sky=smoothstep(-.35,.9,r.y+.25*sin(r.x*5.+uEnergy*.5));vec3 c=mix(pal(.62+h*.3)*.1,pal(.08+r.x*.18)*.75+.22,sky);c+=pow(max(dot(r,normalize(vec3(.4,.7,.65))),0.),26.)*(1.+uHigh*2.5);c+=smoothstep(.06,0.,abs(r.y+.12))*.25;
 vec4 s=im(q);return mix(c,s.rgb,keep)*s.a*(.7+uLevel*.7);}
