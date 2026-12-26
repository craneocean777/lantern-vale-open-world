// Lantern Vale — generated sound. No audio files: a tiny WebAudio synth
// plays pickup chimes, quest fanfares, cart putters and a soft wind-and-
// birdsong bed that follows the time of day. Starts on first user gesture.

export class ValeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientTimer = 0;
  }

  ensureStarted() {
    // Browsers refuse audio before a user gesture; screenshot and test
    // modes start without one, so stay silent until a real click or key.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, start, duration, type = 'sine', volume = 0.16) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  pickup() {
    this.tone(880, 0, 0.18, 'sine', 0.14);
    this.tone(1318, 0.07, 0.24, 'sine', 0.12);
  }

  questAccepted() {
    [523, 659, 784].forEach((f, i) => this.tone(f, i * 0.09, 0.3, 'triangle', 0.14));
  }

  questComplete() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, i * 0.11, 0.42, 'triangle', 0.15));
  }

  beaconLit() {
    this.tone(392, 0, 0.7, 'sine', 0.16);
    this.tone(587, 0.12, 0.8, 'sine', 0.14);
    this.tone(880, 0.24, 1.0, 'sine', 0.12);
  }

  bump() {
    this.tone(160, 0, 0.16, 'square', 0.06);
  }

  checkpoint() {
    this.tone(1046, 0, 0.16, 'triangle', 0.14);
    this.tone(1568, 0.08, 0.22, 'triangle', 0.12);
  }

  // Lantern swing: a soft whoosh of falling pitch.
  swing() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.14);
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  // A sprite takes a hit, then bursts into leaves.
  spriteHit() {
    this.tone(520, 0, 0.1, 'square', 0.05);
    this.tone(780, 0.04, 0.12, 'triangle', 0.1);
  }

  spriteScatter(golden = false) {
    const notes = golden ? [784, 988, 1175, 1568, 2093] : [659, 880, 1175];
    notes.forEach((f, i) => this.tone(f, i * 0.07, 0.32, 'triangle', 0.13));
  }

  // The faint chime that says a secret is near.
  secretNear() {
    this.tone(1760, 0, 0.5, 'sine', 0.035);
    this.tone(2637, 0.12, 0.6, 'sine', 0.025);
  }

  secretFound() {
    [1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, i * 0.09, 0.5, 'sine', 0.12));
  }

  achievement() {
    [587, 880, 1175, 880, 1568].forEach((f, i) => this.tone(f, i * 0.1, 0.45, 'triangle', 0.14));
  }

  // Sparse birdsong by day, crickets by night, called from the game loop.
  ambient(dt, daylight) {
    if (!this.ctx || this.muted) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 2.5 + Math.random() * 4;
    if (daylight > 0.45) {
      const base = 1900 + Math.random() * 900;
      this.tone(base, 0, 0.12, 'sine', 0.025);
      this.tone(base * 1.18, 0.14, 0.1, 'sine', 0.02);
    } else {
      for (let i = 0; i < 3; i++) this.tone(4200, i * 0.09, 0.05, 'sine', 0.012);
    }
  }
}
