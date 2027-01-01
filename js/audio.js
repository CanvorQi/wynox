'use strict';
// All sound and music is synthesised at runtime; there are no audio files.
const Sfx = {
  sound: 0.6, music: 0.35,
  init() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = this.ac = new AC();
    this.out = ac.createGain(); this.out.connect(ac.destination); this.mus = ac.createGain(); this.mus.connect(ac.destination);
    const echo = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(); echo.delayTime.value = 0.42; fb.gain.value = 0.38; wet.gain.value = 0.35;
    this.mus.connect(echo); echo.connect(fb).connect(echo); echo.connect(wet).connect(ac.destination);
    const b = this.buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.volume();
  },
  volume() { if (this.ac) { this.out.gain.value = this.sound; this.mus.gain.value = this.music * 0.5; } },
  ready() { return this.ac && this.ac.state === 'running'; },
  unlock() { this.init(); if (this.ac && this.ac.state === 'suspended') this.ac.resume(); },
  tone(f, len, o = {}) {
    if (!this.ready()) return;
    const ac = this.ac, t = ac.currentTime + (o.at || 0), g = ac.createGain(), s = ac.createOscillator();
    s.type = o.type || 'square'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v || 0.1, t + (o.a || 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(g).connect(o.music ? this.mus : this.out); s.start(t); s.stop(t + len + 0.05);
  },
  noise(len, f0, f1, v = 0.2, at = 0, q = 1) {
    if (!this.ready()) return;
    const ac = this.ac, t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.buf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len);
  },
  // Material sounds share one shape: what differs is pitch, noise colour and ring
  hit(mat, kind = 'dig') {
    const p = 0.92 + Math.random() * 0.16, soft = kind === 'step' ? 0.3 : kind === 'dig' ? 0.6 : 1, N = (l, a, b, v, at) => this.noise(l, a * p, b * p, v * soft, at), O = (f, l, o) => this.tone(f * p, l, { ...o, v: o.v * soft });
    ({
      stone() { N(0.09, 1500, 500, 0.5); O(150, 0.07, { to: 80, v: 0.12 }); }, wood() { N(0.07, 700, 300, 0.45); O(230, 0.08, { to: 130, v: 0.13, type: 'triangle' }); },
      dirt() { N(0.12, 480, 180, 0.7); }, sand() { N(0.15, 2600, 1300, 0.28); }, plant() { N(0.11, 3400, 1700, 0.22); N(0.07, 2200, 3200, 0.14, 0.05); }, cloth() { N(0.11, 380, 200, 0.45); },
      glass() { O(1900, 0.12, { v: 0.05 }); O(2700, 0.18, { v: 0.035, at: 0.03 }); N(0.06, 5200, 3000, 0.16); }, water() { N(0.3, 1100, 320, 0.35); }
    })[mat]?.();
  },
  play(n) {
    const O = this.tone.bind(this), N = this.noise.bind(this);
    ({
      click() { O(620, 0.05, { v: 0.06 }); O(930, 0.05, { v: 0.05, at: 0.03 }); }, craft() { [392, 523, 659].forEach((f, i) => O(f, 0.09, { v: 0.06, at: i * 0.05 })); }, no() { O(160, 0.12, { to: 110, v: 0.08 }); },
      hurt() { O(320, 0.18, { to: 90, v: 0.16, type: 'sawtooth' }); N(0.1, 900, 300, 0.3); }, eat() { [0, 0.12, 0.24].forEach(a => N(0.07, 1000, 600, 0.35, a)); }, splash() { N(0.4, 1500, 300, 0.4); },
      snap() { N(0.14, 2600, 700, 0.4); O(760, 0.14, { to: 160, v: 0.09, type: 'square' }); },
      goal() { [523, 659, 784, 1047].forEach((f, i) => O(f, 0.16, { v: 0.07, at: i * 0.08 })); }, dead() { [330, 262, 208, 165].forEach((f, i) => O(f, 0.28, { v: 0.1, at: i * 0.16 })); },
      ignite() { for (let i = 0; i < 14; i++) O(110 * 2 ** (i / 7), 0.07, { v: 0.05, at: i * 0.075 }); N(1.1, 300, 2400, 0.12); }, burst() { N(0.45, 3200, 300, 0.4); O(220, 0.5, { to: 40, v: 0.25 }); [523, 659, 784].forEach(f => O(f, 0.5, { v: 0.045 })); },
      pop() { O(420, 0.06, { to: 840, v: 0.07, type: 'triangle' }); }, reel() { [0, 0.05, 0.1].forEach(a => N(0.03, 3000, 2200, 0.16, a)); }, bite() { N(0.25, 1800, 500, 0.4); O(700, 0.08, { v: 0.05 }); O(700, 0.08, { v: 0.05, at: 0.12 }); },
      stamp() { O(200, 0.1, { to: 60, v: 0.22 }); N(0.06, 1800, 700, 0.25); }, blip() { O(880, 0.05, { v: 0.05 }); },
      strike() { N(0.05, 6000, 3000, 0.3); N(0.08, 4000, 1500, 0.2, 0.04); }, fuse() { N(1.2, 2500, 5000, 0.18); }, crackle() { [0, 0.06, 0.15].forEach(a => N(0.03, 3500, 1200, 0.12 * Math.random() + 0.04, a)); },
      equip() { N(0.1, 1400, 500, 0.35); O(220, 0.1, { to: 330, v: 0.06, type: 'square' }); }, orb() { O(1100 + Math.random() * 500, 0.06, { v: 0.035, type: 'triangle' }); }, level() { [523, 659, 784, 1047].forEach((f, i) => O(f, 0.12, { v: 0.06, at: i * 0.06, type: 'triangle' })); },
      bow() { N(0.16, 1600, 500, 0.3); O(300, 0.08, { to: 520, v: 0.05, type: 'triangle' }); }, thud() { N(0.06, 900, 300, 0.35); }, enchant() { [0, 0.1, 0.2, 0.3].forEach((a, i) => O(700 + i * 260, 0.3, { v: 0.04, at: a, type: 'triangle' })); },
      smack() { N(0.08, 900, 300, 0.5); O(180, 0.08, { to: 90, v: 0.12 }); }, poof() { N(0.35, 2400, 300, 0.35); },
      growl() { O(90, 0.35, { to: 60, v: 0.14, type: 'sawtooth' }); N(0.3, 400, 200, 0.2); },
      hmm() { O(260, 0.14, { to: 200, v: 0.1, type: 'triangle' }); O(230, 0.2, { to: 280, v: 0.1, type: 'triangle', at: 0.13 }); },
      piston() { N(0.12, 700, 250, 0.4); O(120, 0.1, { to: 70, v: 0.1 }); },
      boom() { N(1.4, 900, 40, 0.9); N(0.4, 3000, 400, 0.5); O(70, 0.9, { to: 28, v: 0.45 }); }
    })[n]?.();
  },
  note(i) { this.tone(220 * 2 ** (i / 12), 0.5, { v: 0.12, type: 'triangle' }); this.tone(440 * 2 ** (i / 12), 0.25, { v: 0.03 }); },
  rain(v) { // one looping noise bed, faded in and out
    if (!this.ready()) return; const ac = this.ac;
    if (!this.wet) { if (!v) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(); this.wet = ac.createGain(); this.wet.gain.value = 0; s.buffer = this.buf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.4; s.connect(f).connect(this.wet).connect(this.out); s.start(); }
    this.wet.gain.setTargetAtTime(v * 0.13, ac.currentTime, 0.5);
  },
  // Slow generative chiptune: a chord loop with a wandering melody, softer at night
  startMusic() {
    if (this.playing || !this.ready()) return; this.playing = true;
    const chords = [[196, 247, 294, 370], [165, 196, 247, 294], [131, 165, 196, 247], [147, 185, 220, 294]], scale = [392, 440, 494, 587, 659, 784]; let bar = 0, step = 2;
    const next = () => {
      if (!document.hidden && this.music > 0 && this.ready()) {
        const c = chords[(bar >> 1) % 4], k = this.dark ? 0.5 : 1;
        for (let i = 0; i < 8; i++) if (i % 2 === 0 || Math.random() < 0.4) this.tone(c[(i * 3 + bar) % 4] * k, 0.7, { v: 0.05, type: 'triangle', at: i * 0.3, a: 0.02, music: true });
        this.tone(c[0] / 2 * k, 2.3, { v: 0.08, type: 'triangle', a: 0.08, music: true });
        if (bar % 8 < 6) for (let i = 0; i < 8; i += Math.random() < 0.5 ? 2 : 1) { if (Math.random() < 0.35) continue; step = Math.max(0, Math.min(5, step + (Math.random() * 5 | 0) - 2)); this.tone(scale[step] * k, 0.4, { v: 0.022, at: i * 0.3 + 0.01, a: 0.01, music: true }); }
        bar++;
      }
      setTimeout(next, 2400);
    };
    next();
  }
};
