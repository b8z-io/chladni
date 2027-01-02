#include "NdiOut.h"
#include <limits>
// The few parts of NDI's C interface used here, laid out as its library expects.
struct SendCreate { const char* name; const char* groups; bool clockVideo, clockAudio; };
struct VideoFrame { int w, h; juce::uint32 fourCC; int rateN, rateD; float aspect; int format; juce::int64 timecode; const juce::uint8* data; int stride; const char* metadata; juce::int64 timestamp; };
static juce::StringArray places() {
    juce::StringArray p; auto add = [&p] (const juce::String& dir, const char* file) { if (dir.isNotEmpty()) p.add (juce::File::isAbsolutePath (dir) ? juce::File (dir).getChildFile (file).getFullPathName() : juce::String()); };
#if JUCE_WINDOWS
    const char* f = "Processing.NDI.Lib.x64.dll";
#elif JUCE_MAC
    const char* f = "libndi.dylib";
#else
    const char* f = "libndi.so.6";
#endif
    for (auto* v : { "NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5" }) add (juce::SystemStats::getEnvironmentVariable (v, {}), f);
#if JUCE_MAC
    add ("/usr/local/lib", f); add ("/Library/NDI SDK for Apple/lib/macOS", f);
#elif JUCE_LINUX
    p.add (f); p.add ("libndi.so.5"); p.add ("libndi.so"); add ("/usr/lib", f); add ("/usr/local/lib", f);
#endif
    p.removeEmptyStrings(); return p;
}
bool NdiOut::open (const char* name, juce::String& error) {
    close(); bool found = false; for (auto& p : places()) if (lib.open (p)) { found = true; break; }
    if (! found) { error = "NDI is not installed on this computer. Get NDI Tools or the NDI runtime from ndi.video, then switch NDI on again."; return false; }
    auto init = (bool (*)()) lib.getFunction ("NDIlib_initialize"); auto create = (void* (*) (const void*)) lib.getFunction ("NDIlib_send_create");
    sendVideo = (void (*) (void*, const void*)) lib.getFunction ("NDIlib_send_send_video_async_v2"); connections = (int (*) (void*, juce::uint32)) lib.getFunction ("NDIlib_send_get_no_connections"); destroy = (void (*) (void*)) lib.getFunction ("NDIlib_send_destroy");
    if (! init || ! create || ! sendVideo || ! connections || ! destroy) { error = "This NDI runtime is too old or incomplete."; lib.close(); return false; }
    if (! init()) { error = "NDI will not run on this processor."; lib.close(); return false; }
    const SendCreate c { name, nullptr, false, false }; send = create (&c); if (! send) { error = "NDI could not start. Another sender may be using the name."; lib.close(); } return send != nullptr;
}
void NdiOut::close() { if (send) { sendVideo (send, nullptr); destroy (send); send = nullptr; } lib.close(); cap = 0; } // the null frame waits until NDI has let go of our buffers
int NdiOut::receivers() const { return send ? connections (send, 0) : 0; }
void NdiOut::frame (const juce::uint8* src, int w, int h) {
    if (! send) return; const auto row = (size_t) w * 4, need = row * (size_t) h; if (need > cap) { sendVideo (send, nullptr); for (auto& b : buf) b.malloc (need); cap = need; }
    auto* out = buf[which].get(); which ^= 1; for (int y = 0; y < h; ++y) memcpy (out + row * (size_t) y, src + row * (size_t) (h - 1 - y), row);
    const VideoFrame f { w, h, (juce::uint32) ('B' | 'G' << 8 | 'R' << 16 | 'X' << 24), 60000, 1000, (float) w / (float) h, 1, std::numeric_limits<juce::int64>::max(), out, w * 4, nullptr, 0 }; sendVideo (send, &f);
}
