// Your image, video or 3D model, left mostly alone. Good for models.
// @param scale 0.3 2 1 Size
// @param aura 0 2 0.7 Glow
// @param backdrop 0 1 0.35 Backdrop
vec4 im(vec2 p){if(uHasImage>.5)return image(p);float r=length(p);return vec4(vec3(1),smoothstep(.02,0.,abs(r-.6)));}
vec3 scene(vec2 uv,vec2 p){vec2 q=p/(scale*(1.+uBass*.06));vec4 c=im(q);vec3 g=vec3(0);for(float i=0.;i<16.;i++){float a=i*2.399,r=.02+.012*i;vec4 s=im(q+vec2(cos(a),sin(a))*r);g+=s.rgb*s.a;}
 float r=length(p);vec3 b=backdrop*pal(.55+r*.2)*(.05+.35*hist(.15+.5*abs(uv.x-.5),r*.3))*smoothstep(2.,.2,r);return mix(b,c.rgb,c.a)+g/16.*aura*(.25+uLevel*1.3)*(1.-c.a*.6);}
