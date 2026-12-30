#pragma once
#include <memory>
// Kept apart from JUCE so Spout's Windows and OpenGL headers never meet JUCE's.
class SpoutOut {
public:
    SpoutOut(); ~SpoutOut();
    static bool available();
    void send (unsigned int fbo, unsigned int w, unsigned int h); // call with the GL context current
    void release();
private:
    struct Impl; std::unique_ptr<Impl> impl;
};
