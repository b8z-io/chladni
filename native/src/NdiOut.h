#pragma once
#include <juce_core/juce_core.h>
// NDI® output: the picture as a source that OBS, Studio Monitor, Resolume and others find by name.
// The NDI runtime is not part of Chladni. It is looked for when NDI is switched on, and everything else works without it.
// NDI® is a registered trademark of Vizrt NDI AB. https://ndi.video/
class NdiOut {
public:
    ~NdiOut() { close(); }
    bool open (const char* name, juce::String& error); void close(); bool isOpen() const { return send != nullptr; }
    void frame (const juce::uint8* bgraBottomUp, int w, int h); // hands over a copy; NDI compresses on its own thread
    int receivers() const;
private:
    juce::DynamicLibrary lib; void* send = nullptr; juce::HeapBlock<juce::uint8> buf[2]; size_t cap = 0; int which = 0;
    void (*sendVideo) (void*, const void*) = nullptr; int (*connections) (void*, juce::uint32) = nullptr; void (*destroy) (void*) = nullptr;
};
