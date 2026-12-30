// @param grid 8 60 28 Grid
// @param wave_size 0 2 1 Wave
vec3 scene(vec2 uv,vec2 p){float g=floor(grid);vec2 q=p*g*.5;vec2 id=floor(q)+.5;vec2 c=id/(g*.5);float r=length(c);float h=hist(.08+.8*abs(fract(atan(c.y,c.x)/PI+.5)*2.-1.),r*.35);float w=.5+.5*sin(r*7.-uEnergy*2.5);float s=.05+h*.5+wave_size*w*uBass*.35;
 float d=length(fract(q)-.5);return pal(r*.4+h*.5)*smoothstep(s,s-.12,d)*(.25+h*1.8+w*uBass);}
