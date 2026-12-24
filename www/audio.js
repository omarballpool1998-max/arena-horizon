(() => {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.stepTimer = 0;
      this.droneOsc = null;
      this.droneGain = null;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.startAmbience();
    }

    setMuted(m) {
      this.muted = m;
      if (this.droneGain && this.ctx) {
        this.droneGain.gain.setTargetAtTime(m ? 0 : 0.025, this.ctx.currentTime, 0.08);
      }
    }

    startAmbience() {
      if (!this.ctx || this.droneOsc) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      gain.gain.value = this.muted ? 0 : 0.025;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.droneOsc = osc;
      this.droneGain = gain;
    }

    tone(freq, endFreq, dur, type, vol, delay = 0) {
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    noise(dur, freq, vol) {
      if (this.muted || !this.ctx) return;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      const gain = this.ctx.createGain();
      gain.gain.value = vol;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    }

    tickFootstep(dt, speed, flying) {
      if (this.muted || !this.ctx) return;
      this.stepTimer -= dt * (flying ? 2.4 : speed * 1.45);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.34;
        if (flying) {
          this.noise(0.14, 900 + Math.random() * 350, 0.045);
        } else {
          this.tone(130 + Math.random() * 25, 65, 0.07, 'triangle', 0.055);
        }
      }
    }

    playSwitch() {
      this.tone(280, 520, 0.08, 'sine', 0.07);
    }

    playJump() {
      this.tone(220, 620, 0.19, 'triangle', 0.11);
    }

    playSlide() {
      this.noise(0.18, 520, 0.09);
      this.tone(310, 120, 0.16, 'sine', 0.07);
    }

    playCoin(combo = 0) {
      const base = 740 + Math.min(combo, 10) * 45;
      this.tone(base, base * 1.32, 0.11, 'sine', 0.09);
      this.tone(base * 1.5, base * 1.75, 0.13, 'triangle', 0.06, 0.04);
    }

    playBroomReady() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
        this.tone(n, n * 1.05, 0.16, 'triangle', 0.085, idx * 0.065);
      });
    }

    playFlyLaunch() {
      this.tone(180, 980, 0.45, 'sawtooth', 0.09);
      this.noise(0.38, 1400, 0.08);
    }

    playHit() {
      this.noise(0.24, 240, 0.16);
      this.tone(160, 42, 0.28, 'sawtooth', 0.14);
    }

    playGameOver() {
      [392, 349.23, 311.13, 220].forEach((n, idx) => {
        this.tone(n, n * 0.85, 0.24, 'triangle', 0.09, idx * 0.12);
      });
    }
  }

  window.BroomAudio = new SoundEngine();
})();
