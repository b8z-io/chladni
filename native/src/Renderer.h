#pragma once
#include <juce_opengl/juce_opengl.h>
#include "Analyser.h"
#include "SpoutOut.h"
#include "NdiOut.h"
struct SceneParam { juce::String id, label; float lo, hi, def; };
struct SceneSource { juce::String name, code; std::vector<SceneParam> params; };
std::vector<SceneSource> loadScenes(); // built in, plus Documents/Chladni/scenes
struct Look { float gain = 1, release = .5f, speed = 1, hue = .02f, spread = .6f, bright = 1, sym = 1, punch = .3f, flash = .2f; std::array<float, 4> p { .5f, .5f, .5f, .5f }; int scene = 0, output = 0; bool spout = false, ndi = false, blackout = false; };
class Renderer : public juce::OpenGLRenderer {
public:
    Renderer (juce::OpenGLContext& c, const AudioRing& r, const std::vector<SceneSource>& s, std::function<Look()> l) : ctx (c), ring (r), scenes (s), look (std::move (l)) {}
    void newOpenGLContextCreated() override; void renderOpenGL() override; void openGLContextClosing() override;
    void setImage (juce::Image i) { const juce::ScopedLock l (lock); image = std::move (i); imageDirty = true; }
    void hit() { ++hits; }
    juce::String takeError() { const juce::ScopedLock l (lock); return std::exchange (error, {}); }
    std::atomic<float> width { 1 }, height { 1 }; std::atomic<int> frames { 0 }, receivers { -1 }; // receivers is -1 while NDI is off
private:
    struct Prog { unsigned id = 0; std::map<juce::String, int> u; }; struct Target { unsigned tex = 0, fbo = 0; };
    Prog compile (const juce::String&, juce::String& err); unsigned texture (int wrapT); unsigned dataTex (int h); void target (Target&, bool half); void freeTargets(); void resize (int, int); void clear (Target&);
    void pass (const Prog&, unsigned fbo, const std::map<juce::String, float>&, std::initializer_list<std::pair<const char*, unsigned>>);
    juce::OpenGLContext& ctx; const AudioRing& ring; const std::vector<SceneSource>& scenes; std::function<Look()> look;
    juce::String vert, head, tail, post, error; juce::CriticalSection lock; juce::Image image; bool imageDirty = false; std::atomic<int> hits { 0 };
    Analyser an; Prog scene, postP; Target cur, from, spare, out; unsigned vao = 0, specT = 0, waveT = 0, histT = 0, imgT = 0; int row = 0, w = 0, h = 0, loaded = -1; float time = 0, en = 0, mix = 1, aspect = 1, has = 0, black = 0; double last = 0; SpoutOut spout; NdiOut ndi; unsigned pbo[2] {}; int pboAt = 0, pboW = 0, pboH = 0; bool pboFull = false, ndiFailed = false; void sendNdi (bool on); void stopNdi(); bool usable = false;
};
