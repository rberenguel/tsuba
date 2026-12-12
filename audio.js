const SAMPLE_FILES = {
  clangs: [
    './sfx/clang-1.mp3',
    './sfx/clang-2.mp3',
    './sfx/clash-1.mp3',
    './sfx/clash-2.mp3',
    './sfx/clash-3.mp3'
  ],
  grunts: [
    './sfx/grunt-1.mp3',
    './sfx/grunt-2.mp3',
    './sfx/grunt-3.mp3',
    './sfx/grunt-4.mp3'
  ],
  die: ['./sfx/die.mp3'],
  wind: ['./sfx/wind.mp3']
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.samples = { clangs: [], grunts: [], die: [], wind: [] };
    this.samplesLoading = false;
    this.windGain = null;
    this.windStarted = false;
    this.masterGain = null;
    this.captureDest = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1.0;
      this.masterGain.connect(this.ctx.destination);
      this._createNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (!this.samplesLoading) {
      this.samplesLoading = true;
      this._loadSamples();
    }
    this._syncWindMute();
  }

  _outNode() {
    return this.masterGain || this.ctx?.destination;
  }

  getCaptureAudioStream() {
    if (!this.ctx || !this.masterGain || typeof this.ctx.createMediaStreamDestination !== 'function') {
      return null;
    }
    if (!this.captureDest) {
      this.captureDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.captureDest);
    }
    return this.captureDest.stream;
  }

  setMuted(flag) {
    this.muted = flag;
    this._syncWindMute();
  }

  _syncWindMute() {
    if (!this.windGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.cancelScheduledValues(t);
    this.windGain.gain.setTargetAtTime(this.muted ? 0.0 : 0.16, t, 0.3);
  }

  async _loadSamples() {
    if (!this.ctx) return;
    const loadGroup = async (key, urls) => {
      const results = await Promise.all(
        urls.map(async (url) => {
          try {
            const resp = await fetch(url);
            if (!resp.ok) return null;
            const arr = await resp.arrayBuffer();
            return await this.ctx.decodeAudioData(arr);
          } catch (_) {
            return null;
          }
        })
      );
      this.samples[key] = results.filter(Boolean);
      if (key === 'wind' && this.samples.wind.length > 0 && !this.windStarted) {
        this._startWindLoop();
      }
    };

    await Promise.all(
      Object.entries(SAMPLE_FILES).map(([k, urls]) => loadGroup(k, urls))
    );
  }

  _startWindLoop() {
    if (!this.ctx || !this.samples.wind.length || this.windStarted) return;
    this.windStarted = true;
    const src = this.ctx.createBufferSource();
    src.buffer = this.samples.wind[0];
    src.loop = true;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.16;

    src.connect(gain);
    gain.connect(this._outNode());
    src.start();
    this.windGain = gain;
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.5;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  _ready() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  _playBuffer(buf, { gain = 0.7, rate = 1.0 } = {}) {
    if (!this._ready() || !buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this._outNode());
    src.start();
    return true;
  }

  _pick(list) {
    if (!list || !list.length) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  playWhoosh(_power = 1.0, _isEnemy = false) {
    // Removed synthetic white-noise slash whoosh
  }

  // quality: 'perfect' (crisp ringing clang) | 'glance' (light scrape/deflect) | 'heavy' (low overpowered clang)
  playParry(quality = 'perfect') {
    if (!this._ready()) return;
    if (quality === true) quality = 'perfect';
    if (quality === false) quality = 'glance';

    const buf = this._pick(this.samples.clangs);
    if (buf) {
      if (quality === 'perfect') {
        this._playBuffer(buf, { gain: 0.85, rate: 1.02 + Math.random() * 0.12 });
      } else if (quality === 'heavy') {
        this._playBuffer(buf, { gain: 0.92, rate: 0.78 + Math.random() * 0.10 });
      } else {
        this._playBuffer(buf, { gain: 0.48, rate: 1.16 + Math.random() * 0.14 });
      }
      return;
    }

    // Fallback metallic synth if samples are still loading
    const t = this.ctx.currentTime;
    const freqs = quality === 'heavy' ? [540, 1020, 1710] : [1220, 2480, 3810];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11 / (1 + idx * 0.5), t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);
      osc.connect(g);
      g.connect(this._outNode());
      osc.start(t);
      osc.stop(t + 0.40);
    });
  }

  playCut(heavy = false) {
    if (!this._ready()) return;
    // Real combat grunt sample (no synthetic white-noise hiss)
    const grunt = this._pick(this.samples.grunts);
    if (grunt) {
      this._playBuffer(grunt, {
        gain: heavy ? 0.66 : 0.42,
        rate: heavy ? (0.86 + Math.random() * 0.14) : (0.98 + Math.random() * 0.14)
      });
    }
  }

  playDeath() {
    if (!this._ready()) return;
    const dieBuf = this._pick(this.samples.die);
    if (dieBuf) {
      this._playBuffer(dieBuf, { gain: 0.78, rate: 0.96 + Math.random() * 0.08 });
    } else {
      this.playCut(true);
    }
  }

  // Resonant crystalline / luminous-plate fracture & shatter SFX for Shura armored mode
  playArmorCrack(isShatter = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Layer 1: Crisp steel-on-plate impact transient from real clash sample pitched bright
    const clashBuf = this._pick(this.samples.clashes) || this._pick(this.samples.clangs);
    if (clashBuf) {
      this._playBuffer(clashBuf, {
        gain: isShatter ? 0.52 : 0.42,
        rate: isShatter ? (1.38 + Math.random() * 0.14) : (1.55 + Math.random() * 0.18)
      });
    }

    // Layer 2: Crystalline porcelain/glassy resonant overtones (cracking luminous plate shell)
    const freqs = isShatter
      ? [1480, 2240, 3160, 4420, 5680]
      : [1860, 2940, 4120];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      const jitter = (Math.random() - 0.5) * 90;
      const delay = isShatter ? idx * 0.016 : idx * 0.006;
      osc.frequency.setValueAtTime(f + jitter, t + delay);
      osc.frequency.exponentialRampToValueAtTime((f + jitter) * (isShatter ? 0.82 : 0.94), t + delay + (isShatter ? 0.34 : 0.18));
      const g = this.ctx.createGain();
      const peak = (isShatter ? 0.11 : 0.085) / (1 + idx * 0.35);
      g.gain.setValueAtTime(0.0008, t + delay);
      g.gain.linearRampToValueAtTime(peak, t + delay + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + delay + (isShatter ? 0.38 : 0.20));
      osc.connect(g);
      g.connect(this._outNode());
      osc.start(t + delay);
      osc.stop(t + delay + (isShatter ? 0.40 : 0.22));
    });

    // Layer 3: On full shatter, cascading glass-shard scatter + deep spirit-burst sub thump
    if (isShatter) {
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(125, t);
      sub.frequency.exponentialRampToValueAtTime(38, t + 0.24);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.24, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      sub.connect(sg);
      sg.connect(this._outNode());
      sub.start(t);
      sub.stop(t + 0.28);

      // Airy high-pass crystalline burst hiss
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3400, t);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, t);
      ng.gain.linearRampToValueAtTime(0.14, t + 0.015);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(this._outNode());
      src.start(t);
      src.stop(t + 0.34);
    }
  }

  playStep(intensity = 0.6) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620 + Math.random() * 260, t);
    bp.Q.value = 1.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.06 * Math.min(1.2, intensity), t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
    src.connect(bp);
    bp.connect(g);
    g.connect(this._outNode());
    src.start(t);
    src.stop(t + 0.095);
  }

  playHeartbeat(intensity = 0.5) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const vol = 0.15 * Math.min(1, intensity);
    [0, 0.17].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 54, t + offset);
      osc.frequency.exponentialRampToValueAtTime(30, t + offset + 0.13);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(vol * (idx === 0 ? 1 : 0.72), t + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.15);
      osc.connect(g);
      g.connect(this._outNode());
      osc.start(t + offset);
      osc.stop(t + offset + 0.16);
    });
  }

  playGlint() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3600, t);
    hp.frequency.exponentialRampToValueAtTime(2200, t + 0.075);
    hp.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.08);
    src.connect(hp);
    hp.connect(g);
    g.connect(this._outNode());
    src.start(t);
    src.stop(t + 0.09);
  }

  playDash() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(190, t + 0.14);
    lp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    src.connect(lp);
    lp.connect(g);
    g.connect(this._outNode());
    src.start(t);
    src.stop(t + 0.16);
  }

  playTaiko() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(112, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(g);
    g.connect(this._outNode());
    osc.start(t);
    osc.stop(t + 0.68);
  }
}
