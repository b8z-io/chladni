#include "SpoutOut.h"
#ifdef _WIN32
#include "SpoutSender.h"
struct SpoutOut::Impl { SpoutSender s; bool on = false; };
bool SpoutOut::available() { return true; }
void SpoutOut::send (unsigned int fbo, unsigned int w, unsigned int h) { if (! impl->on) { impl->s.SetSenderName ("Chladni"); impl->on = true; } impl->s.SendFbo (fbo, w, h, true); }
void SpoutOut::release() { if (impl->on) { impl->s.ReleaseSender(); impl->on = false; } }
#else
struct SpoutOut::Impl {};
bool SpoutOut::available() { return false; }
void SpoutOut::send (unsigned int, unsigned int, unsigned int) {}
void SpoutOut::release() {}
#endif
SpoutOut::SpoutOut() : impl (std::make_unique<Impl>()) {}
SpoutOut::~SpoutOut() = default;
