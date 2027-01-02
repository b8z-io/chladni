// Opens the real editor, feeds it a kick, bass and hats, steps through every scene over MIDI and reports shader errors.
#include "Plugin.h"
#include <iostream>
juce::String testError (juce::AudioProcessorEditor*); int testFrames (juce::AudioProcessorEditor*);
struct App : juce::JUCEApplication, juce::Timer {
    const juce::String getApplicationName() override { return "ChladniTest"; } const juce::String getApplicationVersion() override { return "1"; }
    void initialise (const juce::String&) override { p = std::make_unique<ChladniProcessor>(); p->setPlayConfigDetails (2, 2, 48000, 480); p->prepareToPlay (48000, 480); p->set ("scene", 1); if (juce::SystemStats::getEnvironmentVariable ("CHLADNI_TEST_NDI", {}).isNotEmpty()) p->set ("ndi", 1); ed.reset (p->createEditor()); w = std::make_unique<juce::DocumentWindow> ("t", juce::Colours::black, 0); w->setContentNonOwned (ed.get(), true); w->setTopLeftPosition (0, 0); w->setVisible (true); t0 = lastT = juce::Time::getMillisecondCounterHiRes(); startTimer (10); }
    void timerCallback() override {
        const double now = juce::Time::getMillisecondCounterHiRes(); const int n = juce::jlimit (1, 4800, (int) ((now - lastT) * 48)); lastT = now; juce::AudioBuffer<float> b (2, n); juce::MidiBuffer m;
        for (int i = 0; i < n; ++i, ++sample) { const double t = (double) sample / 48000, k = std::fmod (t, .5), hh = std::fmod (t + .25, .5); const float s = (float) (.5 * std::sin (6.283 * (50 * k + 6 * (1 - std::exp (-k * 30)))) * std::exp (-k * 9) + .15 * std::sin (6.283 * 220 * t) + .1 * std::sin (6.283 * 880 * t) + .2 * (r.nextFloat() - .5f) * std::exp (-hh * 40)); b.setSample (0, i, s); b.setSample (1, i, s); }
        if (now - t0 > 3000) { auto e = testError (ed.get()); std::cout << p->scenes[(size_t) p->look().scene].name << " frames " << testFrames (ed.get()) - f0 << " " << e << std::endl; bad += e.isNotEmpty(); juce::ChildProcess c; c.start ("import -window root shot_" + juce::String (idx).paddedLeft ('0', 2) + ".png"); c.waitForProcessToFinish (5000); t0 = juce::Time::getMillisecondCounterHiRes(); f0 = testFrames (ed.get()); if (++idx >= (int) p->scenes.size()) { std::cout << "hue after knob 3 = " << p->value ("hue") << ", failures " << bad << std::endl; setApplicationReturnValue (bad); return quit(); } m.addEvent (juce::MidiMessage::noteOn (10, 37, 1.f), 0); m.addEvent (juce::MidiMessage::noteOff (10, 37), 1); if (idx == 1) m.addEvent (juce::MidiMessage::controllerEvent (1, 72, 64), 0); }
        p->processBlock (b, m);
    }
    void shutdown() override { stopTimer(); w->clearContentComponent(); ed.reset(); w.reset(); p.reset(); }
    std::unique_ptr<ChladniProcessor> p; std::unique_ptr<juce::AudioProcessorEditor> ed; std::unique_ptr<juce::DocumentWindow> w; double t0 = 0, lastT = 0; juce::int64 sample = 0; int idx = 0, f0 = 0, bad = 0; juce::Random r;
};
START_JUCE_APPLICATION (App)
