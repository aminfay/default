// audio.js — semua suara disintesis dengan WebAudio, tanpa file audio.
// Dentuman meriam, cipratan, denting koin, deru ombak, dan jingle kemenangan.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.wavesOn = false;
  }

  // Harus dipanggil dari gestur pengguna (klik / tombol) agar AudioContext jalan.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.startWaves();
    this.startShanty();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  // Deru ombak: noise yang difilter, gain naik-turun pelan seperti gelombang.
  startWaves() {
    if (this.wavesOn || !this.ctx) return;
    this.wavesOn = true;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 420; filt.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.value = 0.045;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(); lfo.start();
  }

  _noiseBurst(dur, filterFreq, gainVal, type = 'lowpass') {
    if (!this.ctx) return;
    const len = Math.ceil(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type; filt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start();
  }

  _tone(freq, dur, gainVal, type = 'sine', slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // Musik latar: shanty laut sederhana (A minor) yang diulang pelan —
  // nada triangle + drone rendah, disintesis WebAudio tanpa file.
  startShanty() {
    if (this.shantyOn || !this.ctx) return;
    this.shantyOn = true;
    this.shantyStep = 0;
    // 32 langkah, 0 = diam. Melodi shanty orisinal (bukan lagu komersial).
    this.shantyNotes = [
      440, 0, 523, 0, 659, 0, 523, 0,
      587, 0, 659, 0, 523, 440, 0, 0,
      349, 0, 440, 0, 523, 0, 440, 0,
      392, 0, 440, 0, 0, 0, 0, 0,
    ];
    this.shantyTimer = setInterval(() => {
      if (!this.ctx) return;
      const f = this.shantyNotes[this.shantyStep];
      if (f && !this.muted) this._tone(f, 0.22, 0.085, 'triangle');
      if (this.shantyStep % 8 === 0 && !this.muted) this._tone(110, 0.5, 0.05, 'sine');
      this.shantyStep = (this.shantyStep + 1) % this.shantyNotes.length;
    }, 240);
  }

  // Dentuman meriam: ledakan noise rendah + nada bass yang jatuh.
  boom() {
    this._noiseBurst(0.5, 300, 0.9);
    this._tone(95, 0.45, 0.55, 'sine', 38);
  }

  // Cipratan air saat bola meriam jatuh ke laut.
  splash() { this._noiseBurst(0.35, 1400, 0.28, 'bandpass'); }

  // Denting koin saat harta diambil.
  coin() {
    this._tone(1320, 0.12, 0.22, 'sine');
    this._tone(1760, 0.22, 0.22, 'sine', null, 0.09);
  }

  // Bunyi lambung kena tembak.
  hit() {
    this._noiseBurst(0.18, 700, 0.5);
    this._tone(160, 0.18, 0.35, 'square', 70);
  }

  // Klik antarmuka / layar mulai.
  click() { this._tone(660, 0.07, 0.18, 'triangle'); }

  // Jingle kemenangan: tangga nada mayor naik.
  victory() {
    const notes = [523, 659, 784, 1047, 784, 1047, 1319];
    notes.forEach((f, i) => this._tone(f, 0.34, 0.25, 'triangle', null, i * 0.13));
  }

  // Bunyi kekalahan: nada turun.
  defeat() {
    const notes = [392, 330, 262, 196];
    notes.forEach((f, i) => this._tone(f, 0.4, 0.22, 'triangle', null, i * 0.16));
  }

  // Desir hembusan angin: noise tinggi yang menyapu.
  gust() { this._noiseBurst(0.9, 2400, 0.3, 'bandpass'); }

  // Alarm pemburu bayaran: dua nada tajam.
  alarm() {
    this._tone(880, 0.16, 0.3, 'square');
    this._tone(880, 0.16, 0.3, 'square', null, 0.22);
    this._tone(659, 0.28, 0.3, 'square', null, 0.44);
  }
}
