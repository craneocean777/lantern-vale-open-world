// Lantern Vale — generated sound. No audio files: a tiny WebAudio synth
// plays pickup chimes, quest fanfares, and a generative music bed that
// follows where you are — a warm pentatonic wander by day, sparse night
// notes after dark, bright bells above the clouds, and a low ember drone
// below. Starts on first user gesture.

export class ValeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientTimer = 0;
    this.musicMode = 'vale-day';
    this.musicTimer = 0;
    this.musicStep = 0;
    this.droneNodes = null;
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

  // For the self-test: which music a place and light level would play.
  static modeFor(realm, daylight) {
    return realm === 'heaven' ? 'heaven'
      : realm === 'hell' ? 'hell'
      : daylight > 0.35 ? 'vale-day' : 'vale-night';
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

  // Each place has its own music. The vale wanders a warm pentatonic by
  // day and thins to sparse night notes after dark; the Cloud Court rings
  // bright lydian bells over a high shimmer; the Ember Abyss sits on a
  // low drone with slow, uneasy minor figures. Called from the game loop
  // with the current realm and daylight; switching place crossfades by
  // simply starting the new pattern (and its drone, down below).
  music(dt, realm, daylight) {
    const mode = ValeAudio.modeFor(realm, daylight);
    if (mode !== this.musicMode) {
      this.musicMode = mode;
      this.musicStep = 0;
      this.musicTimer = 0;
      this.updateDrone();
    }
    if (!this.ctx || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    const step = this.musicStep++;
    if (mode === 'vale-day') {
      this.musicTimer = 0.42;
      const scale = [262, 294, 330, 392, 440, 523, 587];
      const pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, 3];
      this.tone(scale[pattern[step % pattern.length]], 0, 0.55, 'triangle', 0.045);
      if (step % 8 === 0) this.tone(131, 0, 1.8, 'sine', 0.05);
      if (step % 8 === 4) this.tone(196, 0, 1.8, 'sine', 0.04);
    } else if (mode === 'vale-night') {
      this.musicTimer = 0.9;
      const scale = [220, 262, 311, 349, 392, 466];
      const pattern = [0, -1, 2, -1, 4, 3, -1, 1, 0, -1, 3, -1, 2, -1, -1, -1];
      const note = pattern[step % pattern.length];
      if (note >= 0) this.tone(scale[note], 0, 1.1, 'sine', 0.04);
      if (step % 16 === 0) this.tone(110, 0, 3.4, 'sine', 0.045);
    } else if (mode === 'heaven') {
      this.musicTimer = 0.36;
      const scale = [523, 587, 659, 740, 784, 880, 988, 1046];
      const pattern = [0, 2, 4, 7, 6, 4, 5, 2, 0, 2, 4, 6, 7, 6, 4, 2];
      this.tone(scale[pattern[step % pattern.length]], 0, 0.9, 'sine', 0.05);
      this.tone(scale[pattern[step % pattern.length]] * 2, 0.02, 0.5, 'sine', 0.016);
      if (step % 8 === 0) {
        this.tone(262, 0, 2.6, 'sine', 0.04);
        this.tone(392, 0.1, 2.6, 'sine', 0.03);
      }
    } else {
      this.musicTimer = 0.62;
      const scale = [147, 156, 175, 196, 220, 233];
      const pattern = [0, -1, 1, 0, -1, 3, 2, -1, 0, -1, 1, 4, 3, 2, 1, -1];
      const note = pattern[step % pattern.length];
      if (note >= 0) this.tone(scale[note], 0, 1.0, 'triangle', 0.05);
      if (step % 8 === 0) this.tone(73, 0, 3.2, 'sawtooth', 0.018);
    }
  }

  // A continuous low drone only exists in the abyss; elsewhere it fades.
  updateDrone() {
    if (!this.ctx) return;
    if (this.musicMode === 'hell' && !this.droneNodes) {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      oscA.type = 'sine';
      oscA.frequency.value = 55;
      oscB.type = 'triangle';
      oscB.frequency.value = 82.5;
      gain.gain.setValueAtTime(0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(this.muted ? 0 : 0.055, this.ctx.currentTime + 1.6);
      oscA.connect(gain).connect(this.master);
      oscB.connect(gain);
      oscA.start();
      oscB.start();
      this.droneNodes = { oscA, oscB, gain };
    } else if (this.musicMode !== 'hell' && this.droneNodes) {
      const { oscA, oscB, gain } = this.droneNodes;
      gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 1.2);
      const stopAt = this.ctx.currentTime + 1.4;
      oscA.stop(stopAt);
      oscB.stop(stopAt);
      this.droneNodes = null;
    }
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
