#include "Plugin.h"
struct P { const char *id, *name; float lo, hi, def, step; };
static const P FLOATS[] = { { "gain", "Sensitivity", .2f, 3, 1, 0 }, { "release", "Smoothness", 0, 1, .5f, 0 }, { "speed", "Speed", 0, 3, 1, 0 }, { "hue", "Colour", 0, 1, .02f, 0 }, { "spread", "Colour range", 0, 2, .6f, 0 }, { "bright", "Brightness", .2f, 2.5f, 1, 0 }, { "sym", "Symmetry", 1, 16, 1, 1 }, { "punch", "Beat zoom", 0, 1, .3f, 0 }, { "flash", "Beat flash", 0, 1, .2f, 0 }, { "p1", "Scene 1", 0, 1, .5f, 0 }, { "p2", "Scene 2", 0, 1, .5f, 0 }, { "p3", "Scene 3", 0, 1, .5f, 0 }, { "p4", "Scene 4", 0, 1, .5f, 0 } };
static const char* KNOBS[] = { "p1", "p2", "hue", "speed", "sym", "punch", "flash", "bright" };
static juce::AudioProcessorValueTreeState::ParameterLayout layout (int) {
    juce::AudioProcessorValueTreeState::ParameterLayout l; l.add (std::make_unique<juce::AudioParameterInt> (juce::ParameterID { "scene", 1 }, "Scene", 1, 128, 1)); // fixed range, so automation survives added scenes
    for (auto& p : FLOATS) l.add (std::make_unique<juce::AudioParameterFloat> (juce::ParameterID { p.id, 1 }, p.name, juce::NormalisableRange<float> (p.lo, p.hi, p.step), p.def, juce::AudioParameterFloatAttributes().withStringFromValueFunction ([d = p.step > 0 ? 0 : 2] (float x, int) { return juce::String (x, d); })));
    l.add (std::make_unique<juce::AudioParameterChoice> (juce::ParameterID { "output", 1 }, "Output size", juce::StringArray { "Window", "1920 x 1080", "3840 x 2160" }, 0)); l.add (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { "spout", 1 }, "Spout output", false)); l.add (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { "black", 1 }, "Blackout", false)); l.add (std::make_unique<juce::AudioParameterBool> (juce::ParameterID { "ndi", 1 }, "NDI output", false)); return l;
}
ChladniProcessor::ChladniProcessor() : AudioProcessor (BusesProperties().withInput ("Input", juce::AudioChannelSet::stereo()).withOutput ("Output", juce::AudioChannelSet::stereo())), scenes (loadScenes()), apvts (*this, nullptr, "CHLADNI", layout (0)) {
    for (auto& k : knobs) k = -1; for (size_t i = 0; i < scenes.size(); ++i) if (scenes[i].name == "Orb") set ("scene", (float) i + 1);
}
void ChladniProcessor::set (const juce::String& id, float x) { if (auto* p = apvts.getParameter (id)) p->setValueNotifyingHost (p->convertTo0to1 (x)); }
void ChladniProcessor::processBlock (juce::AudioBuffer<float>& b, juce::MidiBuffer& midi) {
    ring.push (b, juce::jmin (2, getTotalNumInputChannels(), b.getNumChannels())); // audio passes through untouched
    for (const auto m : midi) { const auto msg = m.getMessage();
        if (msg.isController()) { const int c = msg.getControllerNumber(), k = c >= 70 && c < 78 ? c - 70 : c >= 1 && c < 9 ? c - 1 : -1; if (k >= 0) knobs[(size_t) k] = msg.getControllerValue(); }
        else if (msg.isNoteOnOrOff()) { const int n = msg.getNoteNumber() - 36; if (n == 3) blackout = msg.isNoteOn(); else if (n >= 0 && n < 8 && msg.isNoteOn()) pads |= 1 << n; } }
}
Look ChladniProcessor::look() const { Look l; l.gain = value ("gain"); l.release = value ("release"); l.speed = value ("speed"); l.hue = value ("hue"); l.spread = value ("spread"); l.bright = value ("bright"); l.sym = value ("sym"); l.punch = value ("punch"); l.flash = value ("flash"); l.p = { value ("p1"), value ("p2"), value ("p3"), value ("p4") }; l.scene = (int) value ("scene") - 1; l.output = (int) value ("output"); l.spout = value ("spout") > .5f; l.ndi = value ("ndi") > .5f; l.blackout = blackout || value ("black") > .5f; return l; }
void ChladniProcessor::getStateInformation (juce::MemoryBlock& m) { auto s = apvts.copyState(); const auto i = (size_t) look().scene; if (i < scenes.size()) s.setProperty ("sceneName", scenes[i].name, nullptr); if (auto x = s.createXml()) copyXmlToBinary (*x, m); }
void ChladniProcessor::setStateInformation (const void* d, int n) { if (auto x = getXmlFromBinary (d, n)) if (x->hasTagName (apvts.state.getType())) { apvts.replaceState (juce::ValueTree::fromXml (*x)); for (size_t i = 0; i < scenes.size(); ++i) if (scenes[i].name == apvts.state["sceneName"].toString()) set ("scene", (float) i + 1); } }

struct View : juce::Component { // the picture; can live in the plugin window or its own
    View (ChladniProcessor& p) : renderer (ctx, p.ring, p.scenes, [&p] { return p.look(); }) { setOpaque (true); ctx.setOpenGLVersionRequired (juce::OpenGLContext::openGL3_2); ctx.setRenderer (&renderer); ctx.setContinuousRepainting (true); ctx.setComponentPaintingEnabled (false); ctx.setSwapInterval (1); ctx.attachTo (*this); }
    ~View() override { ctx.detach(); }
    void resized() override { renderer.width = (float) getWidth(); renderer.height = (float) getHeight(); }
    void mouseDoubleClick (const juce::MouseEvent&) override { if (onDouble) onDouble(); }
    juce::OpenGLContext ctx; Renderer renderer; std::function<void()> onDouble;
};
struct OutWindow : juce::DocumentWindow {
    OutWindow (std::function<void()> c) : DocumentWindow ("Chladni output", juce::Colours::black, allButtons), close (std::move (c)) { setUsingNativeTitleBar (true); setResizable (true, false); }
    void closeButtonPressed() override { close(); }
    bool keyPressed (const juce::KeyPress& k) override { if (k == juce::KeyPress::escapeKey && isFullScreen()) { setFullScreen (false); return true; } return false; }
    std::function<void()> close;
};
class ChladniEditor : public juce::AudioProcessorEditor, juce::Timer {
    using SA = juce::AudioProcessorValueTreeState::SliderAttachment;
    struct Row { juce::Label name; juce::Slider s; std::unique_ptr<SA> a; };
public:
    ChladniEditor (ChladniProcessor& p) : AudioProcessorEditor (p), proc (p), view (std::make_unique<View> (p)) {
        view->onDouble = [this] { window ? window->setFullScreen (! window->isFullScreen()) : popOut(); }; addAndMakeVisible (*view);
        for (size_t i = 0; i < p.scenes.size(); ++i) scene.addItem (p.scenes[i].name, (int) i + 1); scene.onChange = [this] { if (scene.getSelectedId() > 0) proc.set ("scene", (float) scene.getSelectedId()); };
        prev.onClick = [this] { step (-1); }; next.onClick = [this] { step (1); }; prev.setTitle ("Previous scene"); next.setTitle ("Next scene"); pop.onClick = [this] { window ? popIn() : popOut(); };
        pick.onClick = [this] { chooser = std::make_unique<juce::FileChooser> ("Choose an image", juce::File(), "*.png;*.jpg;*.jpeg;*.gif"); chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles, [this] (const auto& c) { if (c.getResult().existsAsFile()) { proc.apvts.state.setProperty ("image", c.getResult().getFullPathName(), nullptr); loadImage(); } }); };
        for (int i = 0; i < 3; ++i) size.addItem (juce::StringArray { "Output: window", "Output: 1080p", "Output: 4K" }[i], i + 1); sizeA = std::make_unique<juce::AudioProcessorValueTreeState::ComboBoxAttachment> (p.apvts, "output", size); spoutA = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment> (p.apvts, "spout", spout); ndiA = std::make_unique<juce::AudioProcessorValueTreeState::ButtonAttachment> (p.apvts, "ndi", ndi); ndi.setTooltip ("Send the picture over the network as an NDI source called Chladni"); spout.setEnabled (SpoutOut::available()); if (! SpoutOut::available()) spout.setTooltip ("Spout is Windows only");
        for (auto* c : std::initializer_list<juce::Component*> { &scene, &prev, &next, &pick, &pop, &size, &spout, &ndi, &status }) addAndMakeVisible (c);
        for (int i : { 9, 10, 11, 12, 0, 1, 2, 3, 4, 5, 6, 7, 8 }) { auto& f = FLOATS[i]; auto* r = rows.add (new Row); r->name.setText (f.name, juce::dontSendNotification); r->s.setSliderStyle (juce::Slider::LinearBar); r->s.setTitle (f.name); r->a = std::make_unique<SA> (p.apvts, f.id, r->s); addAndMakeVisible (r->name); addAndMakeVisible (r->s); }
        status.setJustificationType (juce::Justification::topLeft); status.setMinimumHorizontalScale (1); loadImage(); setResizable (true, true); setResizeLimits (560, 520, 7680, 4320); setSize (1100, 620); startTimerHz (30);
    }
    ~ChladniEditor() override { stopTimer(); if (window) { window->clearContentComponent(); window.reset(); } view.reset(); }
    void paint (juce::Graphics& g) override { g.fillAll (juce::Colour (0xff121214)); }
    void resized() override {
        auto b = getLocalBounds(); auto side = b.removeFromRight (280).reduced (12); if (! window) view->setBounds (b); auto line = [&] (int h = 28) { auto l = side.removeFromTop (h); side.removeFromTop (6); return l; };
        auto t = line(); prev.setBounds (t.removeFromLeft (32)); next.setBounds (t.removeFromRight (32)); scene.setBounds (t.reduced (4, 0)); for (auto* r : rows) if (r->s.isVisible()) { auto l = line (22); r->name.setBounds (l.removeFromLeft (104)); r->s.setBounds (l); }
        side.removeFromTop (6); auto u = line(); pick.setBounds (u.removeFromLeft (u.getWidth() / 2 - 3)); u.removeFromLeft (6); pop.setBounds (u); u = line(); size.setBounds (u.removeFromLeft (126)); u.removeFromLeft (4); spout.setBounds (u.removeFromLeft (66)); ndi.setBounds (u); status.setBounds (side);
    }
    View& picture() { return *view; }
private:
    void step (int d) { const int n = (int) proc.scenes.size(); if (n > 0) proc.set ("scene", (float) ((juce::jlimit (1, n, (int) proc.value ("scene")) - 1 + d + n) % n + 1)); }
    void popOut() { if (window) return; removeChildComponent (view.get()); window = std::make_unique<OutWindow> ([this] { juce::Component::SafePointer<ChladniEditor> s (this); juce::MessageManager::callAsync ([s] { if (s != nullptr) s->popIn(); }); }); view->setSize (1280, 720); window->setContentNonOwned (view.get(), true); window->centreWithSize (1280, 720); window->setVisible (true); pop.setButtonText ("Bring back"); status.setText ("Double-click the picture for fullscreen, Esc to leave.", juce::dontSendNotification); }
    void popIn() { if (! window) return; window->clearContentComponent(); window.reset(); addAndMakeVisible (*view); pop.setButtonText ("Pop out"); resized(); }
    void loadImage() { const juce::File f (proc.apvts.state["image"].toString()); if (juce::File::isAbsolutePath (proc.apvts.state["image"].toString()) && f.existsAsFile()) view->renderer.setImage (juce::ImageFileFormat::loadFrom (f)); }
    void timerCallback() override {
        for (size_t i = 0; i < 8; ++i) if (const int x = proc.knobs[i].exchange (-1); x >= 0) if (auto* p = proc.apvts.getParameter (KNOBS[i])) p->setValueNotifyingHost ((float) x / 127.f);
        const int pd = proc.pads.exchange (0); if (pd & 1) step (-1); if (pd & 2) step (1); if (pd & 4) view->renderer.hit(); if (pd >> 4) step (juce::Random::getSystemRandom().nextInt (juce::jmax (1, (int) proc.scenes.size() - 1)) + 1);
        const int s = juce::jlimit (1, juce::jmax (1, (int) proc.scenes.size()), (int) proc.value ("scene")); if (s != shown && ! proc.scenes.empty()) { shown = s; scene.setSelectedId (s, juce::dontSendNotification); auto& ps = proc.scenes[(size_t) s - 1].params; for (size_t i = 0; i < 4; ++i) { auto* r = rows[(int) i]; const bool on = i < ps.size(); r->name.setVisible (on); r->s.setVisible (on); if (on) r->name.setText (ps[i].label, juce::dontSendNotification); } resized(); }
        if (const int n = view->renderer.receivers; n != watching) { watching = n; status.setText (n < 0 ? juce::String() : "NDI: sending as Chladni, " + juce::String (n) + (n == 1 ? " receiver" : " receivers") + juce::String::fromUTF8 (".\nNDI\xc2\xae is a registered trademark of Vizrt NDI AB. ndi.video"), juce::dontSendNotification); }
        if (auto e = view->renderer.takeError(); e.isNotEmpty()) { status.setText (e, juce::dontSendNotification); DBG (e); }
    }
    ChladniProcessor& proc; std::unique_ptr<View> view; std::unique_ptr<OutWindow> window; juce::ComboBox scene, size; juce::TextButton prev { "<" }, next { ">" }, pick { "Image..." }, pop { "Pop out" }; juce::ToggleButton spout { "Spout" }, ndi { "NDI" }; juce::Label status; juce::OwnedArray<Row> rows; std::unique_ptr<juce::FileChooser> chooser; std::unique_ptr<juce::AudioProcessorValueTreeState::ComboBoxAttachment> sizeA; std::unique_ptr<juce::AudioProcessorValueTreeState::ButtonAttachment> spoutA, ndiA; int shown = 0, watching = -1; juce::TooltipWindow tips { this };
};
juce::AudioProcessorEditor* ChladniProcessor::createEditor() { return new ChladniEditor (*this); }
#if CHLADNI_TEST
juce::String testError (juce::AudioProcessorEditor* e) { return static_cast<ChladniEditor*> (e)->picture().renderer.takeError(); }
int testFrames (juce::AudioProcessorEditor* e) { return static_cast<ChladniEditor*> (e)->picture().renderer.frames; }
#else
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new ChladniProcessor(); }
#endif
