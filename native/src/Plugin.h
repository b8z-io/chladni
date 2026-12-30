#pragma once
#include <juce_audio_utils/juce_audio_utils.h>
#include "Renderer.h"
class ChladniProcessor : public juce::AudioProcessor {
public:
    ChladniProcessor();
    void prepareToPlay (double r, int) override { ring.rate = r; }
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& l) const override { auto o = l.getMainOutputChannelSet(); return o == l.getMainInputChannelSet() && (o == juce::AudioChannelSet::mono() || o == juce::AudioChannelSet::stereo()); }
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    juce::AudioProcessorEditor* createEditor() override; bool hasEditor() const override { return true; }
    const juce::String getName() const override { return "Chladni"; }
    bool acceptsMidi() const override { return true; } bool producesMidi() const override { return false; } double getTailLengthSeconds() const override { return 0; }
    int getNumPrograms() override { return 1; } int getCurrentProgram() override { return 0; } void setCurrentProgram (int) override {} const juce::String getProgramName (int) override { return {}; } void changeProgramName (int, const juce::String&) override {}
    void getStateInformation (juce::MemoryBlock&) override; void setStateInformation (const void*, int) override;
    Look look() const; float value (const char* id) const { return apvts.getRawParameterValue (id)->load(); } void set (const juce::String& id, float realValue);
    std::vector<SceneSource> scenes; AudioRing ring; juce::AudioProcessorValueTreeState apvts;
    std::array<std::atomic<int>, 8> knobs; std::atomic<int> pads { 0 }; std::atomic<bool> blackout { false }; // LPD8, written on the audio thread
};
