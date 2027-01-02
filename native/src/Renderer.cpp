#include "Renderer.h"
#include "BinaryData.h"
using namespace juce::gl;
static constexpr int HIST = 256;
static SceneSource parseScene (const juce::String& file, const juce::String& code) {
    SceneSource s; s.name = file.replaceCharacters ("-_", "  "); s.name = s.name.substring (0, 1).toUpperCase() + s.name.substring (1); s.code = code;
    for (auto& l : juce::StringArray::fromLines (code)) { auto t = juce::StringArray::fromTokens (l.trim(), " \t", ""); t.removeEmptyStrings(); if (t.size() >= 6 && t[0] == "//" && t[1] == "@param") s.params.push_back ({ t[2], t.size() > 6 ? t.joinIntoString (" ", 6) : t[2], t[3].getFloatValue(), t[4].getFloatValue(), t[5].getFloatValue() }); }
    return s;
}
std::vector<SceneSource> loadScenes() {
    std::map<juce::String, juce::String> m; // sorted by file name; a user file replaces a built-in one of the same name
    for (int i = 0; i < BinaryData::namedResourceListSize; ++i) { juce::String f (BinaryData::originalFilenames[i]); if (f.endsWith (".frag")) { int n = 0; auto* d = BinaryData::getNamedResource (BinaryData::namedResourceList[i], n); m[f.dropLastCharacters (5)] = juce::String::fromUTF8 (d, n); } }
    for (auto& f : juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile ("Chladni/scenes").findChildFiles (juce::File::findFiles, false, "*.frag")) m[f.getFileNameWithoutExtension()] = f.loadFileAsString();
    std::vector<SceneSource> v; for (auto& [k, c] : m) v.push_back (parseScene (k, c)); return v;
}
static juce::String jsConst (const juce::String& js, const char* name) { return js.fromFirstOccurrenceOf (juce::String ("const ") + name + " = `", false, false).upToFirstOccurrenceOf ("`;", false, false).replace ("#version 300 es", "#version 150"); }
Renderer::Prog Renderer::compile (const juce::String& frag, juce::String& err) {
    Prog p; auto id = glCreateProgram();
    for (auto [type, src] : { std::pair { (GLenum) GL_VERTEX_SHADER, vert }, std::pair { (GLenum) GL_FRAGMENT_SHADER, frag } }) {
        auto s = glCreateShader (type); auto* c = src.toRawUTF8(); glShaderSource (s, 1, &c, nullptr); glCompileShader (s); GLint ok = 0; glGetShaderiv (s, GL_COMPILE_STATUS, &ok);
        if (! ok) { char log[2048] {}; glGetShaderInfoLog (s, sizeof log - 1, nullptr, log); err = log; glDeleteShader (s); glDeleteProgram (id); return p; } glAttachShader (id, s); glDeleteShader (s);
    }
    glBindFragDataLocation (id, 0, "_o"); glLinkProgram (id); GLint ok = 0; glGetProgramiv (id, GL_LINK_STATUS, &ok); if (! ok) { char log[2048] {}; glGetProgramInfoLog (id, sizeof log - 1, nullptr, log); err = log; glDeleteProgram (id); return p; }
    GLint n = 0; glGetProgramiv (id, GL_ACTIVE_UNIFORMS, &n); for (GLint i = 0; i < n; ++i) { char nm[128] {}; GLint sz; GLenum ty; glGetActiveUniform (id, (GLuint) i, sizeof nm, nullptr, &sz, &ty, nm); p.u[nm] = glGetUniformLocation (id, nm); }
    p.id = id; return p;
}
unsigned Renderer::texture (int wrapT) { GLuint t; glGenTextures (1, &t); glBindTexture (GL_TEXTURE_2D, t); glTexParameteri (GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR); glTexParameteri (GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR); glTexParameteri (GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri (GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, wrapT); return t; }
unsigned Renderer::dataTex (int hh) { auto t = texture (hh > 1 ? GL_REPEAT : GL_CLAMP_TO_EDGE); std::vector<float> z ((size_t) (Analyser::N * hh)); glTexImage2D (GL_TEXTURE_2D, 0, GL_R16F, Analyser::N, hh, 0, GL_RED, GL_FLOAT, z.data()); return t; }
void Renderer::target (Target& t, bool half) { t.tex = texture (GL_CLAMP_TO_EDGE); glTexImage2D (GL_TEXTURE_2D, 0, half ? GL_RGBA16F : GL_RGBA8, w, h, 0, GL_RGBA, half ? GL_HALF_FLOAT : GL_UNSIGNED_BYTE, nullptr); glGenFramebuffers (1, &t.fbo); glBindFramebuffer (GL_FRAMEBUFFER, t.fbo); glFramebufferTexture2D (GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, t.tex, 0); clear (t); }
void Renderer::clear (Target& t) { glBindFramebuffer (GL_FRAMEBUFFER, t.fbo); glDisable (GL_SCISSOR_TEST); glClearColor (0, 0, 0, 1); glClear (GL_COLOR_BUFFER_BIT); }
void Renderer::freeTargets() { for (auto* t : { &cur, &from, &spare, &out }) { if (t->fbo) glDeleteFramebuffers (1, &t->fbo); if (t->tex) glDeleteTextures (1, &t->tex); *t = {}; } }
void Renderer::resize (int nw, int nh) { nw = juce::jlimit (16, 7680, nw); nh = juce::jlimit (16, 4320, nh); if (nw == w && nh == h) return; freeTargets(); w = nw; h = nh; target (cur, true); target (from, true); target (spare, true); target (out, false); mix = 1; }
void Renderer::newOpenGLContextCreated() {
    // Without a graphics driver (Remote Desktop, some virtual machines) Windows hands over OpenGL 1.1, where most calls below do not exist.
    auto* gv = reinterpret_cast<const char*> (glGetString (GL_VERSION)); const juce::String v (gv != nullptr ? gv : "none"); usable = v.getDoubleValue() >= 3.2 && glGenVertexArrays != nullptr && glBindFragDataLocation != nullptr && glBlitFramebuffer != nullptr;
    if (! usable) { const juce::ScopedLock l (lock); error = "Chladni needs OpenGL 3.2, and this computer offers " + v + ". Check the graphics driver."; return; }
    int n = 0; auto* d = BinaryData::getNamedResource ("gfx_js", n); auto js = juce::String::fromUTF8 (d, n); vert = jsConst (js, "VERT"); head = jsConst (js, "HEAD"); tail = jsConst (js, "TAIL"); post = jsConst (js, "POST");
    glGenVertexArrays (1, &vao); glBindVertexArray (vao); specT = dataTex (1); waveT = dataTex (1); histT = dataTex (HIST); imgT = texture (GL_CLAMP_TO_EDGE); const GLuint z = 0; glTexImage2D (GL_TEXTURE_2D, 0, GL_RGBA8, 1, 1, 0, GL_RGBA, GL_UNSIGNED_BYTE, &z);
    juce::String e; postP = compile (head + post, e); w = h = 0; loaded = -1; scene = {}; mix = 1; last = 0; const juce::ScopedLock l (lock); if (e.isNotEmpty()) error = e; imageDirty = image.isValid();
}
void Renderer::openGLContextClosing() { stopNdi(); if (! usable) return; spout.release(); freeTargets(); for (auto* t : { &specT, &waveT, &histT, &imgT }) { glDeleteTextures (1, t); *t = 0; } glDeleteProgram (scene.id); glDeleteProgram (postP.id); glDeleteVertexArrays (1, &vao); scene = {}; postP = {}; }
void Renderer::pass (const Prog& p, unsigned fbo, const std::map<juce::String, float>& f, std::initializer_list<std::pair<const char*, unsigned>> tex) {
    glUseProgram (p.id); glBindFramebuffer (GL_FRAMEBUFFER, fbo); glViewport (0, 0, w, h);
    for (auto& [k, x] : f) if (auto i = p.u.find (k); i != p.u.end()) glUniform1f (i->second, x);
    if (auto i = p.u.find ("uRes"); i != p.u.end()) glUniform2f (i->second, (float) w, (float) h);
    int n = 0; for (auto& [k, t] : tex) if (auto i = p.u.find (k); i != p.u.end()) { glActiveTexture ((GLenum) (GL_TEXTURE0 + n)); glBindTexture (GL_TEXTURE_2D, t); glUniform1i (i->second, n++); }
    glActiveTexture (GL_TEXTURE0); glDrawArrays (GL_TRIANGLES, 0, 3);
}
void Renderer::stopNdi() { ndi.close(); receivers = -1; if (pbo[0]) { glDeleteBuffers (2, pbo); pbo[0] = pbo[1] = 0; } pboFull = false; pboW = pboH = 0; }
// Two buffers: this frame is copied out in the background while the last one, already finished, goes to NDI.
void Renderer::sendNdi (bool on) {
    if (! on) { ndiFailed = false; if (ndi.isOpen()) stopNdi(); return; } if (ndiFailed) return;
    if (! ndi.isOpen()) { juce::String e; if (! ndi.open ("Chladni", e)) { ndiFailed = true; const juce::ScopedLock l (lock); error = e; return; } glGenBuffers (2, pbo); }
    const auto bytes = (GLsizeiptr) w * h * 4; if (w != pboW || h != pboH) { for (auto b : pbo) { glBindBuffer (GL_PIXEL_PACK_BUFFER, b); glBufferData (GL_PIXEL_PACK_BUFFER, bytes, nullptr, GL_STREAM_READ); } pboW = w; pboH = h; pboFull = false; }
    glBindFramebuffer (GL_READ_FRAMEBUFFER, out.fbo); glPixelStorei (GL_PACK_ALIGNMENT, 4); glBindBuffer (GL_PIXEL_PACK_BUFFER, pbo[pboAt]); glReadPixels (0, 0, w, h, GL_BGRA, GL_UNSIGNED_BYTE, nullptr); pboAt ^= 1;
    if (pboFull) { glBindBuffer (GL_PIXEL_PACK_BUFFER, pbo[pboAt]); if (auto* p = (const juce::uint8*) glMapBufferRange (GL_PIXEL_PACK_BUFFER, 0, bytes, GL_MAP_READ_BIT)) { ndi.frame (p, w, h); glUnmapBuffer (GL_PIXEL_PACK_BUFFER); } } pboFull = true;
    glBindBuffer (GL_PIXEL_PACK_BUFFER, 0); receivers = ndi.receivers();
}
void Renderer::renderOpenGL() {
    if (! usable) { glClearColor (0, 0, 0, 1); glClear (GL_COLOR_BUFFER_BIT); return; }
    const auto now = juce::Time::getMillisecondCounterHiRes(); const float dt = last > 0 ? juce::jlimit (.001f, .1f, (float) (now - last) / 1000.f) : .016f; last = now; const auto v = look();
    GLint screen = 0; glGetIntegerv (GL_FRAMEBUFFER_BINDING, &screen); const auto sc = (float) ctx.getRenderingScale(); const int sw = juce::roundToInt (width * sc), sh = juce::roundToInt (height * sc);
    glDisable (GL_BLEND); glDisable (GL_DEPTH_TEST); glDisable (GL_SCISSOR_TEST); glBindVertexArray (vao); glPixelStorei (GL_UNPACK_ALIGNMENT, 4);
    v.output == 1 ? resize (1920, 1080) : v.output == 2 ? resize (3840, 2160) : resize (sw, sh);
    if (scenes.empty() || ! postP.id) return; const int want = juce::jlimit (0, (int) scenes.size() - 1, v.scene);
    if (want != loaded) { auto& s = scenes[(size_t) want]; juce::String u, e; for (auto& p : s.params) u << "uniform float " << p.id << ";\n"; auto p = compile (head + u + "#line 1\n" + s.code + tail, e); loaded = want;
        if (p.id) { if (scene.id) { glDeleteProgram (scene.id); std::swap (from, cur); mix = 0; clear (cur); } scene = p; } else { const juce::ScopedLock l (lock); error = s.name + ": " + e; } }
    if (! scene.id) return;
    const float e0 = an.energy; an.update (ring, dt, v.gain, v.release); if (hits.exchange (0) > 0) an.hit(); time += dt * v.speed; en += (an.energy - e0) * v.speed; mix = std::min (1.f, mix + dt / 1.2f); black += ((v.blackout ? 1.f : 0.f) - black) * std::min (1.f, dt * 14);
    auto up = [] (unsigned t, int y, const float* d) { glBindTexture (GL_TEXTURE_2D, t); glTexSubImage2D (GL_TEXTURE_2D, 0, 0, y, Analyser::N, 1, GL_RED, GL_FLOAT, d); }; up (specT, 0, an.spec.data()); up (waveT, 0, an.wave.data()); up (histT, row, an.spec.data()); const float hd = ((float) row + .5f) / HIST; row = (row + 1) % HIST;
    { const juce::ScopedLock l (lock); if (std::exchange (imageDirty, false)) { has = image.isValid() ? 1.f : 0.f; if (image.isValid()) { const int iw = image.getWidth(), ih = image.getHeight(); std::vector<juce::uint8> px ((size_t) (iw * ih * 4)); const juce::Image::BitmapData bd (image, juce::Image::BitmapData::readOnly); auto* o = px.data(); for (int y = 0; y < ih; ++y) for (int x = 0; x < iw; ++x) { auto c = bd.getPixelColour (x, y); *o++ = c.getRed(); *o++ = c.getGreen(); *o++ = c.getBlue(); *o++ = c.getAlpha(); } glBindTexture (GL_TEXTURE_2D, imgT); glTexImage2D (GL_TEXTURE_2D, 0, GL_RGBA8, iw, ih, 0, GL_RGBA, GL_UNSIGNED_BYTE, px.data()); aspect = (float) iw / (float) ih; } } }
    std::map<juce::String, float> f { { "uTime", time }, { "uDt", dt }, { "uEnergy", en }, { "uBass", an.bass }, { "uMid", an.mid }, { "uHigh", an.high }, { "uLevel", an.level }, { "uBeat", an.beat }, { "uBeats", (float) an.beats }, { "uHue", v.hue }, { "uSpread", v.spread }, { "uHead", hd }, { "uImageAspect", aspect }, { "uHasImage", has }, { "uMix", mix * mix * (3 - 2 * mix) }, { "uSym", v.sym }, { "uPunch", v.punch }, { "uFlash", v.flash }, { "uBright", v.bright * (1 - black) } };
    auto& ps = scenes[(size_t) loaded].params; for (size_t i = 0; i < ps.size(); ++i) { const float k = i < 4 ? v.p[i] : .5f; auto& p = ps[i]; f[p.id] = k < .5f ? p.lo + (p.def - p.lo) * k * 2 : p.def + (p.hi - p.def) * (k * 2 - 1); }
    pass (scene, spare.fbo, f, { { "uSpec", specT }, { "uWave", waveT }, { "uHist", histT }, { "uPrev", cur.tex }, { "uImage", imgT } }); std::swap (cur, spare);
    pass (postP, out.fbo, f, { { "uA", cur.tex }, { "uB", from.tex } });
    sendNdi (v.ndi);
    if (v.spout) spout.send (out.fbo, (unsigned) w, (unsigned) h); else spout.release();
    const float s = std::min ((float) sw / (float) w, (float) sh / (float) h); const int bw = juce::roundToInt ((float) w * s), bh = juce::roundToInt ((float) h * s), bx = (sw - bw) / 2, by = (sh - bh) / 2;
    glBindFramebuffer (GL_DRAW_FRAMEBUFFER, (GLuint) screen); glViewport (0, 0, sw, sh); glClearColor (0, 0, 0, 1); glClear (GL_COLOR_BUFFER_BIT); glBindFramebuffer (GL_READ_FRAMEBUFFER, out.fbo); glBlitFramebuffer (0, 0, w, h, bx, by, bx + bw, by + bh, GL_COLOR_BUFFER_BIT, GL_LINEAR); glBindFramebuffer (GL_FRAMEBUFFER, (GLuint) screen); glBindVertexArray (0); glUseProgram (0); ++frames;
}
