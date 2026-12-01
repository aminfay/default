// enemy.js — kapal musuh: sekoci cepat (sloop), fregat berat, kapal dagang
// netral (lari, tidak menembak), dan pemburu bayaran (cepat, layar merah).
// Berpatroli di jalurnya; bila pemain mendekat, mereka mengejar, mengambil
// posisi tembak samping, lalu menembak balik. Tenggelam = emas + peti.
// Kapal dagang: menenggelamkannya memberi banyak muatan tapi memanggil
// pemburu bayaran — risiko vs hadiah (kriteria 2: kedalaman).

import { CFG, clamp, angleDiff, dist } from './config.js';

export class Enemy {
  constructor(type, x, y, rng) {
    this.type = type;
    this.cfg = CFG.ENEMY[type];
    this.x = x; this.y = y;
    this.heading = rng() * Math.PI * 2;
    this.speed = 0;
    this.hull = this.cfg.maxHull;
    this.maxHull = this.cfg.maxHull;
    this.state = 'patrol';
    this.reload = 1 + rng() * 2;
    this.waypoints = [];
    for (let i = 0; i < 3; i++) {
      this.waypoints.push({
        x: clamp(x + (rng() - 0.5) * 700, 120, CFG.WORLD_W - 120),
        y: clamp(y + (rng() - 0.5) * 700, 120, CFG.WORLD_H - 120),
      });
    }
    this.wp = 0;
    this.sinkT = 0;       // >0 saat tenggelam
    this.dead = false;
    this.flashT = 0;       // kilat putih saat kena tembak
    this.sailSlowT = 0;    // >0 saat layar dilumpuhkan tembakan Rantai
    this.crew = (CFG.ENEMY_CREW && CFG.ENEMY_CREW[type]) || 3; // awak musuh (Anggur membunuh)
    this.maxCrew = this.crew;
    // Kapten bernama + bounty (ditugaskan Game.reset): kapten tertangkap
    // = bounty emas + standing Admiralty. Boss = Raja Bajak Laut.
    this.captain = null;   // {name, bounty} atau null (kapal biasa)
    this.bounty = 0;       // emas bounty bila kapten/boss ini dikalahkan
    this.isBoss = false;   // true hanya untuk Raja Bajak Laut
    this.isLord = false;   // true untuk 4 Sea Lords (tipe 'lord')
    // Tembakan Api: kapal terbakar — damage berlanjut per detik.
    this.burnT = 0;        // detik api tersisa
    this.burnDps = 0;      // damage bakar per detik
    // Layar (SAILS) sebagai HP terpisah: Rantai merobek layar musuh,
    // layar rusak = musuh melambat (lihat sailSpeedMul).
    this.sails = CFG.SAILS_MAX;
    this.maxSails = CFG.SAILS_MAX;
  }

  // Pengali kecepatan dari kondisi layar: layar penuh = 1, hancur = 0,5.
  sailSpeedMul() {
    return CFG.SAILS_MIN_SPEED + (1 - CFG.SAILS_MIN_SPEED) * (this.sails / this.maxSails);
  }

  update(dt, player, world) {
    if (this.dead) return;
    this.flashT = Math.max(0, this.flashT - dt);
    this.sailSlowT = Math.max(0, this.sailSlowT - dt);
    if (this.sinkT > 0) {
      this.sinkT += dt;
      if (this.sinkT > 2.2) this.dead = true;
      return;
    }
    // Tembakan Api: kapal terbakar — lambung terkikis per detik.
    if (this.burnT > 0) {
      this.burnT -= dt;
      this.hull -= this.burnDps * dt;
      this.flashT = 0.12;
      if (this.hull <= 0) {
        this.hull = 0;
        this.sinkT = 0.001;
        return;
      }
    }
    this.reload = Math.max(0, this.reload - dt);

    const dPlayer = dist(this.x, this.y, player.x, player.y);
    // Kapal kawal (kontrak escort): TIDAK lari dari pemain — ia berlayar
    // perlahan menuju pelabuhan tujuan (escortDest) sampai tiba di sana.
    // Kontrak gagal bila kapal ini tenggelam sebelum tiba.
    if (this.escortDest) {
      const toDest = Math.atan2(this.escortDest.y - this.y, this.escortDest.x - this.x);
      const dh = angleDiff(toDest, this.heading);
      this.heading += clamp(dh, -this.cfg.turnRate * dt, this.cfg.turnRate * dt);
      const targetSpeed = this.cfg.maxSpeed * 0.6 * this.sailSpeedMul();
      this.speed += clamp(targetSpeed - this.speed, -60 * dt, 45 * dt);
      this.x += Math.cos(this.heading) * this.speed * dt;
      this.y += Math.sin(this.heading) * this.speed * dt;
      this.x = clamp(this.x, 60, CFG.WORLD_W - 60);
      this.y = clamp(this.y, 60, CFG.WORLD_H - 60);
      for (const isl of world.islands) {
        const dx = this.x - isl.x, dy = this.y - isl.y;
        const d = Math.hypot(dx, dy);
        const min = isl.r + this.cfg.radius - 4;
        if (d < min && d > 0.01) {
          this.x = isl.x + (dx / d) * min;
          this.y = isl.y + (dy / d) * min;
          this.heading += Math.PI * 0.7 * dt * 4;
        }
      }
      return;
    }
    // Kapal dagang tidak pernah mengejar: ia lari menjauhi pemain.
    // Kapal Hantu (kelas pemain): musuh sulit melihatmu — jarak kejar -30%.
    const chaseR = player.shipKey === 'ghostship' ? 560 * CFG.GHOST_CHASE_MUL : 560;
    if (this.type === 'merchant') {
      this.state = dPlayer < 520 ? 'flee' : 'patrol';
    } else {
      this.state = dPlayer < chaseR ? 'chase' : 'patrol';
    }

    let targetHeading;
    if (this.state === 'flee') {
      // Lari menjauhi pemain dengan kecepatan penuh.
      targetHeading = Math.atan2(this.y - player.y, this.x - player.x);
    } else if (this.state === 'chase') {
      // Kejar sambil berusaha berada di samping pemain (posisi broadside).
      const toPlayer = Math.atan2(player.y - this.y, player.x - this.x);
      const side = angleDiff(player.heading, toPlayer) > 0 ? 1 : -1;
      const broadside = player.heading + side * Math.PI / 2;
      const aim = Math.atan2(
        (player.y + Math.sin(broadside) * 200) - this.y,
        (player.x + Math.cos(broadside) * 200) - this.x,
      );
      targetHeading = dPlayer > 320 ? toPlayer : aim;
    } else {
      const wp = this.waypoints[this.wp];
      targetHeading = Math.atan2(wp.y - this.y, wp.x - this.x);
      if (dist(this.x, this.y, wp.x, wp.y) < 60) this.wp = (this.wp + 1) % this.waypoints.length;
    }

    const dh = angleDiff(targetHeading, this.heading);
    this.heading += clamp(dh, -this.cfg.turnRate * dt, this.cfg.turnRate * dt);
    // Layar lumpuh (tembakan Rantai): kecepatan maksimum turun 40%.
    // Layar rusak (HP layar rendah): kecepatan turun sampai 50%.
    const slowMul = this.sailSlowT > 0 ? (CFG.SHOT_TYPES.chain.slow || 0.6) : 1;
    const targetSpeed = (this.state === 'chase' ? this.cfg.maxSpeed
      : this.state === 'flee' ? this.cfg.maxSpeed
      : this.cfg.maxSpeed * 0.55) * slowMul * this.sailSpeedMul();
    this.speed += clamp(targetSpeed - this.speed, -60 * dt, 45 * dt);
    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    this.x = clamp(this.x, 60, CFG.WORLD_W - 60);
    this.y = clamp(this.y, 60, CFG.WORLD_H - 60);

    // Jangan menabrak pulau.
    for (const isl of world.islands) {
      const dx = this.x - isl.x, dy = this.y - isl.y;
      const d = Math.hypot(dx, dy);
      const min = isl.r + this.cfg.radius - 4;
      if (d < min && d > 0.01) {
        this.x = isl.x + (dx / d) * min;
        this.y = isl.y + (dy / d) * min;
        this.heading += Math.PI * 0.7 * dt * 4;
      }
    }
  }

  // Coba menembak pemain bila berada dalam jangkauan dan di sisi kapal.
  // Mengembalikan daftar bola meriam baru, atau null.
  // Awak habis (tembakan Anggur) = meriam bungkam, tak bisa menembak.
  tryFire(player) {
    if (this.dead || this.sinkT > 0 || this.reload > 0 || this.crew <= 0) return null;
    const d = dist(this.x, this.y, player.x, player.y);
    if (d > this.cfg.range) return null;
    const toPlayer = Math.atan2(player.y - this.y, player.x - this.x);
    // Pemain harus kira-kira di samping kapal (sudut broadside).
    const rel = Math.abs(angleDiff(toPlayer, this.heading));
    if (Math.abs(rel - Math.PI / 2) > 0.55) return null;
    const side = angleDiff(toPlayer, this.heading) > 0 ? 1 : -1;
    const dir = this.heading + side * Math.PI / 2;
    const balls = [];
    // Boss Raja Bajak Laut: 10 meriam sekali tembak — sesuai julukannya.
    // Sea Lord: 8 meriam sekali tembak.
    const n = this.type === 'boss' ? 10 : this.type === 'lord' ? 8 : this.type === 'frigate' ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * 0.07;
      const a = dir + spread;
      balls.push({
        x: this.x + Math.cos(dir) * (this.cfg.radius + 4),
        y: this.y + Math.sin(dir) * (this.cfg.radius + 4),
        vx: Math.cos(a) * 480,
        vy: Math.sin(a) * 480,
        life: this.cfg.range / 480 + 0.1,
        from: 'enemy', dmg: this.cfg.cannonDamage,
      });
    }
    this.reload = this.cfg.reload;
    return balls;
  }

  takeDamage(dmg, kind = 'round') {
    if (this.sinkT > 0) return;
    this.hull -= dmg;
    this.flashT = 0.15;
    // Layar sebagai HP terpisah: Rantai merobek layar (2x damage),
    // Bola/Anggur merusak layar 30% dari damage. Layar rusak = musuh
    // melambat — Rantai jadi senjata taktis, bukan cuma efek sementara.
    const sailMul = kind === 'chain' ? CFG.SAILS_CHAIN_MUL : CFG.SAILS_SHOT_MUL;
    this.sails = Math.max(0, this.sails - dmg * sailMul);
    // Efek jenis tembakan: Rantai melumpuhkan layar, Anggur membunuh awak.
    if (kind === 'chain') this.sailSlowT = CFG.SHOT_TYPES.chain.slowDur || 6;
    if (kind === 'grape') this.crew = Math.max(0, this.crew - (CFG.SHOT_TYPES.grape.crewKill || 1));
    if (this.hull <= 0) {
      this.hull = 0;
      this.sinkT = 0.001;
    }
  }
}
