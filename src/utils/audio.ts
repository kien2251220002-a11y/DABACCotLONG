// Web Audio API Synthesizer for "Dạ Bạc Cốt Long"
// Generates ambient cosmic background drones and responsive chimes/gongs when clicking.

class CosmicSynth {
  private ctx: AudioContext | null = null;
  private masterVolume: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private resonanceFilter: BiquadFilterNode | null = null;
  private isPlaying = false;

  constructor() {}

  public init() {
    if (this.ctx) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.masterVolume = this.ctx.createGain();
      this.masterVolume.gain.setValueAtTime(0.015, this.ctx.currentTime); // Soft master volume

      // Filter
      this.resonanceFilter = this.ctx.createBiquadFilter();
      this.resonanceFilter.type = "lowpass";
      this.resonanceFilter.Q.setValueAtTime(5.0, this.ctx.currentTime); // High-Q resonance
      this.resonanceFilter.frequency.setValueAtTime(200, this.ctx.currentTime);

      // Oscillators for Deep Cosmic Hum
      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = "sawtooth";
      this.droneOsc.frequency.setValueAtTime(55, this.ctx.currentTime); // Low A

      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = "sine";
      this.subOsc.frequency.setValueAtTime(110, this.ctx.currentTime); // Octave up

      // Connect
      this.droneOsc.connect(this.resonanceFilter);
      this.subOsc.connect(this.resonanceFilter);
      this.resonanceFilter.connect(this.masterVolume);
      this.masterVolume.connect(this.ctx.destination);

      this.droneOsc.start();
      this.subOsc.start();
      this.isPlaying = true;
    } catch (e) {
      console.warn("Web Audio API not supported or blocked by security policy", e);
    }
  }

  public updateHum(speed: number, chargeLevel: number) {
    if (!this.ctx || !this.resonanceFilter || !this.masterVolume || !this.isPlaying) return;

    // Map speed to filter cutoff (faster movement = brighter, more resonant sound)
    const baseFreq = 180;
    const speedBonus = Math.min(speed * 30, 800);
    const chargeBonus = chargeLevel * 600;
    const targetFreq = baseFreq + speedBonus + chargeBonus;

    // Smoothly ramp to value
    this.resonanceFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.25);

    // Speed increases volume slightly
    const targetVol = 0.015 + Math.min(speed * 0.005, 0.02) + (chargeLevel * 0.01);
    this.masterVolume.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.3);
  }

  public triggerGong(charge: boolean = false) {
    if (!this.ctx || !this.isPlaying) return;

    try {
      const now = this.ctx.currentTime;
      
      // Create a glowing synth gong sound
      const gOsc = this.ctx.createOscillator();
      const gGain = this.ctx.createGain();
      const gFilter = this.ctx.createBiquadFilter();

      gOsc.type = "sine";
      // Ethereal frequency (Pentatonic or minor 3rd harmonies: e.g. 220Hz / 330Hz / 440Hz / 660Hz)
      const frequencies = [220, 277.18, 329.63, 440, 554.37, 659.25];
      const randomFreq = frequencies[Math.floor(Math.random() * frequencies.length)];
      
      gOsc.frequency.setValueAtTime(randomFreq, now);

      // Add a subtle metallic overtone
      const overOsc = this.ctx.createOscillator();
      overOsc.type = "sine";
      overOsc.frequency.setValueAtTime(randomFreq * 2.57, now); // Non-harmonic metallic vibe
      const overGain = this.ctx.createGain();
      overGain.gain.setValueAtTime(charge ? 0.02 : 0.008, now);

      gFilter.type = "bandpass";
      gFilter.frequency.setValueAtTime(randomFreq * 1.5, now);
      gFilter.Q.setValueAtTime(2.0, now);

      gGain.gain.setValueAtTime(0, now);
      // Nice attack-decay envelope
      const attack = charge ? 0.4 : 0.03;
      const release = charge ? 3.0 : 1.5;
      const peakVol = charge ? 0.08 : 0.04;

      gGain.gain.linearRampToValueAtTime(peakVol, now + attack);
      gGain.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);

      // Connections
      gOsc.connect(gFilter);
      overOsc.connect(gFilter);
      gFilter.connect(gGain);
      gGain.connect(this.masterVolume || this.ctx.destination);

      gOsc.start(now);
      overOsc.start(now);
      
      gOsc.stop(now + attack + release + 0.5);
      overOsc.stop(now + attack + release + 0.5);
    } catch (e) {
      // Ignored
    }
  }

  public stop() {
    if (this.ctx && this.isPlaying) {
      try {
        this.ctx.suspend();
        this.isPlaying = false;
      } catch (e) {}
    }
  }

  public resume() {
    if (this.ctx) {
      try {
        this.ctx.resume();
        this.isPlaying = true;
      } catch (e) {}
    } else {
      this.init();
    }
  }

  public toggleMute(mute: boolean) {
    if (!this.ctx) {
      if (!mute) this.init();
      return;
    }
    if (mute) {
      this.masterVolume?.gain.setValueAtTime(0, this.ctx.currentTime);
    } else {
      this.masterVolume?.gain.setValueAtTime(0.015, this.ctx.currentTime);
      this.resume();
    }
  }
}

export const cosmicSynth = new CosmicSynth();
