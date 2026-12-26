import { ToolId } from '../data/organs';

/**
 * Lightweight procedural Web Audio bio-soundscape:
 * - Heartbeat "lub-dub" (gentle globally, prominent inside the Heart)
 * - Soft ambient organic hum
 * - Distinct healing beam synth per tool
 * - Cure pop + harmonic chime + Organ Restored fanfare
 */
export class BioAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambOsc: OscillatorNode | null = null;
  private ambGain: GainNode | null = null;
  private beamOsc: OscillatorNode | null = null;
  private beamGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private beatTimer = 0;

  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Warm subtle ship / body ambient drone
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      filter.connect(this.masterGain);

      this.ambOsc = this.ctx.createOscillator();
      this.ambOsc.type = 'sine';
      this.ambOsc.frequency.value = 62;
      this.ambGain = this.ctx.createGain();
      this.ambGain.gain.value = 0.06;
      this.ambOsc.connect(this.ambGain);
      this.ambGain.connect(filter);
      this.ambOsc.start();

      // Continuous healing beam oscillator (muted when idle)
      this.beamOsc = this.ctx.createOscillator();
      this.beamOsc.type = 'triangle';
      this.beamOsc.frequency.value = 340;
      this.beamGain = this.ctx.createGain();
      this.beamGain.gain.value = 0;
      const beamFilter = this.ctx.createBiquadFilter();
      beamFilter.type = 'bandpass';
      beamFilter.frequency.value = 720;
      beamFilter.Q.value = 2.5;
      this.beamOsc.connect(beamFilter);
      beamFilter.connect(this.beamGain);
      this.beamGain.connect(this.masterGain);
      this.beamOsc.start();

      this.unlocked = true;
    } catch {
      // Ignore if audio is blocked
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  update(dt: number, speedRatio: number, inHeart: boolean, firing: boolean, tool: ToolId, effectiveHit: boolean) {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;

    // Gentle thruster pitch lift
    if (this.ambOsc && this.ambGain) {
      this.ambOsc.frequency.setTargetAtTime(58 + speedRatio * 55, t, 0.12);
      this.ambGain.gain.setTargetAtTime(0.045 + speedRatio * 0.065, t, 0.12);
    }

    // Beam hum tailored to tool
    if (this.beamOsc && this.beamGain) {
      if (firing) {
        const baseFreq = tool === 'laser' ? 520 : tool === 'serum' ? 300 : 410;
        const wobble = Math.sin(t * (tool === 'serum' ? 18 : 28)) * 32;
        this.beamOsc.type = tool === 'laser' ? 'sawtooth' : tool === 'serum' ? 'sine' : 'triangle';
        this.beamOsc.frequency.setTargetAtTime(baseFreq + wobble + (effectiveHit ? 95 : 0), t, 0.03);
        this.beamGain.gain.setTargetAtTime(effectiveHit ? 0.12 : 0.055, t, 0.03);
      } else {
        this.beamGain.gain.setTargetAtTime(0, t, 0.05);
      }
    }

    // Procedural heartbeat "lub-dub"
    this.beatTimer += dt;
    const period = inHeart ? 0.86 : 1.02;
    if (this.beatTimer >= period) {
      this.beatTimer -= period;
      const vol = inHeart ? 0.34 : 0.065;
      this.playThump(t, 64, vol);
      this.playThump(t + 0.19, 52, vol * 0.72);
    }
  }

  private playThump(when: number, freq: number, volume: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(28, when + 0.14);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(when);
    osc.stop(when + 0.2);
  }

  playCureChime() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.06);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.06);
      gain.gain.linearRampToValueAtTime(0.14, t + idx * 0.06 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.06 + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.45);
    });
  }

  playOrganRestored() {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
    chord.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.075);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.13, t + idx * 0.075 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.075 + 0.9);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + idx * 0.075);
      osc.stop(t + idx * 0.075 + 0.95);
    });
  }

  playQuizResult(correct: boolean) {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const freqs = correct ? [587.33, 880] : [260, 210];
    freqs.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = correct ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(f, t + i * 0.1);
      gain.gain.setValueAtTime(0.0001, t + i * 0.1);
      gain.gain.linearRampToValueAtTime(correct ? 0.14 : 0.07, t + i * 0.1 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.1 + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + i * 0.1);
      osc.stop(t + i * 0.1 + 0.4);
    });
  }
}
