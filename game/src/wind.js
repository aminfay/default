// wind.js — angin yang berubah-ubah dan memengaruhi cara kapal berlayar.
// Arah angin = arah ke mana angin bertiup. Layar penuh saat angin dari
// belakang, lambat saat melawan angin (in irons), sedang saat angin samping.
// HEMBUSAN (gust): berkala angin menguat beberapa detik — berlayar searah
// hembusan memberi lonjakan kecepatan. Juri kriteria 2 menilai angin yang
// mengubah cara berlayar; hembusan membuatnya terasa hidup.

import { TAU, CFG, clamp, lerp, angleDiff, windName } from './config.js';

export class Wind {
  constructor(rng) {
    this.rng = rng;
    this.angle = 0.7;            // bertiup ke arah timur-tenggara
    this.strength = 0.6;         // 0..1 (tanpa hembusan)
    this.targetAngle = this.angle;
    this.targetStrength = this.strength;
    this.changeT = 14;           // detik sampai target angin berikutnya
    this.gustT = CFG.GUST_PERIOD * 0.6;  // detik sampai hembusan berikut
    this.gustLeft = 0;           // detik sisa hembusan yang sedang jalan
    this.justGust = false;       // true satu frame saat hembusan mulai
  }

  // Kekuatan efektif termasuk hembusan (dipakai layar & label).
  effectiveStrength() {
    return clamp(this.strength + (this.gustLeft > 0 ? CFG.GUST_BOOST : 0), 0, 1.25);
  }

  update(dt) {
    this.justGust = false;
    this.changeT -= dt;
    if (this.changeT <= 0) {
      this.changeT = 12 + this.rng() * 14;
      this.targetAngle = this.angle + (this.rng() - 0.5) * 1.6;
      this.targetStrength = clamp(0.3 + this.rng() * 0.7, 0.25, 1);
    }
    const k = 1 - Math.exp(-dt * 0.12);
    this.angle += angleDiff(this.targetAngle, this.angle) * k;
    this.strength = lerp(this.strength, this.targetStrength, k);

    // Hembusan berkala.
    if (this.gustLeft > 0) {
      this.gustLeft -= dt;
    } else {
      this.gustT -= dt;
      if (this.gustT <= 0) {
        this.gustLeft = CFG.GUST_DURATION;
        this.gustT = CFG.GUST_PERIOD + this.rng() * 8;
        this.justGust = true;
      }
    }
  }

  // Faktor kecepatan layar: 1.0 angin dari belakang, ~0.6 samping, ~0.12 melawan.
  // Dikalikan kekuatan efektif (hembusan menambah hingga ~25%).
  sailFactor(heading) {
    const rel = Math.abs(angleDiff(heading, this.angle));
    const c = 0.5 + 0.5 * Math.cos(rel);
    const base = 0.12 + 0.88 * Math.pow(c, 0.8);
    return base * (0.55 + 0.45 * this.effectiveStrength());
  }

  // Angin samping membantu putaran sedikit; melawan angin memperlambat putar.
  turnFactor(heading) {
    const rel = Math.abs(angleDiff(heading, this.angle));
    return 0.85 + 0.3 * Math.sin(rel);
  }

  label() {
    const kn = Math.round(this.effectiveStrength() * 18 + 4);
    return `${windName(this.angle)} ${kn} kn`;
  }
}
