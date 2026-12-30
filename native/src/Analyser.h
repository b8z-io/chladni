#pragma once
#include <juce_dsp/juce_dsp.h>
#include <array>
#include <atomic>
// Port of web/audio.js: 512 log-spaced bands, waveform, levels and beats. Keep the two in step.
class AudioRing { // audio thread writes, render thread copies the latest block
public:
    void push (const juce::AudioBuffer<float>& b, int channels) {
        auto w = pos.load (std::memory_order_relaxed);
        for (int i = 0; i < b.getNumSamples(); ++i) { float s = 0; for (int c = 0; c < channels; ++c) s += b.getSample (c, i); data[(size_t) (w++ & mask)].store (channels > 0 ? s / (float) channels : 0.f, std::memory_order_relaxed); }
        pos.store (w, std::memory_order_release);
    }
    void latest (float* out, int n) const { auto w = pos.load (std::memory_order_acquire); for (int i = 0; i < n; ++i) out[i] = data[(size_t) ((w - (unsigned) n + (unsigned) i) & mask)].load (std::memory_order_relaxed); }
    std::atomic<double> rate { 48000.0 };
private:
    static constexpr unsigned mask = 16383; std::array<std::atomic<float>, mask + 1> data {}; std::atomic<unsigned> pos { 0 };
};
class Analyser {
public:
    static constexpr int N = 512, size = 4096;
    std::array<float, N> spec {}, wave {}; float bass = 0, mid = 0, high = 0, level = 0, beat = 0, energy = 0; int beats = 0;
    void hit() { beat = 1; ++beats; }
    void update (const AudioRing& ring, float dt, float gain, float release) {
        beat *= std::exp (-dt * 6.f); ring.latest (td.data(), size); std::copy (td.begin(), td.end(), buf.begin()); std::fill (buf.begin() + size, buf.end(), 0.f);
        window.multiplyWithWindowingTable (buf.data(), (size_t) size); fft.performFrequencyOnlyForwardTransform (buf.data(), true);
        const float hz = (float) std::max (8000.0, ring.rate.load()) / size, fall = 1 - std::exp (-dt * (22 - 19 * release)); const int half = size / 2;
        auto db = [&] (int i) { return juce::Decibels::gainToDecibels (buf[(size_t) juce::jlimit (0, half, i)] / size, -120.f); };
        float mx = 0;
        for (int i = 0; i < N; ++i) {
            const float f = 30.f * std::pow (16000.f / 30.f, i / (float) (N - 1)), a = f / hz; const int j = (int) a; float d = db (j) + (db (j + 1) - db (j)) * (a - (float) j);
            for (int k = j + 1; (float) k < f * 1.0124f / hz && k <= half; ++k) d = std::max (d, db (k));
            raw[(size_t) i] = juce::jlimit (0.f, 1.5f, (d + 4 * std::log2 (f / 1000.f) + 82) / 62) * gain; mx = std::max (mx, raw[(size_t) i]);
        }
        peak += (std::max (mx, .25f) - peak) * (mx > peak ? .2f : 1 - std::exp (-dt * .25f));
        for (size_t i = 0; i < N; ++i) { const float t = std::pow (std::min (1.f, raw[i] / peak), 1.6f); spec[i] += (t - spec[i]) * (t > spec[i] ? .7f : fall); }
        int z = 0; for (int i = 1; i < 2048; ++i) if (td[(size_t) i - 1] < 0 && td[(size_t) i] >= 0) { z = i; break; }
        float wm = .05f; for (int i = 0; i < 2048; ++i) wm = std::max (wm, std::abs (td[(size_t) (z + i)]));
        for (int i = 0; i < N; ++i) wave[(size_t) i] = td[(size_t) (z + i * 3)] / wm * std::min (1.f, mx * 2);
        auto band = [&] (int a, int b) { float s = 0; for (int i = a; i < b; ++i) s += spec[(size_t) i]; return s / (float) (b - a); };
        bass = band (20, 130); mid = band (170, 360); high = band (380, 500); level = band (0, N);
        float e = 0; for (int k = (int) std::ceil (35 / hz); (float) k * hz < 140; ++k) e += buf[(size_t) k] / size;
        const float rise = e - avg; avg += rise * (1 - std::exp (-dt / .12f)); top = std::max ({ rise, top * std::exp (-dt / 4), .004f }); since += dt;
        if (rise > top * .6f) { if (armed && since > .23f) { hit(); since = 0; } armed = false; } else if (rise < top * .3f) armed = true;
        energy += dt * (.25f + level * 1.6f + bass);
    }
private:
    juce::dsp::FFT fft { 12 }; juce::dsp::WindowingFunction<float> window { (size_t) size, juce::dsp::WindowingFunction<float>::blackman, false };
    std::array<float, size> td {}; std::array<float, size * 2> buf {}; std::array<float, N> raw {}; float peak = .5f, avg = 0, top = 0, since = 1; bool armed = true;
};
