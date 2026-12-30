// Slow paint for quiet music.
// @param softness 0.5 3 1.2 Scale
// @param wash 0 1 0.5 Wash
vec3 scene(vec2 uv,vec2 p){p*=softness;vec2 a=vec2(fbm(p+uTime*.05),fbm(p+3.1-uTime*.04));vec2 b=vec2(fbm(p+a*2.+uEnergy*.07),fbm(p+a*2.4+7.));float f=fbm(p+b*2.2);vec3 c=pal(f*1.1+a.x*.4)*f*f*(1.1+uLevel*2.2);c+=pal(b.y+.35)*pow(b.x,4.)*(1.+uBass*5.);vec3 o=texture(uPrev,uv).rgb;return mix(c,o,.25+wash*.65);}
