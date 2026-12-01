// ship.js — kapal pemain: galion "Ombak Harta".
// Fisika layar (angin, muatan, awak), meriam kiri/kanan, dan status kru/muatan.

import { CFG, clamp, angleDiff, shipCargoCap, seaAt } from './config.js';

// Jenis muatan & nilainya tinggal di CFG.CARGO (nilai + berat per unit).
// Peti mengambang berisi Emas Batangan — paling berharga, paling berat.

export class Player {
  constructor(x, y, heading, shipKey = 'brig') {
    this.shipKey = CFG.SHIPS[shipKey] ? shipKey : 'brig';
    const S = CFG.SHIPS[this.shipKey];
    this.shipName = S.name;
    this.x = x; this.y = y;
    this.heading = heading;
    this.speed = 0;
    this.radius = S.radius;
    this.hull = S.maxHull;
    this.maxHull = S.maxHull;
    // Layar (SAILS) sebagai HP terpisah: layar rusak = kapal melambat
    // (lihat sailSpeedMul). Kru (CREW) sudah HP terpisah: jumlah awak.
    this.sails = CFG.SAILS_MAX;
    this.maxSails = CFG.SAILS_MAX;
    // Kemampuan kelas (FINAL): Pinisi Rempah muatan +50%, Kapal Perang
    // awak +2, Kapal Wako awak +1 — diterapkan di sini supaya kartu pilih
    // kapal & panel menampilkan angka efektif yang sama.
    this.crew = S.startCrew + (this.shipKey === 'warship' ? CFG.WARSHIP_CREW_BONUS : 0)
      + (this.shipKey === 'wako' ? CFG.WAKO_CREW_BONUS : 0);
    this.gold = 0;
    this.deliveredGold = 0;
    this.cargo = [];              // daftar {type, n}
    this.cargoCap = shipCargoCap(this.shipKey);
    // Burst kecepatan (Sekoci Elang & Pinisi Rempah): Shift = lonjakan
    // singkat, lalu isi ulang. burstT = sisa detik burst aktif,
    // burstCd = sisa detik isi ulang.
    this.burstT = 0;
    this.burstCd = 0;
    this.sailFull = true;        // true = layar penuh, false = setengah layar
    this.reloadPort = 0;         // detik sampai meriam kiri siap
    this.reloadStar = 0;         // detik sampai meriam kanan siap
    this.recoil = 0;             // dorongan mundur sesaat setelah menembak
    this.recoilDir = 0;
    this.collectT = 0;           // progres mengambil harta pulau
    this.collectIsland = null;
    this.invulnT = 0;
    this.sinkT = 0;
    this.stormSlow = false;      // true saat di dalam badai
    this.shotType = 'round';     // jenis tembakan meriam (1/2/3): Bola/Rantai/Anggur
    this.officers = [];          // perwira yang direkrut (gunner/navigator/doctor/purser)
    this.recruitedCaptains = []; // kapten musuh yang ditangkap hidup-hidup lalu direkrut jadi Perwira (mekanik signature: +5% meriam tiap kapten)
    // Kru bernama + moral (riset pakar: kru adalah jantung game).
    // Barque Pelaut: awak veteran — semangat awal +15.
    this.morale = CFG.MORALE_START + (this.shipKey === 'barque' ? CFG.BARQUE_MORALE_BONUS : 0);
    this.crewNames = CFG.CREW_NAMES.slice(0, this.crew);
    // 18 refits (FINAL++): semua dimulai belum dibeli — diisi dari
    // CFG.UPGRADE_ORDER supaya daftar refit selalu lengkap & konsisten.
    this.upgrades = {};
    for (const k of CFG.UPGRADE_ORDER) this.upgrades[k] = false;
    this.ramCd = 0;              // isi ulang tabrakan Haluan Baja (detik)
  }

  hasOfficer(id) { return this.officers.includes(id); }

  // --- Kemampuan kelas kapal (FINAL) ---
  // Burst kecepatan: Shift memicu lonjakan 3 detik (isi ulang 12 detik).
  // Sekoci Elang selalu bisa burst; Pinisi Rempah hanya saat palka kosong.
  // Mengembalikan true bila burst berhasil dipicu.
  triggerBurst() {
    if (this.shipKey !== 'sloop' && this.shipKey !== 'pinisi') return false;
    if (this.burstT > 0 || this.burstCd > 0) return false;
    if (this.shipKey === 'pinisi' && this.cargoCount() > 0) return false;
    this.burstT = CFG.BURST.DURATION;
    this.burstCd = CFG.BURST.DURATION + CFG.BURST.COOLDOWN;
    return true;
  }

  // Sekoci Elang kecil & sulit ditembak: 15% bola meriam musuh meleset.
  tryDodge() {
    if (this.shipKey !== 'sloop') return false;
    return Math.random() < CFG.SLOOP_DODGE;
  }

  // Damage masuk: Galion Raksasa berlapis baja — damage -25%.
  // Jong Nusantara: sekat kedap — damage masuk -15%.
  // Mengembalikan lambung sesudah damage (0 bila karam).
  takeDamage(dmg) {
    let eff = this.shipKey === 'galleon' ? dmg * CFG.GALLEON_ARMOR_MUL : dmg;
    if (this.shipKey === 'jong') eff *= CFG.JONG_ARMOR_MUL;
    this.hull = Math.max(0, this.hull - eff);
    return this.hull;
  }

  // Layar rusak: kurangi HP layar (tidak di bawah 0).
  damageSails(n) {
    this.sails = Math.max(0, this.sails - n);
    return this.sails;
  }

  // Pengali kecepatan dari kondisi layar: layar penuh = 1, layar hancur
  // = 0,5. Layar rusak terasa langsung di kemudi.
  sailSpeedMul() {
    return CFG.SAILS_MIN_SPEED + (1 - CFG.SAILS_MIN_SPEED) * (this.sails / this.maxSails);
  }

  // Satu baris status kemampuan untuk HUD: nama + keadaan aktif.
  abilityStatus() {
    const S = CFG.SHIPS[this.shipKey];
    const name = S.abilityName;
    if (this.shipKey === 'sloop' || this.shipKey === 'pinisi') {
      if (this.burstT > 0) return `${name}: BURST AKTIF ${this.burstT.toFixed(1)} dtk!`;
      if (this.burstCd > 0) return `${name}: isi ulang ${Math.ceil(this.burstCd)} dtk`;
      if (this.shipKey === 'pinisi' && this.cargoCount() > 0) return `${name}: Burst butuh palka kosong`;
      return `${name}: SIAP (Shift)`;
    }
    if (this.shipKey === 'brig') return `${name}: isi meriam -20%`;
    if (this.shipKey === 'galleon') return `${name}: dmg -25% · meriam +20%`;
    if (this.shipKey === 'caravel') return `${name}: jangkauan +30%`;
    if (this.shipKey === 'warship') return `${name}: boarding +25% · awak +2`;
    if (this.shipKey === 'ghostship') return `${name}: musuh -30% jarak kejar`;
    if (this.shipKey === 'merchantman') return `${name}: muatan +100% · 5 bola`;
    if (this.shipKey === 'jong') return `${name}: dmg -15% · palka 20`;
    if (this.shipKey === 'clipper') return `${name}: searah angin +20%`;
    if (this.shipKey === 'monitor') return `${name}: meriam +30% · isi lambat`;
    if (this.shipKey === 'barque') return `${name}: semangat +15 · isi -10%`;
    if (this.shipKey === 'junk') return `${name}: searah angin +10%`;
    if (this.shipKey === 'wako') return `${name}: boarding +20% · awak +1`;
    return name;
  }

  // Kekuatan boarding: awak + semangat/25 — Kapal Perang +25%,
  // Kapal Wako +20%.
  boardingPower() {
    const base = this.crew + this.morale / 25;
    if (this.shipKey === 'warship') return base * CFG.WARSHIP_BOARD_MUL;
    if (this.shipKey === 'wako') return base * CFG.WAKO_BOARD_MUL;
    return base;
  }

  // Jangkauan meriam: dasar + Meriam Panjang (+80) — Karavel +30%.
  cannonRange() {
    const base = CFG.PLAYER.cannonRange + (this.upgrades.range ? CFG.RANGE_BONUS : 0);
    return this.shipKey === 'caravel' ? Math.round(base * CFG.CARAVEL_RANGE_MUL) : base;
  }

  cargoCount() { return this.cargo.reduce((s, c) => s + c.n, 0); }
  cargoFull() { return this.cargoCount() >= this.cargoCap; }

  // Total nilai jual seluruh muatan di palka (emas bila dijual di pelabuhan).
  cargoValue() {
    return this.cargo.reduce((s, c) => s + c.n * (CFG.CARGO[c.type]?.value || 0), 0);
  }

  // Total berat muatan — Emas Batangan berat 2. Palka berat = kapal lambat.
  cargoWeight() {
    return this.cargo.reduce((s, c) => s + c.n * (CFG.CARGO[c.type]?.weight || 1), 0);
  }

  // Tambah muatan; `type` boleh dipaksa (peti = Emas Batangan), kalau tidak
  // diisi jenisnya acak. Mengembalikan jumlah unit yang berhasil masuk.
  addCargo(n, type = null) {
    let left = n;
    while (left > 0 && !this.cargoFull()) {
      const t = type || CFG.CARGO_TYPES[Math.floor(Math.random() * CFG.CARGO_TYPES.length)];
      let slot = this.cargo.find((c) => c.type === t);
      if (!slot) { slot = { type: t, n: 0 }; this.cargo.push(slot); }
      slot.n += 1;
      left -= 1;
    }
    return n - left;
  }

  reloadTime() {
    // Moral kru memengaruhi kecepatan isi meriam: moral 100 → 0.7x,
    // moral 0 → 1.3x. Kru yang tidak diurus menembak dengan malas.
    // Pengisi Cepat (upgrade) memangkas 0.4 detik.
    // Kemampuan kelas: Brig Ombak isi 20% lebih cepat, Karavel Meriam
    // 15% lebih lambat (meriamnya lebih besar), Kapal Monitor 20% lebih
    // lambat (meriam raksasa), Barque Pelaut 10% lebih cepat (awak veteran).
    const moraleFactor = 1.3 - (this.morale / 100) * 0.6;
    const base = Math.max(CFG.PLAYER.reloadMin, CFG.PLAYER.reloadBase - this.crew * CFG.PLAYER.reloadPerCrew);
    const fast = this.upgrades.reload ? CFG.RELOAD_BONUS : 0;
    let t = Math.max(CFG.PLAYER.reloadMin, (base - fast)) * moraleFactor;
    if (this.shipKey === 'brig') t *= CFG.BRIG_RELOAD_MUL;
    if (this.shipKey === 'caravel') t *= CFG.CARAVEL_RELOAD_MUL;
    if (this.shipKey === 'monitor') t *= CFG.MONITOR_RELOAD_MUL;
    if (this.shipKey === 'barque') t *= CFG.BARQUE_RELOAD_MUL;
    return t;
  }

  // Nama + peran tiap awak untuk panel kru (deterministik per jumlah awak).
  crewList() {
    return this.crewNames.slice(0, this.crew).map((name, i) => ({
      name,
      role: i === 0 ? 'Nahkoda' : CFG.CREW_ROLES[(i - 1) % CFG.CREW_ROLES.length],
    }));
  }

  // Kecepatan maksimum saat ini: KELAS KAPAL + angin + BERAT muatan +
  // setelan layar + upgrade Layar Sutra (+15%) + Layar Perak (+15%) +
  // Navigator (+10%) + badai (×0,6, atau ×0,85 bila punya Layar Badai) +
  // BURST (×1,6) + KONDISI LAYAR (layar rusak = lambat, min ×0,5) +
  // ARUS LAUT SULAWESI (+10% di wilayah itu).
  maxSpeedNow(wind) {
    const S = CFG.SHIPS[this.shipKey];
    const w = this.cargoWeight();
    const load = 1 - Math.min(0.35, (w / (this.cargoCap * 2)) * 0.35);
    const sail = this.sailFull ? 1 : 0.55;
    const upg = (this.upgrades.sail ? 1 + CFG.SAIL_BONUS : 1)
      * (this.upgrades.silver ? 1 + CFG.SILVER_SPEED_BONUS : 1);
    const nav = this.hasOfficer('navigator') ? 1 + CFG.NAVIGATOR_SPEED_BONUS : 1;
    const storm = this.stormSlow ? (this.upgrades.storm ? CFG.STORM_SLOW_UPG : CFG.STORM.SLOW) : 1;
    const burst = this.burstT > 0 ? CFG.BURST.SPEED_MUL : 1;
    const sea = seaAt(this.x, this.y).name === 'Laut Sulawesi' ? CFG.SEA_SULAWESI_SPEED_MUL : 1;
    // Klipper Angin: Angin Ekor — +20% kecepatan saat berlayar searah
    // angin (sailFactor tinggi, angin dari belakang).
    // Junk Naga: Layar Naga — +10% dengan syarat yang sama.
    const tailwind = this.shipKey === 'clipper' && wind.sailFactor(this.heading) > CFG.CLIPPER_TAILWIND_MIN
      ? CFG.CLIPPER_TAILWIND_MUL : 1;
    const junkwind = this.shipKey === 'junk' && wind.sailFactor(this.heading) > CFG.JUNK_TAILWIND_MIN
      ? CFG.JUNK_TAILWIND_MUL : 1;
    return S.maxSpeed * wind.sailFactor(this.heading) * load * sail * upg * nav * storm * burst * this.sailSpeedMul() * sea * tailwind * junkwind;
  }

  update(dt, input, wind, world) {
    this.reloadPort = Math.max(0, this.reloadPort - dt);
    this.reloadStar = Math.max(0, this.reloadStar - dt);
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.ramCd = Math.max(0, (this.ramCd || 0) - dt);
    // Timer burst: durasi aktif lalu isi ulang.
    this.burstT = Math.max(0, this.burstT - dt);
    this.burstCd = Math.max(0, this.burstCd - dt);

    // Belok: panah/WASD, atau tahan klik mouse untuk mengarah ke kursor.
    // Kemudi Emas (refit): belok +25% lebih cepat.
    let turn = 0;
    if (input.down('ArrowLeft') || input.down('KeyA')) turn -= 1;
    if (input.down('ArrowRight') || input.down('KeyD')) turn += 1;
    if (input.mouse.down && !this._mouseSteerLock) {
      const wx = input.mouse.x + this.camX - CFG.VIEW_W / 2;
      const wy = input.mouse.y + this.camY - CFG.VIEW_H / 2;
      const want = Math.atan2(wy - this.y, wx - this.x);
      const d = angleDiff(want, this.heading);
      if (Math.abs(d) > 0.08) turn = clamp(d * 2.2, -1, 1);
    }
    const turnRate = CFG.SHIPS[this.shipKey].turnRate * wind.turnFactor(this.heading) * (1 + this.crew * 0.012)
      * (this.upgrades.rudder ? 1 + CFG.RUDDER_TURN_BONUS : 1);
    this.heading += turn * turnRate * dt * (this.sailFull ? 1 : 1.25);

    // Setelan layar: W/atas = layar penuh, S/bawah = setengah layar (lincah).
    if (input.down('ArrowUp') || input.down('KeyW')) this.sailFull = true;
    if (input.down('ArrowDown') || input.down('KeyS')) this.sailFull = false;

    const target = this.maxSpeedNow(wind);
    const accel = this.speed < target ? 55 : 120;
    this.speed += clamp(target - this.speed, -accel * dt, accel * dt);

    // Hentakan mundur meriam.
    if (this.recoil > 0) {
      const rx = Math.cos(this.recoilDir) * this.recoil;
      const ry = Math.sin(this.recoilDir) * this.recoil;
      this.x += rx * dt; this.y += ry * dt;
      this.recoil = Math.max(0, this.recoil - 260 * dt);
    }

    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    this.x = clamp(this.x, 40, CFG.WORLD_W - 40);
    this.y = clamp(this.y, 40, CFG.WORLD_H - 40);

    // Tabrakan pulau: dorong keluar dari lingkaran pulau.
    for (const isl of world.islands) {
      const dx = this.x - isl.x, dy = this.y - isl.y;
      const d = Math.hypot(dx, dy);
      const min = isl.r + this.radius - 6;
      if (d < min && d > 0.01) {
        this.x = isl.x + (dx / d) * min;
        this.y = isl.y + (dy / d) * min;
        this.speed *= 0.55;
      }
    }
  }

  // Tembak meriam satu sisi. Mengembalikan daftar bola meriam baru.
  // Upgrade Meriam Berat menambah daya rusak tiap bola; Juru Meriam
  // (perwira) menambah +4 lagi. Jumlah bola & daya rusak mengikuti
  // KELAS KAPAL (galion menembak 7 bola). Jenis tembakan mengubah
  // efeknya: Rantai melumpuhkan layar, Anggur membunuh awak.
  fire(side) {
    if (side === 'port' && this.reloadPort > 0) return null;
    if (side === 'starboard' && this.reloadStar > 0) return null;
    const S = CFG.SHIPS[this.shipKey];
    const dir = this.heading + (side === 'port' ? -Math.PI / 2 : Math.PI / 2);
    const balls = [];
    // Meriam Ganda (refit): +1 bola per tembakan. Serbuk Mesiu (refit):
    // daya rusak meriam +3 (menumpuk dengan Meriam Berat +4).
    const n = S.ballsPerShot + (this.upgrades.twin ? CFG.TWIN_BALLS : 0);
    const st = CFG.SHOT_TYPES[this.shotType] || CFG.SHOT_TYPES.round;
    let dmg = (S.cannonDamage + (this.upgrades.cannon ? CFG.CANNON_DMG_BONUS : 0)
      + (this.upgrades.powder ? CFG.POWDER_DMG_BONUS : 0)
      + (this.hasOfficer('gunner') ? CFG.GUNNER_DMG_BONUS : 0)) * st.dmgMul;
    // Kemampuan kelas: Galion Raksasa meriam +20%, Kapal Monitor +30%.
    if (this.shipKey === 'galleon') dmg *= CFG.GALLEON_DMG_MUL;
    if (this.shipKey === 'monitor') dmg *= CFG.MONITOR_DMG_MUL;
    // Mekanik signature: tiap kapten musuh yang direkrut jadi Perwira
    // menambah +5% daya rusak meriam (mereka tahu kelemahan kapal musuh).
    if (this.recruitedCaptains?.length) dmg *= 1 + CFG.RECRUITED_CAPTAIN_DMG_BONUS * this.recruitedCaptains.length;
    dmg = Math.max(1, Math.round(dmg));
    const range = this.cannonRange();
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * 0.055;
      const a = dir + spread;
      const sx = this.x + Math.cos(dir) * 30;
      const sy = this.y + Math.sin(dir) * 30;
      balls.push({
        x: sx, y: sy,
        vx: Math.cos(a) * CFG.PLAYER.ballSpeed + Math.cos(this.heading) * this.speed * 0.5,
        vy: Math.sin(a) * CFG.PLAYER.ballSpeed + Math.sin(this.heading) * this.speed * 0.5,
        life: range / CFG.PLAYER.ballSpeed + 0.12,
        from: 'player', dmg, kind: this.shotType,
      });
    }
    if (side === 'port') this.reloadPort = this.reloadTime();
    else this.reloadStar = this.reloadTime();
    // Hentakan: kapal terdorong berlawanan arah tembakan.
    this.recoil = 90;
    this.recoilDir = dir + Math.PI;
    this.speed *= 0.94;
    return balls;
  }
}
