// All cues use the Web Audio clock, so their timing is independent of frame rate.
export class Sound {
  constructor() {
    this.enabled = true;
    this.voices = new Set();
    this.last = {};
  }

  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio || !this.enabled) return;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = new Audio();
        this.master = ctx.createGain();
        this.master.gain.value = 0.65;
        this.master.connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        this.ctx = ctx;
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // Some browsers disable audio in embedded or restricted contexts.
      this.ctx = null;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      this.unlock();
    } else {
      // Stop delayed notes too, so an old fanfare can't resume after unmuting.
      for (const source of this.voices) source.stop();
      this.voices.clear();
      this.last = {};
    }
  }

  play(type, data = {}) {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    if (type === 'hit' || type === 'wall') {
      if (now - this.last[type] < 0.04) return;
      this.last[type] = now;
    }
    const strength = 0.5 + 0.5 * Math.min(1, Math.max(0, (data.speed ?? 600) / 1000));
    let output = this.master;
    if (ctx.createStereoPanner && Number.isFinite(data.x)) {
      output = ctx.createStereoPanner();
      output.pan.value = (data.x - 500) / 1200;
      output.connect(this.master);
    }

    // A pitched oscillator, or a narrow sweep through a shared white noise buffer.
    const voice = (wave, hz, endHz, volume, duration, delay = 0, attack = 0.004) => {
      const t = now + delay;
      const env = ctx.createGain();
      let source, tone;
      if (wave === 'noise') {
        source = ctx.createBufferSource();
        source.buffer = this.noise;
        tone = ctx.createBiquadFilter();
        tone.type = 'bandpass';
        tone.Q.value = 2;
        source.connect(tone);
      } else {
        source = tone = ctx.createOscillator();
        source.type = wave;
      }
      tone.frequency.setValueAtTime(hz, t);
      tone.frequency.exponentialRampToValueAtTime(endHz, t + duration);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(volume, t + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      tone.connect(env);
      env.connect(output);
      this.voices.add(source);
      source.onended = () => this.voices.delete(source);
      source.start(t);
      source.stop(t + duration + 0.005);
    };
    const bell = (hz, volume, duration, delay = 0) => {
      voice('sine', hz, hz, volume, duration, delay);
      voice('sine', hz * 2.01, hz * 2, volume * 0.26, duration * 0.48, delay);
    };
    switch (type) {
      case 'click':
        voice('sine', 780, 1046, 0.13, 0.085);
        break;
      case 'pause':
        bell(784, 0.1, 0.14);
        bell(523, 0.12, 0.18, 0.065);
        break;
      case 'start':
        [392, 523, 784].forEach((hz, i) => bell(hz, 0.14, 0.28, i * 0.058));
        break;
      case 'tick':
        bell(659, 0.14, 0.13);
        break;
      case 'serve':
        voice('noise', 580, 4200, 0.18, 0.22, 0, 0.06);
        bell(1046, 0.17, 0.4);
        bell(1568, 0.09, 0.3, 0.04);
        break;
      case 'hit':
        voice('sine', 310, 64, 0.37 * strength, 0.16);
        voice('noise', 5300, 1200, 0.34 * strength, 0.06, 0, 0.001);
        bell(data.i === 1 ? 784 : 1046, 0.15 * strength, 0.23, 0.009);
        break;
      case 'wall':
        voice('triangle', 460, 195, 0.19 * strength, 0.1);
        voice('noise', 3400, 1250, 0.21 * strength, 0.05, 0, 0.001);
        break;
      case 'goal':
        voice('noise', 3800, 115, 0.42, 0.72, 0, 0.13);
        voice('triangle', 630, 45, 0.21, 0.65, 0, 0.07);
        voice('sine', 154, 38, 0.42, 0.58, 0.14);
        [1046, 1318, 1568].forEach((hz, i) => bell(hz, 0.14, 0.48, 0.23 + i * 0.075));
        break;
      case 'win':
        [523, 659, 784, 1046, 1568].forEach((hz, i) => bell(hz, 0.18, 0.68, i * 0.1));
        voice('sine', 261, 261, 0.19, 0.8, 0.3);
        break;
      case 'lose':
        [523, 392, 311, 261].forEach((hz, i) => bell(hz, 0.14, 0.54, i * 0.14));
        break;
    }
  }
}
