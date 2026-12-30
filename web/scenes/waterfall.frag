// Spectrogram: low notes left, high notes right, newest at the bottom.
// @param contrast 0.5 3 1.3 Contrast
// @param seconds 0.1 1 0.8 History
vec3 scene(vec2 uv,vec2 p){float h=pow(hist(.01+uv.x*.98,uv.y*seconds),contrast);vec3 c=mix(pal(.55)*.25,pal(.1),smoothstep(.1,.6,h))*h*2.+smoothstep(.75,1.,h)*.6;float l=spec(.01+uv.x*.98);return c+pal(.1)*smoothstep(3./uRes.y,0.,abs(uv.y-l*.16))*.8;}
