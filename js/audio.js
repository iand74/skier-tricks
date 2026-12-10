// Sound engine: real recorded samples (see CREDITS.md), mixed with Web Audio.
// Loops: carve (snow slide), wind, storm. One-shots: swoosh, land, crash, cheer, scrape.
const FILES = ['carve', 'wind', 'storm', 'swoosh', 'land', 'crash', 'cheer', 'scrape'];

export class SkiAudio {
  constructor() { this.ctx = null; this.buf = {}; this.loops = {}; this.ready = false; this.muted = false; }

  // must be called from a user gesture (tap / key press)
  async unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    await Promise.all(FILES.map(async n => {
      try { const r = await fetch(`sounds/${n}.mp3`); this.buf[n] = await this.ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('sound', n, e); }
    }));
    // carve loop runs through a low-pass so straight gliding is soft and hard carving is crisp
    this.carveFilter = this.ctx.createBiquadFilter(); this.carveFilter.type = 'lowpass'; this.carveFilter.frequency.value = 900; this.carveFilter.Q.value = 0.7;
    this.carveFilter.connect(this.master);
    this.windFilter = this.ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.4;
    this.windFilter.connect(this.master);
    this.loops.carve = this._loop('carve', this.carveFilter);
    this.loops.wind = this._loop('wind', this.windFilter);
    this.loops.storm = this._loop('storm', this.master);
    this.ready = true;
  }

  _loop(name, dest) {
    const b = this.buf[name]; if (!b) return null;
    const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true;
    src.loopStart = 0.05; src.loopEnd = b.duration - 0.05; // skip mp3 encoder padding
    const g = this.ctx.createGain(); g.gain.value = 0; src.connect(g).connect(dest); src.start(0, Math.random() * b.duration * 0.5);
    return { src, g };
  }

  play(name, { vol = 1, rate = 1, offset = 0, dur } = {}) {
    if (!this.ready || !this.buf[name]) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.buf[name]; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol; s.connect(g).connect(this.master);
    s.start(0, offset, dur);
  }

  // called every frame with the skier's state
  update({ speed, carve, grounded, crouch, weatherWind, weatherStorm }) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, k = 0.08;
    const v = Math.min(1, speed / 25);
    const L = this.loops;
    if (L.carve) {
      const on = grounded ? 1 : 0;
      L.carve.g.gain.setTargetAtTime(on * (0.15 + v * 0.55 + carve * 0.5), t, k);
      L.carve.src.playbackRate.setTargetAtTime(0.75 + v * 0.45 + carve * 0.15, t, k);
      this.carveFilter.frequency.setTargetAtTime(700 + carve * 6000 + v * 1500, t, k);
    }
    if (L.wind) {
      L.wind.g.gain.setTargetAtTime(0.05 + v * 0.5 * (crouch ? 1.2 : 1) + weatherWind * 0.25 + (grounded ? 0 : 0.15), t, 0.2);
      this.windFilter.frequency.setTargetAtTime(400 + v * 1400, t, 0.2);
    }
    if (L.storm) L.storm.g.gain.setTargetAtTime(weatherStorm * 0.55, t, 0.5);
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.9; }
}
