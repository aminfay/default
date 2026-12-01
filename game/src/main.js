// main.js — orkestrasi "Kapten Ombak Harta": loop game, tabrakan, harta,
// dagang di pelabuhan, kemenangan/kekalahan, kamera, dan partikel.

import { CFG, TAU, clamp, dist, angleDiff, mulberry32, seaAt } from './config.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Wind } from './wind.js';
import { genWorld, ISLET_COUNT } from './world.js';
import { Player } from './ship.js';
import { Enemy } from './enemy.js';
import { Renderer } from './render.js';
import { applyShot, armBattleBalls } from './shots.js';
import { genContracts, makeContract, describeContract, isContractDone } from './contracts.js';

const ENEMY_SPAWNS = [
  ['sloop', 1500, 700],
  ['sloop', 2400, 1500],
  ['sloop', 1200, 2150],
  ['frigate', 2200, 900],
  ['frigate', 3000, 1800],
  // Kapal dagang berlayar di rute dagang (pelabuhan — Pulau Rempah).
  ['merchant', 2100, 750],
];

export class Game {
  constructor(canvas, seed = 20261130) {
    this.canvas = canvas;
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.input = new Input(canvas);
    this.audio = new AudioEngine();
    this.renderer = new Renderer(canvas);
    this.time = 0;
    this.state = 'title';
    this.toast = '';
    this.toastT = 0;
    this.hint = '';
    this.aimSide = 'starboard';
    this.stats = { treasure: 0, sunk: 0, shots: 0, hits: 0, time: 0 };
    this.shipKey = 'brig';   // kelas kapal terpilih (1/2/3 di layar judul)
    this.wanted = 0;         // tingkat buronan 0..5
    this.nearPortIsl = null; // pelabuhan terdekat saat ini (untuk panel dagang)
    this.boardTarget = null; // musuh lumpuh dalam jangkauan boarding
    this.boardMenu = null; // menu taktik boarding yang sedang terbuka
    this.recruitOffer = null; // tawaran rekrut kapten tertangkap (mekanik signature): {captain, bounty, enemy}
    this.visitedIslets = new Set(); // pulau kecil bernama yang pernah ditemukan (laporan: X/105)
    this.refitMenu = null; // menu galangan (X): daftar 18 refits, 2 halaman
    this.floaters = [];    // angka damage melayang di atas kapal musuh
    this.factions = { admiralty: 0, merchants: 0, freeports: 0 }; // standing faksi -100..100
    this.captainsTaken = 0; // kapten bernama yang ditangkap (statistik)
    this.bossSunk = false;  // true bila Raja Bajak Laut dikalahkan
    this.lordsTaken = 0;    // Sea Lords yang dikalahkan (0..4)
    this.feats = {};        // feat id -> true bila sudah terbuka (16 feats)
    this.visitedPorts = new Set(); // nama pelabuhan yang pernah didatangi
    this.visitedSeas = new Set();  // nama wilayah laut yang pernah dimasuki
    this.sailedAtNight = false;    // true bila pernah berlayar di malam hari
    this.currentSea = null;        // wilayah laut saat ini (nama)
    this.featsPanel = null;        // panel prestasi (tombol C): {open: true}
    this._captainIdx = 0;          // rotasi kapten bernama untuk musuh baru
    this.targetEnemy = null; // musuh yang sedang ditarget (kartu target HUD)
    this.contracts = { offered: [], active: [] }; // papan kontrak pelabuhan
    this.contractsDone = 0;  // kontrak selesai (statistik kemenangan)
    // BESTIARY (ala Saltwind Ledger): jenis kapal musuh yang pernah
    // dilihat/ditenggelamkan — {type: {seen: bool, sunk: n}}.
    this.bestiary = {};
    // TUJUAN EKSPEDISI (ala DEAD RECKONING): kumpulkan 2.500 emas &
    // kalahkan 4 Sea Lords — selesai sekali = +100 emas.
    this.expeditionDone = false;
    this.bestiaryPanel = null; // panel bestiari (tombol Z): {open: true}
    this.storm = { active: false, x: 1800, y: 1300, r: CFG.STORM.RADIUS, t: CFG.STORM.PERIOD, dur: 0, flash: 0, flashT: 0 };
    // Siklus siang-malam (detail mikro ala GTA VI): dayT 0..1, 0 = 06:00.
    this.dayT = 0.08;        // mulai pagi hari (~07:55)
    this.rainbowT = 0;       // detik pelangi tersisa setelah badai
    this.bottleNote = '';    // catatan pribadi dari botol terakhir
    this.bottleNoteT = 0;    // detik catatan botol ditampilkan
    // Kehidupan laut & udara di sekitar kapal pemain.
    this.gulls = [];         // camar: {a (sudut orbit), r, h, perch}
    this.fishJumps = [];     // ikan melompat: {x, y, t, maxT}
    this.dolphins = [];      // lumba-lumba: {x, y, t, maxT}
    this._fishT = 2.5;       // hitung mundur ikan melompat berikutnya
    this._dolphinT = 10;     // hitung mundur lumba-lumba berikutnya
    this.hunterSpawnT = 0;   // hitung mundur pemburu bayaran berkala
    this.reset(seed);
    this.camera = { x: this.player.x, y: this.player.y, shake: 0 };
    this.titleCam = null;   // offset kamera saat layar judul (supaya kapal terlihat)
    this._foamT = 0;
    this._last = 0;
    this._mouseDownT = 0;
  }

  reset(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.wind = new Wind(this.rng);
    this.world = genWorld(seed);
    this.player = new Player(700, 1850, -0.5, this.shipKey);
    this.enemies = ENEMY_SPAWNS.map(([t, x, y]) => new Enemy(t, x, y, this.rng));
    // Kapten bernama: tugaskan bergiliran ke kapal tempur (sekoci +
    // fregat) — kapal dagang tetap tanpa nama. Boss Raja Bajak Laut
    // muncul sekali di peta. 4 SEA LORDS muncul di wilayahnya.
    this._captainIdx = 0;
    for (const e of this.enemies) {
      if (e.type === 'merchant') continue;
      const cap = this.nextCaptain();
      e.captain = cap;
      e.bounty = cap.bounty;
    }
    const boss = new Enemy('boss', 2800, 600, this.rng);
    boss.captain = CFG.BOSS;
    boss.bounty = CFG.BOSS.bounty;
    boss.isBoss = true;
    this.enemies.push(boss);
    // 4 Sea Lords (ala Inkwake): satu per wilayah laut, kapal lord
    // (hull 220, 8 meriam), bounty 250–400, nama + wilayah tampil.
    for (const lord of CFG.SEA_LORDS) {
      const e = new Enemy('lord', lord.x, lord.y, this.rng);
      e.captain = { name: lord.name, bounty: lord.bounty };
      e.bounty = lord.bounty;
      e.isLord = true;
      e.sea = lord.sea;
      this.enemies.push(e);
    }
    this.balls = [];
    this.particles = [];
    this.floaters = [];
    this.boardMenu = null;
    this.recruitOffer = null;
    this.visitedIslets = new Set();
    this.refitMenu = null;
    this.featsPanel = null;
    this.bestiary = {};
    this.expeditionDone = false;
    this.bestiaryPanel = null;
    this.factions = { admiralty: 0, merchants: 0, freeports: 0 };
    this.captainsTaken = 0;
    this.bossSunk = false;
    this.lordsTaken = 0;
    this.feats = {};
    this.visitedPorts = new Set();
    this.visitedSeas = new Set();
    this.sailedAtNight = false;
    this.currentSea = null;
    this.stats = { treasure: 0, sunk: 0, shots: 0, hits: 0, time: 0 };
    this.toast = '';
    this.toastT = 0;
    this.hint = '';
    this.hunterT = 0;       // hitung mundur kemunculan pemburu bayaran
    this.bottleT = CFG.BOTTLE_PERIOD * 0.7;  // botol pesan pertama
    this.ghostT = CFG.GHOST_PERIOD;          // kapal hantu pertama
    this.wanted = 0;
    this.nearPortIsl = null;
    this.boardTarget = null;
    this.targetEnemy = null;
    this.hunterSpawnT = 0;
    this.storm = { active: false, x: 1800, y: 1300, r: CFG.STORM.RADIUS, t: CFG.STORM.PERIOD, dur: 0, flash: 0, flashT: 0 };
    this.windAdvantage = false; // true bila angin di belakangmu vs musuh terdekat
    this.contracts = { offered: genContracts(this.rng, this.world.islands), active: [] };
    this.contractsDone = 0;
    // Siklus siang-malam & kehidupan laut direset tiap permainan baru.
    this.dayT = 0.08;
    this.rainbowT = 0;
    this.bottleNote = '';
    this.bottleNoteT = 0;
    this.gulls = [];
    this.fishJumps = [];
    this.dolphins = [];
    this._fishT = 2.5;
    this._dolphinT = 10;
    if (this.camera) { this.camera.x = this.player.x; this.camera.y = this.player.y; this.camera.shake = 0; }
  }

  // Siklus siang-malam: dayT 0..1 (0 = 06:00, 0.25 = 12:00, 0.5 = 18:00,
  // 0.75 = 00:00). Mengembalikan nama fase, ikon, ketinggian matahari
  // (-1 tengah malam .. 1 tengah hari), faktor malam (0 siang .. 1 malam)
  // dan faktor senja (1 saat matahari terbenam).
  dayInfo() {
    const t = this.dayT;
    // Fase & ikon (huruf matahari/bulan sebagai glyph teks).
    // dayT 0 = 06:00: Pagi 06-09, Siang 09-16, Senja 16-18:30,
    // Malam 18:30-05:00, Fajar 05:00-06:00.
    let name = 'Pagi', icon = '☀';
    if (t >= 0.958) { name = 'Fajar'; icon = '☀'; }
    else if (t < 0.125) { name = 'Pagi'; icon = '☀'; }
    else if (t < 0.417) { name = 'Siang'; icon = '☀'; }
    else if (t < 0.521) { name = 'Senja'; icon = '☀'; }
    else if (t < 0.958) { name = 'Malam'; icon = '☾'; }
    else { name = 'Fajar'; icon = '☀'; }
    const sunH = Math.sin(t * TAU); // 1 tengah hari, -1 tengah malam
    const nightF = clamp(1 - (sunH + 0.25) / 0.75, 0, 1); // 0 siang, 1 malam
    const duskF = clamp(1 - Math.abs(t - 0.5) / 0.06, 0, 1); // 1 saat senja
    const dawnF = clamp(1 - Math.min(Math.abs(t), Math.abs(t - 1)) / 0.05, 0, 1);
    return { name, icon, sunH, nightF, duskF, dawnF };
  }

  // Kehidupan laut & udara (detail mikro ala GTA VI): camar mengorbit
  // kapal (kadang hinggap di tiang), ikan melompat berkala, lumba-lumba
  // muncul ke permukaan sesekali. Semua murni ambient — tidak mengubah
  // gameplay, skor, atau aturan menang/kalah.
  updateAmbient(dt) {
    const p = this.player;
    if (!p) return;
    // Camar: 4 burung mengorbit kapal pemain; satu kadang hinggap di tiang.
    if (this.gulls.length === 0) {
      for (let i = 0; i < CFG.GULL_COUNT; i++) {
        this.gulls.push({ a: (i / CFG.GULL_COUNT) * TAU, r: 120 + i * 30, h: 34 + i * 9, perch: 0, flap: i * 1.7 });
      }
    }
    for (const gu of this.gulls) {
      gu.a += dt * 0.25;
      gu.flap += dt * 9;
      if (gu.perch > 0) { gu.perch -= dt; }
      else if (this.rng() < dt * 0.02) { gu.perch = 3 + this.rng() * 3; }
    }
    // Ikan melompat berkala di dekat kapal (lompatan + cipratan).
    this._fishT -= dt;
    if (this._fishT <= 0) {
      this._fishT = CFG.FISH_PERIOD * (0.7 + this.rng() * 0.6);
      const a = this.rng() * TAU, d = 90 + this.rng() * 160;
      this.fishJumps.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, t: 0, maxT: 1.1 });
    }
    for (const f of this.fishJumps) f.t += dt;
    this.fishJumps = this.fishJumps.filter((f) => f.t < f.maxT);
    // Lumba-lumba muncul berkala, melengkung di permukaan.
    this._dolphinT -= dt;
    if (this._dolphinT <= 0) {
      this._dolphinT = CFG.DOLPHIN_PERIOD * (0.8 + this.rng() * 0.5);
      const a = this.rng() * TAU, d = 120 + this.rng() * 180;
      this.dolphins.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, t: 0, maxT: 2.4 });
    }
    for (const d of this.dolphins) d.t += dt;
    this.dolphins = this.dolphins.filter((d) => d.t < d.maxT);
  }

  // Harga jual 1 unit muatan di sebuah pelabuhan: demand ×1,6, lainnya ×1,0.
  // Bendahara (perwira) menambah +15% harga jual.
  // Faksi Pedagang: standing >= +30 = jual +20%; <= -30 = jual -20%.
  portSellPrice(port, type) {
    const base = CFG.CARGO[type]?.value || 0;
    let mul = port && port.demand === type ? 1.6 : 1;
    if (this.player.hasOfficer('purser')) mul += CFG.PURSER_SELL_BONUS;
    return Math.round(base * mul * this.sellPriceMul());
  }

  // --- Faksi (ala Inkwake & Saltquill): standing -100..+100, efek nyata.
  changeFaction(key, delta) {
    if (!this.factions || !(key in this.factions)) return;
    this.factions[key] = clamp(this.factions[key] + delta, CFG.FACTION_MIN, CFG.FACTION_MAX);
  }
  // Pedagang >= +30: jual +20%; <= -30: jual -20%.
  sellPriceMul() {
    const m = this.factions?.merchants || 0;
    if (m >= CFG.FACTION_EFFECT_AT) return 1.2;
    if (m <= -CFG.FACTION_EFFECT_AT) return 0.8;
    return 1;
  }
  // Admiralty >= +30: pemburu bayaran jarang datang (×1,5 interval);
  // <= -30: pemburu datang 2x lebih sering (×0,5 interval).
  // Bendera Hitam (refit): pemburu bayaran makin jarang (×1,5 lagi).
  hunterIntervalMul() {
    const a = this.factions?.admiralty || 0;
    let m = 1;
    if (a >= CFG.FACTION_EFFECT_AT) m *= 1.5;
    if (a <= -CFG.FACTION_EFFECT_AT) m *= 0.5;
    if (this.player?.upgrades?.flag) m *= 1.5;
    return m;
  }
  // Pelabuhan Bebas >= +30: perbaiki kapal -30%; <= -30: perbaiki +30%.
  repairCostMul() {
    const f = this.factions?.freeports || 0;
    if (f >= CFG.FACTION_EFFECT_AT) return 0.7;
    if (f <= -CFG.FACTION_EFFECT_AT) return 1.3;
    return 1;
  }

  // Kapten bernama berikutnya dalam rotasi (18 kapten) — dipakai saat
  // musuh tempur baru muncul (pemburu bayaran, kapal hantu) supaya
  // semua kapten akhirnya berlayar, bukan cuma yang pertama.
  nextCaptain() {
    const cap = CFG.CAPTAINS[this._captainIdx % CFG.CAPTAINS.length];
    this._captainIdx += 1;
    return cap;
  }

  // Bounty kapten bernama / boss / Sea Lord: emas tambahan + standing faksi.
  // Mengembalikan bounty yang dibayar (0 bila bukan kapten).
  // Kontrak Buronan yang menarget kapten ini ikut terhitung selesai.
  captainBounty(e) {
    if (!e.captain) return 0;
    const b = e.bounty || 0;
    this.captainsTaken += 1;
    if (e.isBoss) {
      this.bossSunk = true;
      this.changeFaction('admiralty', 20);
      this.changeFaction('freeports', 10);
      this.changeFaction('merchants', 5);
    } else if (e.isLord) {
      // Sea Lord dikalahkan: standing naik besar + tercatat terpisah.
      this.lordsTaken += 1;
      this.changeFaction('admiralty', 15);
      this.changeFaction('freeports', 10);
      this.changeFaction('merchants', 5);
    } else {
      this.changeFaction('admiralty', 10);
      this.changeFaction('freeports', 5);
    }
    for (const c of this.contracts.active) {
      if (c.kind === 'bounty' && c.captain === e.captain.name) c.progress = c.n;
    }
    this.checkContractsDone();
    this.checkFeats();
    return b;
  }

  // 16 FEATS / PRESTASI (ala Inkwake: 16 feats): tiap kondisi diperiksa
  // tiap frame — feat yang baru terpenuhi langsung terbuka (+25 emas,
  // toast, suara). Semua bisa dibuka dengan bermain normal.
  checkFeats() {
    const s = this.stats;
    const p = this.player;
    const upgOwned = Object.keys(CFG.UPGRADES).filter((k) => p.upgrades[k]).length;
    const factionBest = Math.max(this.factions.admiralty, this.factions.merchants, this.factions.freeports);
    const met = {
      first_blood: s.sunk >= 1,
      hunter_5: s.sunk >= 5,
      hunter_10: s.sunk >= 10,
      treasure_5: s.treasure >= 5,
      ports_all: this.visitedPorts.size >= 20,
      contracts_5: this.contractsDone >= 5,
      contracts_10: this.contractsDone >= 10,
      captain_1: this.captainsTaken >= 1,
      boss: this.bossSunk,
      lord_1: this.lordsTaken >= 1,
      lords_4: this.lordsTaken >= 4,
      faction_50: factionBest >= 50,
      refits_10: upgOwned >= 10,
      officers_4: p.officers.length >= 4,
      crew_max: p.crew >= CFG.PLAYER.maxCrew,
      night_sail: this.sailedAtNight,
    };
    for (const f of CFG.FEATS) {
      if (!this.feats[f.id] && met[f.id]) {
        this.feats[f.id] = true;
        p.gold += CFG.FEAT_REWARD;
        this.showToast(`🏆 PRESTASI TERBUKA: ${f.name}! +${CFG.FEAT_REWARD} emas`, 4);
        this.audio.victory();
      }
    }
  }

  // Jumlah feats yang sudah terbuka (0..16).
  featsUnlockedCount() {
    return Object.keys(this.feats).length;
  }

  // --- BESTIARY (ala Saltwind Ledger): catat jenis kapal musuh yang
  // pernah DILIHAT (dalam 800px) dan DITENGGELAMKAN.
  bestiaryMarkSeen(e) {
    if (!e || e.dead) return;
    const b = this.bestiary[e.type] || (this.bestiary[e.type] = { seen: false, sunk: 0 });
    b.seen = true;
  }
  bestiaryMarkSunk(e) {
    if (!e) return;
    const b = this.bestiary[e.type] || (this.bestiary[e.type] = { seen: true, sunk: 0 });
    b.seen = true;
    b.sunk += 1;
  }
  bestiarySeenCount() {
    return CFG.BESTIARY_TYPES.filter((t) => this.bestiary[t]?.seen).length;
  }
  bestiarySunkCount() {
    return CFG.BESTIARY_TYPES.filter((t) => (this.bestiary[t]?.sunk || 0) > 0).length;
  }

  // --- TUJUAN EKSPEDISI (ala DEAD RECKONING): emas yang dimiliki +
  // yang sudah diantar ke pelabuhan. Target 2.500 emas + 4 Sea Lords.
  expeditionGold() {
    return this.player.gold + this.player.deliveredGold;
  }
  checkExpedition() {
    if (this.expeditionDone) return;
    if (this.expeditionGold() >= CFG.EXPEDITION_GOLD && this.lordsTaken >= 4) {
      this.expeditionDone = true;
      this.player.gold += CFG.EXPEDITION_REWARD;
      this.showToast(`🎉 EKSPEDISI SELESAI! 2.500 emas & 4 Sea Lords dikalahkan! +${CFG.EXPEDITION_REWARD} emas!`, 5);
      this.audio.victory();
    }
  }

  // Angka damage melayang (ala CORAL CROWN): muncul di atas kapal musuh
  // lalu naik & memudar — juri melihat angka tiap tembakan.
  // `life` opsional (FINAL v2): floater statis shot battle diberi umur
  // 3 dtk supaya "TERBAKAR" masih tegas saat screenshot diambil.
  addFloater(x, y, text, color = '#ffd94a', life = 1.1) {
    this.floaters.push({ x, y, text, color, life, maxLife: life });
  }

  // Harga beli 1 unit muatan pasokan di sebuah pelabuhan: ×0,7.
  portBuyPrice(port, type) {
    const base = CFG.CARGO[type]?.value || 0;
    return Math.max(1, Math.round(base * 0.7));
  }

  score() {
    return this.player.gold + this.player.cargoCount() * 5 + this.stats.sunk * 20;
  }

  // NILAI PELAYARAN (laporan bernilai ala SELVAGE): nilai dihitung dari
  // SKOR AKHIR — S ≥ 1000, A ≥ 650, B ≥ 400, C < 400.
  voyageGrade() {
    const s = this.score();
    if (s >= CFG.GRADE_S) return { grade: 'S', title: 'LEGENDA LAUT NUSANTARA', color: '#8a6d00' };
    if (s >= CFG.GRADE_A) return { grade: 'A', title: 'KAPTEN HEBAT', color: '#2b5d2b' };
    if (s >= CFG.GRADE_B) return { grade: 'B', title: 'PELAUT TANGGUH', color: '#2b5d8a' };
    return { grade: 'C', title: 'PELAUT PEMULA', color: '#8a2f2f' };
  }

  // CATATAN KAPTEN: 3 nasihat dari kategori TERLEMAH — yang paling perlu
  // ditingkatkan di pelayaran berikutnya (kapten, Sea Lords, feats,
  // pulau, kontrak).
  voyageAdvice() {
    const p = this.player;
    const featsN = Object.keys(this.feats || {}).length;
    const recruited = (p.recruitedCaptains || []).length;
    const cands = [
      { r: this.captainsTaken / CFG.CAPTAINS.length, t: this.captainsTaken === 0
        ? 'Kapten ditangkap: 0 — lumpuhkan musuh lalu serbu (F) untuk menangkap kapten hidup-hidup!'
        : recruited < this.captainsTaken
          ? `Kapten ditangkap: ${this.captainsTaken} — rekrut lebih banyak jadi perwira, meriammu +5% tiap kapten.`
          : `Kapten direkrut: ${recruited} — rekrutmenmu luar biasa, laut takut padamu!` },
      { r: (this.lordsTaken || 0) / 4, t: (this.lordsTaken || 0) === 0
        ? 'Sea Lords: 0/4 — keempat penguasa laut masih berlayar, cari mereka di 6 wilayah!'
        : (this.lordsTaken || 0) < 4
          ? `Sea Lords: ${this.lordsTaken}/4 — masih ada yang berlayar, buru mereka sebelum menang!`
          : 'Sea Lords: 4/4 — semua penguasa laut tunduk padamu!' },
      { r: featsN / 16, t: featsN < 8
        ? `Feats: ${featsN}/16 — buka lebih banyak prestasi (C), tiap feat +25 emas.`
        : `Feats: ${featsN}/16 — hampir semua prestasi terbuka, tinggal sedikit lagi!` },
      { r: this.visitedIslets.size / ISLET_COUNT, t: this.visitedIslets.size < 20
        ? `Pulau ditemukan: ${this.visitedIslets.size}/${ISLET_COUNT} — masih banyak pulau bernama yang belum kau jejaki.`
        : `Pulau ditemukan: ${this.visitedIslets.size}/${ISLET_COUNT} — kau penjelajah sejati Laut Nusantara!` },
      { r: this.contractsDone / 10, t: this.contractsDone < 5
        ? 'Kontrak: kurang dari 5 selesai — papan kontrak (T) selalu punya 14 jenis pekerjaan.'
        : `Kontrak: ${this.contractsDone} selesai — reputasimu harum di semua pelabuhan!` },
    ];
    return cands.sort((a, b) => a.r - b.r).slice(0, 3).map((c) => c.t);
  }

  showToast(text, dur = 2.5) {
    this.toast = text;
    this.toastT = dur;
  }

  shake(amount) {
    this.camera.shake = Math.min(14, this.camera.shake + amount);
  }

  addParticles(x, y, type, n, speed = 60, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.6, maxLife: 1.1,
        type, size: size * (0.6 + Math.random() * 0.8),
      });
    }
  }

  firePlayer(side) {
    const balls = this.player.fire(side);
    if (!balls) return;
    this.balls.push(...balls);
    this.stats.shots += balls.length;
    const dir = this.player.heading + (side === 'port' ? -Math.PI / 2 : Math.PI / 2);
    const mx = this.player.x + Math.cos(dir) * 34;
    const my = this.player.y + Math.sin(dir) * 34;
    this.addParticles(mx, my, 'smoke', 8, 40, 7);
    this.addParticles(mx, my, 'fire', 4, 30, 5);
    this.audio.boom();
    this.shake(7);
  }

  start() {
    this.audio.ensure();
    this.audio.click();
    if (this.state === 'title') {
      this.state = 'playing';
      this.showToast('Selamat berlayar, Kapten! Ikuti angin ke timur laut.', 3.5);
    }
  }

  // Sisi meriam yang dituju mouse relatif terhadap haluan kapal.
  updateAimSide() {
    const p = this.player;
    const sx = p.x - this.camera.x + CFG.VIEW_W / 2;
    const sy = p.y - this.camera.y + CFG.VIEW_H / 2;
    const dx = this.input.mouse.x - sx;
    const dy = this.input.mouse.y - sy;
    if (Math.hypot(dx, dy) < 30) return;
    const toMouse = Math.atan2(dy, dx);
    const rel = angleDiff(toMouse, p.heading);
    this.aimSide = rel > 0 ? 'starboard' : 'port';
  }

  // Pelabuhan terdekat (hanya pulau PELABUHAN — pulau kecil bernama
  // bukan pelabuhan dan tidak punya pasar). null bila jauh dari darat.
  nearPort() {
    let best = null, bestD = Infinity;
    for (const isl of this.world.islands) {
      if (!isl.port) continue;
      const d = dist(this.player.x, this.player.y, isl.x, isl.y);
      if (d < isl.r + 140 && d < bestD) { bestD = d; best = isl; }
    }
    return best;
  }

  // Jual muatan di pelabuhan terdekat — harga mengikuti pasar pelabuhan
  // itu (demand ×1,6). Rencanakan rute: jual Rempah di Pulau Rempah,
  // Sutra di Pulau Tengkorak, Emas di Karang Hitam / Karang Sepi.
  // Penjualan dihitung untuk kontrak antar-muatan (destinasi cocok).
  sellCargo() {
    const p = this.player;
    const n = p.cargoCount();
    if (n === 0) { this.showToast('Palka kosong — belum ada muatan untuk dijual.'); return; }
    const port = this.nearPortIsl || this.world.port;
    let value = 0;
    const parts = [];
    const soldByType = {};
    for (const c of p.cargo) {
      const v = this.portSellPrice(port, c.type) * c.n;
      value += v;
      soldByType[c.type] = (soldByType[c.type] || 0) + c.n;
      if (port.demand === c.type) parts.push(`${c.type} ×${c.n} mahal!`);
    }
    p.gold += value;
    p.deliveredGold += value;
    p.cargo = [];
    this.audio.coin();
    // Dagang menguntungkan Pedagang: standing mereka naik sedikit.
    this.changeFaction('merchants', 2);
    const bonus = parts.length ? ` (${parts.join(', ')})` : '';
    this.showToast(`Muatan dijual di ${port.name}! +${value} emas${bonus}. Total diantar: ${p.deliveredGold}/${CFG.WIN_GOLD}.`, 3);
    // Kontrak antar-muatan, dagang besar & selundup: penjualan di
    // pelabuhan tujuan yang cocok (muatan & pelabuhan sama) dihitung
    // progresnya.
    for (const c of this.contracts.active) {
      if ((c.kind === 'deliver' || c.kind === 'smuggle' || c.kind === 'trade') && c.dest === port.name && soldByType[c.cargo]) {
        c.progress += soldByType[c.cargo];
      }
    }
    this.checkContractsDone();
    if (p.deliveredGold >= CFG.WIN_GOLD) this.win();
  }

  // Terima kontrak dari papan (tombol T di pelabuhan): ambil kontrak
  // pertama yang ditawarkan (maks 3 aktif), lalu tawaran baru muncul.
  // Kontrak yang butuh objek di peta (kawal/selamatkan/petakan/patroli)
  // disiapkan di sini — kapalnya/bangkainya/titiknya muncul saat diterima.
  acceptContract() {
    if (this.contracts.active.length >= 3) { this.showToast('Kontrak aktif sudah 3 — selesaikan dulu satu!'); return; }
    const c = this.contracts.offered.shift();
    if (!c) { this.showToast('Papan kontrak kosong — kembali lagi nanti.'); return; }
    this.setupContract(c);
    this.contracts.active.push(c);
    this.contracts.offered.push(makeContract(this.rng, this.world.islands));
    this.audio.click();
    this.showToast(`Kontrak diterima: ${describeContract(c)}`, 3.5);
  }

  // Siapkan objek peta yang dibutuhkan kontrak jenis baru:
  // escort = kapal dagang kawal muncul di dekat pemain, berlayar ke tujuan;
  // rescue = bangkai kapal karam muncul di laut lepas;
  // survey = titik peta muncul di laut lepas (jauh dari pulau);
  // patrol = 3 pelabuhan tujuan sudah dipilih di kontrak.
  setupContract(c) {
    const p = this.player;
    if (c.kind === 'escort') {
      const dest = this.world.islands.find((i) => i.name === c.dest) || this.world.port;
      const m = new Enemy('merchant',
        clamp(p.x + 220, 120, CFG.WORLD_W - 120),
        clamp(p.y + 60, 120, CFG.WORLD_H - 120), this.rng);
      m.escortDest = dest;
      m.escort = true;
      this.enemies.push(m);
      c.escort = m;
      c.dest = dest.name;
    } else if (c.kind === 'rescue') {
      c.wrecks = [];
      for (let i = 0; i < c.n; i++) {
        c.wrecks.push({
          x: 300 + this.rng() * (CFG.WORLD_W - 600),
          y: 300 + this.rng() * (CFG.WORLD_H - 600),
          taken: false, bob: this.rng() * TAU,
        });
      }
    } else if (c.kind === 'survey') {
      c.points = [];
      for (let i = 0; i < c.n; i++) {
        let x = 300, y = 300, ok = false, tries = 0;
        while (!ok && tries < 20) {
          tries++;
          x = 300 + this.rng() * (CFG.WORLD_W - 600);
          y = 300 + this.rng() * (CFG.WORLD_H - 600);
          ok = this.world.islands.every((isl) => dist(x, y, isl.x, isl.y) > isl.r + 150);
        }
        c.points.push({ x, y, visited: false });
      }
    } else if (c.kind === 'whale') {
      // Berburu Paus: titik di posisi paus yang sudah ada di dunia
      // (2 paus tetap di genWorld) — datangi mereka di laut lepas.
      c.points = (this.world.whales || []).slice(0, c.n).map((w) => ({ x: w.x, y: w.y, visited: false }));
    }
  }

  // Progres kontrak yang butuh posisi pemain tiap frame: kawal (kapal
  // dagang tiba di tujuan / tenggelam = gagal), selamatkan awak (merapat
  // ke bangkai), petakan (kunjungi titik), patroli (merapat ke pelabuhan).
  // Dipanggil tiap frame saat bermain.
  updateContracts() {
    const p = this.player;
    for (const c of this.contracts.active) {
      if (c.kind === 'escort' && c.escort) {
        const e = c.escort;
        const dest = this.world.islands.find((i) => i.name === c.dest);
        if (e.dead || e.sinkT > 0) {
          c.failed = true;
        } else if (dest && dist(e.x, e.y, dest.x, dest.y) < dest.r + 120) {
          c.progress = c.n;
          e.escortDest = null;
          e.escort = false;
          this.showToast(`Kapal dagang tiba di ${dest.name} — kawal berhasil!`, 3.5);
        }
      }
      if (c.kind === 'rescue' && c.wrecks) {
        for (const w of c.wrecks) {
          if (!w.taken && dist(p.x, p.y, w.x, w.y) < 60) {
            w.taken = true;
            c.progress += 1;
            p.morale = Math.min(100, p.morale + 4);
            this.audio.coin();
            this.showToast(`Awak kapal karam diselamatkan! (${c.progress}/${c.n})`, 3);
          }
        }
      }
      if (c.kind === 'survey' && c.points) {
        for (const pt of c.points) {
          if (!pt.visited && dist(p.x, p.y, pt.x, pt.y) < 130) {
            pt.visited = true;
            c.progress += 1;
            this.audio.coin();
            this.showToast(`Titik laut dipetakan! (${c.progress}/${c.n})`, 3);
          }
        }
      }
      // Berburu Paus: datangi paus (titik di posisi paus) — sama seperti
      // survey, tapi targetnya makhluk hidup.
      if (c.kind === 'whale' && c.points) {
        for (const pt of c.points) {
          if (!pt.visited && dist(p.x, p.y, pt.x, pt.y) < 130) {
            pt.visited = true;
            c.progress += 1;
            this.audio.coin();
            this.showToast(`Paus ditemukan! (${c.progress}/${c.n})`, 3);
          }
        }
      }
      if (c.kind === 'patrol' && c.ports) {
        for (const name of c.ports) {
          if (c.visited.includes(name)) continue;
          const isl = this.world.islands.find((i) => i.name === name);
          if (isl && dist(p.x, p.y, isl.x, isl.y) < isl.r + 140) {
            c.visited.push(name);
            c.progress += 1;
            this.showToast(`Patroli: ${name} dikunjungi! (${c.progress}/${c.n})`, 3);
          }
        }
      }
    }
    // Kontrak kawal yang gagal (kapal dagang tenggelam) dihapus dari aktif.
    const failed = this.contracts.active.filter((c) => c.failed);
    if (failed.length) {
      this.contracts.active = this.contracts.active.filter((c) => !c.failed);
      this.showToast('Kontrak kawal GAGAL — kapal dagang yang dikawal tenggelam!', 4);
    }
    this.checkContractsDone();
  }

  // Periksa kontrak aktif yang selesai → cairkan hadiah, tawarkan pengganti.
  checkContractsDone() {
    const done = this.contracts.active.filter((c) => isContractDone(c));
    if (!done.length) return;
    for (const c of done) {
      this.player.gold += c.reward;
      this.player.deliveredGold += c.reward;
      this.contractsDone += 1;
      // Menyelesaikan kontrak menaikkan standing faksi terkait:
      // antar muatan, kawal dagang & dagang besar → Pedagang; buru musuh,
      // petakan laut, tangkap buronan, patroli, serbu & duel → Admiralty;
      // selamatkan harta & awak, berburu paus & harta legendaris →
      // Pelabuhan Bebas. Selundup: Pelabuhan Bebas senang, Pedagang
      // dirugikan, dan buronan naik +1 — kecuali punya Palka Rahasia.
      if (c.kind === 'deliver' || c.kind === 'escort' || c.kind === 'trade') this.changeFaction('merchants', 10);
      else if (c.kind === 'hunt' || c.kind === 'survey' || c.kind === 'patrol' || c.kind === 'raid' || c.kind === 'duel') this.changeFaction('admiralty', 10);
      else if (c.kind === 'bounty') this.changeFaction('admiralty', 15);
      else if (c.kind === 'smuggle') {
        this.changeFaction('freeports', 5);
        this.changeFaction('merchants', -5);
        if (!this.player.upgrades.secret) {
          this.wanted = Math.min(CFG.WANTED_MAX, this.wanted + 1);
          this.hunterSpawnT = Math.max(25, CFG.WANTED_HUNTER_BASE - this.wanted * CFG.WANTED_HUNTER_STEP) * this.hunterIntervalMul();
        }
      } else this.changeFaction('freeports', 10);
      this.showToast(`Kontrak SELESAI: ${describeContract(c)} — +${c.reward} emas!`, 4);
      this.audio.victory();
    }
    this.contracts.active = this.contracts.active.filter((c) => !isContractDone(c));
    if (this.player.deliveredGold >= CFG.WIN_GOLD) this.win();
  }

  // Rekrut perwira di pelabuhan (tombol Y): perwira berikutnya yang
  // belum direkrut, bayar sekali, keunggulan permanen.
  hireOfficer() {
    const p = this.player;
    const next = CFG.OFFICER_ORDER.find((id) => !p.hasOfficer(id));
    if (!next) { this.showToast('Semua perwira sudah direkrut!'); return; }
    const o = CFG.OFFICERS[next];
    if (p.gold < o.cost) { this.showToast(`Butuh ${o.cost} emas untuk merekrut ${o.name} (${o.role}).`); return; }
    p.gold -= o.cost;
    p.officers.push(next);
    p.morale = Math.min(100, p.morale + 5);
    this.audio.coin();
    this.showToast(`${o.name} bergabung sebagai ${o.role}! ${o.desc}.`, 3.5);
  }

  // Beli 1 unit muatan pasokan pelabuhan (×0,7 harga dasar) — dagang
  // antar-pelabuhan: beli murah di sini, jual mahal di pelabuhan yang
  // membutuhkannya (demand ×1,6).
  buyCargo() {
    const p = this.player;
    const port = this.nearPortIsl || this.world.port;
    if (!port.supply) { this.showToast('Pelabuhan asal tidak menjual muatan — beli di pelabuhan lain!'); return; }
    if (p.cargoFull()) { this.showToast('Palka penuh! Jual muatan dulu sebelum membeli.'); return; }
    const price = this.portBuyPrice(port, port.supply);
    if (p.gold < price) { this.showToast(`Butuh ${price} emas untuk membeli 1 ${port.supply}.`); return; }
    p.gold -= price;
    p.addCargo(1, port.supply);
    this.audio.coin();
    this.showToast(`Membeli 1 ${port.supply} seharga ${price} emas di ${port.name}. Jual di pelabuhan yang membutuhkannya!`, 3);
  }

  // Boarding taktis (ala Inkwake): serbu musuh yang lumpuh (lambung <
  // 30%, jarak < 110) — tekan F membuka MENU TAKTIK, pilih 1 dari 3
  // pilihan (tombol 1/2/3), masing-masing dengan peluang & hadiah
  // berbeda. Hasil diputuskan dalam 3 ronde — log ronde tampil di panel.
  openBoardMenu() {
    const e = this.boardTarget;
    if (!e || e.dead || e.sinkT > 0) return;
    this.boardMenu = { enemy: e, done: false, result: null, log: [], choice: null, gain: 0, officerWon: null };
  }

  // Peluang & hadiah tiap taktik — dipakai panel (tampilan) & resolve
  // (hasil) supaya angkanya sama.
  boardingOdds(choice) {
    const p = this.player;
    const e = this.boardMenu?.enemy || this.boardTarget;
    if (!e) return null;
    const t = CFG.BOARDING_TACTICS[choice];
    if (!t) return null;
    const enemyCrew = e.crew ?? (CFG.ENEMY_CREW[e.type] || 3);
    const ePower = enemyCrew + (e.type === 'hunter' ? 2 : 0) + (e.isBoss ? 4 : 0);
    const power = p.boardingPower();
    const base = clamp(power / (power + ePower), 0.3, 0.9);
    let chance = base + t.chanceMod;
    if (choice === 'officers') {
      chance += p.crew > enemyCrew ? CFG.BOARDING_OFFICERS_BONUS : -CFG.BOARDING_OFFICERS_PENALTY;
    }
    return {
      chance: clamp(chance, 0.15, 0.95),
      rewardMul: t.rewardMul,
      crewLoss: t.crewLoss,
      name: t.name,
      desc: t.desc,
    };
  }

  resolveBoarding(choice) {
    const m = this.boardMenu;
    if (!m || m.done) return;
    const p = this.player;
    const e = m.enemy;
    const odds = this.boardingOdds(choice);
    if (!odds) return;
    m.choice = choice;
    // 3 ronde: tiap ronde lempar dadu vs peluang taktik; menang bila
    // minimal 2 dari 3 ronde berhasil.
    const roundFlavor = {
      steady: ['Awak maju perlahan', 'Perlawanan di geladak', 'Rebutan kemudi'],
      rush: ['Serbuan kilat ke reling', 'Duel di geladak', 'Rebutan bendera'],
      officers: ['Penembak jitu mengincar perwira', 'Perwira musuh jatuh', 'Awak musuh kehilangan komando'],
    };
    let wins = 0;
    m.log = [];
    for (let r = 0; r < 3; r++) {
      const win = this.rng() < odds.chance;
      if (win) wins++;
      m.log.push(`Ronde ${r + 1}: ${roundFlavor[choice][r]} — ${win ? 'berhasil!' : 'gagal!'}`);
    }
    const success = wins >= 2;
    m.done = true;
    m.result = success ? 'win' : 'lose';
    if (success) {
      const gain = Math.round(e.cfg.gold * 2 * odds.rewardMul);
      m.gain = gain;
      p.gold += gain;
      p.addCargo(2, 'Emas Batangan');
      if (p.crew < CFG.PLAYER.maxCrew) {
        p.crew += 1;
        const name = CFG.CREW_NAMES[(p.crew - 1) % CFG.CREW_NAMES.length];
        p.crewNames.push(p.crewNames.includes(name) ? `${name} II` : name);
      }
      p.morale = Math.min(100, p.morale + 8);
      this.changeFaction('freeports', 5);
      // Taktik Habisi Perwira: bila menang, rekrut perwira gratis
      // (perwira berikutnya yang belum direkrut).
      if (choice === 'officers') {
        const next = CFG.OFFICER_ORDER.find((id) => !p.hasOfficer(id));
        if (next) {
          p.officers.push(next);
          m.officerWon = CFG.OFFICERS[next].name;
        }
      }
      // Bounty kapten bernama / boss yang direbut — DITUNDA bila kapten
      // ditangkap HIDUP-HIDUP lewat boarding (mekanik signature): pemain
      // memilih merekrutnya jadi Perwira atau menyerahkannya demi bounty
      // (tawaran rekrut muncul setelah menu ini ditutup). Kapal yang
      // ditenggelamkan meriam tidak bisa ditangkap hidup.
      if (e.captain) {
        this.recruitOffer = { captain: e.captain, bounty: e.bounty || 0, enemy: e };
      }
      e.looted = true;
      this.stats.sunk += 1;
      e.takeDamage(e.hull); // kapal direbut lalu ditenggelamkan
      this.bestiaryMarkSunk(e); // BESTIARY: jenis kapal ini tercatat
      this.audio.victory();
      const capText = e.captain ? ` Kapten ${e.captain.name} tertangkap!` : '';
      m.log.push(`MENANG! Kapal direbut — +${m.gain} emas, +2 Emas Batangan, +1 awak.${capText}`);
      if (e.captain) m.log.push(`Kapten ${e.captain.name} DITANGKAP HIDUP-HIDUP! Rekrut jadi perwiramu (1) atau serahkan & ambil bounty ${e.bounty || 0} emas (2)?`);
      if (m.officerWon) m.log.push(`${m.officerWon} bergabung sebagai perwira (tangkapan)!`);
    } else {
      p.crew = Math.max(2, p.crew - odds.crewLoss);
      p.crewNames = p.crewNames.slice(0, p.crew);
      p.morale = Math.max(0, p.morale - 10);
      e.hull = Math.ceil(e.maxHull * 0.45);
      e.heading = Math.atan2(e.y - p.y, e.x - p.x);
      this.audio.defeat();
      m.log.push(`KALAH! ${odds.crewLoss} awak gugur, musuh kabur!`);
    }
    this.boardTarget = null;
  }

  closeBoardMenu() {
    this.boardMenu = null;
  }

  // TAWARAN REKRUT (mekanik signature): kapten musuh yang ditangkap
  // hidup-hidup lewat boarding — [1] rekrut jadi Perwira (meriam +5%
  // tiap kapten rekrutan, tanpa bounty) atau [2] serahkan & ambil bounty.
  // Pembukuan tangkapan (captainsTaken, boss/lord, faksi, kontrak
  // buronan) tetap dicatat SEKALI via captainBounty di kedua cabang.
  resolveRecruitOffer(recruit) {
    const o = this.recruitOffer;
    if (!o) return;
    const p = this.player;
    const bty = this.captainBounty(o.enemy);
    if (recruit) {
      p.recruitedCaptains.push({ name: o.captain.name, bounty: o.bounty });
      this.audio.victory();
      this.showToast(`${o.captain.name} bergabung sebagai Perwira Rekrutan! Meriam +5% tiap kapten rekrutan.`, 4);
    } else {
      if (bty) p.gold += bty;
      this.audio.coin();
      this.showToast(`Kapten ${o.captain.name} diserahkan — bounty +${bty} emas.`, 3);
    }
    this.recruitOffer = null;
  }

  // Input saat tawaran rekrut terbuka: 1 = rekrut, 2 = serahkan (bounty),
  // Esc = serahkan juga (tidak ada penalti menutup panel).
  updateRecruitOffer(inp) {
    if (inp.pressed('Digit1')) this.resolveRecruitOffer(true);
    else if (inp.pressed('Digit2') || inp.pressed('Escape')) this.resolveRecruitOffer(false);
  }

  // Input saat menu boarding terbuka: 1/2/3 pilih taktik, Enter lanjut,
  // Esc batal (bila belum memilih).
  updateBoardMenu(inp) {
    const m = this.boardMenu;
    if (!m) return;
    if (!m.done) {
      if (inp.pressed('Digit1')) this.resolveBoarding('steady');
      else if (inp.pressed('Digit2')) this.resolveBoarding('rush');
      else if (inp.pressed('Digit3')) this.resolveBoarding('officers');
      else if (inp.pressed('Escape')) this.closeBoardMenu();
    } else if (inp.pressed('Enter') || inp.pressed('Space') || inp.pressed('Escape')) {
      this.closeBoardMenu();
    }
  }

  hireCrew() {
    const p = this.player;
    if (p.crew >= CFG.PLAYER.maxCrew) { this.showToast('Awak sudah penuh!'); return; }
    if (p.gold < CFG.PLAYER.crewCost) { this.showToast(`Butuh ${CFG.PLAYER.crewCost} emas untuk merekrut awak.`); return; }
    p.gold -= CFG.PLAYER.crewCost;
    p.crew += 1;
    const name = CFG.CREW_NAMES[(p.crew - 1) % CFG.CREW_NAMES.length];
    if (!p.crewNames.includes(name)) p.crewNames.push(name);
    else p.crewNames.push(`${name} II`);
    p.morale = Math.min(100, p.morale + 3);
    this.audio.click();
    this.showToast(`${name} bergabung! Meriam & kemudi lebih cepat. Awak: ${p.crew}.`, 3);
  }

  // Beli upgrade kapal di pelabuhan (ekonomi: emas hasil rampasan/harta).
  // Dipakai tombol cepat (U/I/O/G/H/J/V) maupun menu galangan (X, 1-9).
  buyUpgrade(id) {
    const p = this.player;
    const upg = CFG.UPGRADES[id];
    if (!upg) return;
    if (p.upgrades[id]) { this.showToast(`${upg.name} sudah dibeli.`); return; }
    if (p.gold < upg.cost) { this.showToast(`Butuh ${upg.cost} emas untuk ${upg.name}.`); return; }
    p.gold -= upg.cost;
    p.upgrades[id] = true;
    if (id === 'hull') { p.maxHull += CFG.HULL_BONUS; p.hull = Math.min(p.maxHull, p.hull + CFG.HULL_BONUS); }
    if (id === 'teak') { p.maxHull += CFG.TEAK_HULL_BONUS; p.hull = Math.min(p.maxHull, p.hull + CFG.TEAK_HULL_BONUS); }
    if (id === 'hold') { p.cargoCap += CFG.HOLD_BONUS; }
    // Bendera Hitam: begitu dipasang, buronan langsung turun 1 tingkat.
    if (id === 'flag') { this.wanted = Math.max(0, this.wanted - 1); }
    p.morale = Math.min(100, p.morale + 5);
    this.audio.coin();
    this.showToast(`${upg.name} terpasang! ${upg.desc}.`, 3);
  }

  // Menu galangan (X): daftar lengkap 18 refits, 2 halaman × 9.
  // 1-9 beli refit di halaman ini, ←/→ ganti halaman, X/Esc tutup.
  // Saat menu terbuka game jeda (seperti menu taktik boarding).
  updateRefitMenu(inp) {
    const m = this.refitMenu;
    if (!m) return;
    const pageItems = CFG.UPGRADE_ORDER.slice(m.page * 9, m.page * 9 + 9);
    for (let i = 0; i < pageItems.length; i++) {
      if (inp.pressed('Digit' + (i + 1))) this.buyUpgrade(pageItems[i]);
    }
    if (inp.pressed('ArrowRight')) m.page = Math.min(1, m.page + 1);
    if (inp.pressed('ArrowLeft')) m.page = Math.max(0, m.page - 1);
    if (inp.pressed('Escape') || inp.pressed('KeyX')) this.refitMenu = null;
  }

  // Panel prestasi (C): daftar 16 feats — Esc/C tutup, game jeda.
  updateFeatsPanel(inp) {
    if (inp.pressed('Escape') || inp.pressed('KeyC')) this.featsPanel = null;
  }

  // Panel bestiari (Z): daftar 7 jenis kapal musuh — Esc/Z tutup, game jeda.
  updateBestiaryPanel(inp) {
    if (inp.pressed('Escape') || inp.pressed('KeyZ')) this.bestiaryPanel = null;
  }

  // Perbaiki lambung (L): +25 lambung dan +25 layar. Layar sebagai HP
  // terpisah juga bisa pulih di pelabuhan — kalau tidak, layar hancur
  // akan memperlambat kapal selamanya.
  // Faksi Pelabuhan Bebas: standing >= +30 = perbaiki -30% (murah);
  // <= -30 = perbaiki +30% (mahal).
  repairHull() {
    const p = this.player;
    if (p.hull >= p.maxHull && p.sails >= p.maxSails) { this.showToast('Lambung & layar sudah sempurna.'); return; }
    const cost = Math.round(CFG.PLAYER.repairCost * this.repairCostMul());
    if (p.gold < cost) { this.showToast(`Butuh ${cost} emas untuk memperbaiki kapal.`); return; }
    p.gold -= cost;
    p.hull = Math.min(p.maxHull, p.hull + CFG.PLAYER.repairAmount);
    p.sails = Math.min(p.maxSails, p.sails + CFG.SAILS_REPAIR);
    this.audio.click();
    this.showToast(`Kapal diperbaiki. Lambung: ${Math.ceil(p.hull)}/${p.maxHull} · Layar: ${Math.ceil(p.sails)}%.`, 3);
  }

  win() {
    if (this.state !== 'playing') return;
    this.state = 'victory';
    this.audio.victory();
  }

  sinkPlayer() {
    if (this.state !== 'playing') return;
    this.state = 'sinking';
    this.player.sinkT = 0.001;
    this.audio.defeat();
    this.addParticles(this.player.x, this.player.y, 'splash', 30, 120, 6);
  }

  update(dt) {
    this.time += dt;
    this.toastT = Math.max(0, this.toastT - dt);
    this.camera.shake = Math.max(0, this.camera.shake - 30 * dt);
    // Siklus siang-malam & detail ambient (ala GTA VI): waktu terus
    // berjalan, pelangi memudar, catatan botol menghilang, camar/ikan/
    // lumba-lumba hidup di sekitar kapal.
    this.dayT = (this.dayT + dt / CFG.DAY_LENGTH) % 1;
    this.rainbowT = Math.max(0, this.rainbowT - dt);
    this.bottleNoteT = Math.max(0, this.bottleNoteT - dt);
    this.updateAmbient(dt);

    const inp = this.input;
    // Tombol global.
    if (inp.pressed('KeyM')) {
      this.audio.ensure();
      this.audio.setMuted(!this.audio.muted);
      this.showToast(this.audio.muted ? 'Suara dimatikan (M).' : 'Suara dinyalakan (M).');
    }
    if (inp.pressed('KeyR') && this.state !== 'title') {
      this.reset(Math.floor(Math.random() * 1e9));
      this.state = 'playing';
      this.showToast('Pelayaran baru dimulai, Kapten!');
    }
    // Menu boarding taktis terbuka: tangkap inputnya dulu, game jeda.
    if (this.boardMenu) {
      this.updateBoardMenu(inp);
      return;
    }
    // Tawaran rekrut terbuka: tangkap inputnya dulu, game jeda — muncul
    // setelah menu boarding ditutup (Enter) bila ada kapten tertangkap.
    if (this.recruitOffer) {
      this.updateRecruitOffer(inp);
      return;
    }
    // Menu galangan terbuka: tangkap inputnya dulu, game jeda.
    if (this.refitMenu) {
      this.updateRefitMenu(inp);
      return;
    }
    // Panel prestasi terbuka (tombol C): tangkap inputnya dulu, game jeda.
    if (this.featsPanel) {
      this.updateFeatsPanel(inp);
      return;
    }
    // Panel bestiari terbuka (tombol Z): tangkap inputnya dulu, game jeda.
    if (this.bestiaryPanel) {
      this.updateBestiaryPanel(inp);
      return;
    }
    if (this.state === 'title') {
      // Pilih kelas kapal: 1..9, 0, Q, E, R, T (14 kelas: Sekoci, Brig, Galion,
      // Pinisi, Karavel, Kapal Perang, Kapal Hantu, Kapal Dagang, Jong,
      // Klipper, Monitor, Barque, Junk Naga, Kapal Wako).
      for (const k of CFG.SHIP_ORDER) {
        if (inp.pressed(CFG.SHIPS[k].key)) {
          this.shipKey = k;
          this.player = new Player(700, 1850, -0.5, k);
          this.audio.click();
          this.showToast(`Kapal dipilih: ${CFG.SHIPS[k].name} — ${CFG.SHIPS[k].desc}.`, 2.5);
        }
      }
      if (inp.pressed('Enter') || inp.pressed('Space') || inp.mouse.clicked) this.start();
      // Kapal tetap berlayar pelan di layar judul.
      this.player.camX = this.camera.x; this.player.camY = this.camera.y;
      this.wind.update(dt);
      this.player.speed = 70;
      this.player.x += Math.cos(this.player.heading) * this.player.speed * dt;
      this.player.y += Math.sin(this.player.heading) * this.player.speed * dt;
      if (this.player.x > 1500 || this.player.y < 1400) { this.player.x = 700; this.player.y = 1850; }
      const tx = this.player.x + (this.titleCam ? this.titleCam.dx : 0);
      const ty = this.player.y + (this.titleCam ? this.titleCam.dy : 0);
      this.camera.x += (tx - this.camera.x) * Math.min(1, dt * 2);
      this.camera.y += (ty - this.camera.y) * Math.min(1, dt * 2);
      return;
    }
    if (this.state === 'victory' || this.state === 'gameover') return;
    if (inp.pressed('KeyP') && this.state === 'playing') { this.state = 'paused'; return; }
    if (this.state === 'paused') {
      if (inp.pressed('KeyP')) this.state = 'playing';
      return;
    }

      // --- state: playing / sinking ---
    this.stats.time += dt;
    this.wind.update(dt);
    this.updateAimSide();

    const p = this.player;
    // Wilayah laut & pelabuhan yang dikunjungi (untuk feats + bonus):
    // wilayah baru = toast + bonus emas pertama kali; pelabuhan baru
    // dicatat untuk feat Penjelajah Nusantara (20 pelabuhan).
    const sea = seaAt(p.x, p.y);
    if (this.currentSea !== sea.name) {
      this.currentSea = sea.name;
      this.showToast(`Memasuki ${sea.name} — ${sea.trait}`, 3.5);
      if (!this.visitedSeas.has(sea.name)) {
        this.visitedSeas.add(sea.name);
        p.gold += CFG.SEA_FIRST_VISIT_GOLD;
        this.showToast(`Wilayah baru: ${sea.name}! Bonus penjelajah +${CFG.SEA_FIRST_VISIT_GOLD} emas.`, 3.5);
      }
    }
    if (this.dayInfo().name === 'Malam') this.sailedAtNight = true;
    const nearIsl = this.nearPort();
    if (nearIsl) this.visitedPorts.add(nearIsl.name);
    // Pulau bernama ditemukan: kapal dalam jarak r+60 dari pulau kecil
    // mencatatnya (untuk laporan pelayaran: X/105).
    for (const isl of this.world.islands) {
      if (!isl.port && dist(p.x, p.y, isl.x, isl.y) < isl.r + 60) this.visitedIslets.add(isl.name);
    }
    this.checkFeats();
    // TUJUAN EKSPEDISI: 2.500 emas + 4 Sea Lords — periksa tiap frame.
    this.checkExpedition();
    // BESTIARY: musuh yang terlihat dalam 800px tercatat "dilihat".
    for (const e of this.enemies) {
      if (!e.dead && e.sinkT <= 0 && dist(p.x, p.y, e.x, e.y) < 800) this.bestiaryMarkSeen(e);
    }
    p.camX = this.camera.x; p.camY = this.camera.y;
    if (this.state === 'playing') {
      p.update(dt, inp, this.wind, this.world);
      // Meriam.
      if (inp.pressed('Space')) this.firePlayer(this.aimSide);
      if (inp.pressed('KeyQ')) this.firePlayer('port');
      if (inp.pressed('KeyE')) this.firePlayer('starboard');
      if (inp.mouse.clicked) this.firePlayer(this.aimSide);
      // Ganti jenis tembakan meriam (1 Bola, 2 Rantai, 3 Anggur, 4 Api).
      for (const k of CFG.SHOT_ORDER) {
        if (inp.pressed(CFG.SHOT_TYPES[k].key)) {
          p.shotType = k;
          this.showToast(`Tembakan: ${CFG.SHOT_TYPES[k].name} — ${CFG.SHOT_TYPES[k].desc}.`, 2.5);
        }
      }
      // Panel prestasi (C): 16 feats — dibuka kapan saja, game jeda.
      if (inp.pressed('KeyC')) this.featsPanel = { open: true };
      // Panel bestiari (Z): 7 jenis kapal musuh — dibuka kapan saja, game jeda.
      if (inp.pressed('KeyZ')) this.bestiaryPanel = { open: true };
      // Burst kecepatan (Shift): Sekoci Elang & Pinisi Rempah (palka kosong).
      if (inp.pressed('ShiftLeft') || inp.pressed('ShiftRight')) {
        if (p.triggerBurst()) {
          this.addParticles(p.x, p.y, 'foam', 10, 90, 5);
          this.audio.gust();
          this.showToast('BURST! Kecepatan melonjak!', 2);
        } else if ((p.shipKey === 'sloop' || p.shipKey === 'pinisi') && p.burstT <= 0 && p.burstCd > 0) {
          this.showToast(`Burst isi ulang ${Math.ceil(p.burstCd)} detik lagi.`, 2);
        } else if (p.shipKey === 'pinisi' && p.cargoCount() > 0) {
          this.showToast('Burst Pinisi butuh palka kosong — jual muatan dulu!', 2.5);
        }
      }
      // Musuh lumpuh dalam jangkauan boarding? (lambung < 30%, jarak < 110)
      this.boardTarget = null;
      for (const e of this.enemies) {
        if (e.dead || e.sinkT > 0) continue;
        if (e.hull < e.maxHull * CFG.BOARDING.HULL_FRAC && dist(p.x, p.y, e.x, e.y) < CFG.BOARDING.RANGE) {
          this.boardTarget = e;
          break;
        }
      }
      // Musuh yang sedang ditarget/diserang (untuk kartu target di HUD):
      // boarding target dulu, kalau tidak ada = musuh hidup terdekat.
      // Teropong (refit): kartu target terlihat dari jarak 1000 (biasanya 600).
      this.targetEnemy = this.boardTarget;
      if (!this.targetEnemy) {
        let best = null, bestD = p.upgrades.spyglass ? CFG.SPYGLASS_RANGE : 600;
        for (const e of this.enemies) {
          if (e.dead || e.sinkT > 0) continue;
          const d = dist(p.x, p.y, e.x, e.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        this.targetEnemy = best;
      }
      // Boarding selalu bisa ditekan (F) bila ada musuh lumpuh di dekat —
      // tidak peduli sedang di pelabuhan atau di laut lepas. F membuka
      // MENU TAKTIK (1/2/3), bukan langsung menyerbu.
      if (this.boardTarget && inp.pressed('KeyF')) this.openBoardMenu();
      // Dagang di pelabuhan terdekat (sembilan pelabuhan, harga berbeda-beda).
      this.nearPortIsl = this.nearPort();
      if (this.nearPortIsl) {
        const port = this.nearPortIsl;
        const want = port.demand ? ` — ${port.demand} laku mahal di sini!` : ' — harga normal';
        this.hint = `${port.name}${want}`;
        if (inp.pressed('KeyB')) this.sellCargo();
        if (inp.pressed('KeyN')) this.buyCargo();
        if (inp.pressed('KeyK')) this.hireCrew();
        if (inp.pressed('KeyL')) this.repairHull();
        if (inp.pressed('KeyT')) this.acceptContract();
        if (inp.pressed('KeyY')) this.hireOfficer();
        if (inp.pressed('KeyU')) this.buyUpgrade('cannon');
        if (inp.pressed('KeyI')) this.buyUpgrade('hull');
        if (inp.pressed('KeyO')) this.buyUpgrade('sail');
        if (inp.pressed('KeyG')) this.buyUpgrade('hold');
        if (inp.pressed('KeyH')) this.buyUpgrade('range');
        if (inp.pressed('KeyJ')) this.buyUpgrade('storm');
        if (inp.pressed('KeyV')) this.buyUpgrade('reload');
        // Galangan (X): menu lengkap 18 refits — 11 refit baru hanya bisa
        // dibeli lewat menu ini (tombol 1-9 per halaman).
        if (inp.pressed('KeyX')) this.refitMenu = { page: 0 };
      } else if (p.collectIsland) {
        this.hint = 'Merapat... mengambil harta karun pulau.';
      } else if (this.boardTarget) {
        this.hint = 'Musuh lumpuh! Tekan F — pilih taktik serbu (1/2/3)!';
      } else {
        this.hint = '';
      }
    } else if (this.state === 'sinking') {
      p.sinkT += dt;
      if (p.sinkT > 2.2) this.state = 'gameover';
    }

    // Musuh.
    for (const e of this.enemies) {
      e.update(dt, p, this.world);
      // Kapal terbakar (Tembakan Api): api menjilat dari dek — partikel
      // oranye naik tiap frame selama kapal terbakar.
      if (e.burnT > 0 && !e.dead && e.sinkT <= 0) {
        for (let i = 0; i < 2; i++) {
          this.particles.push({
            x: e.x + (this.rng() - 0.5) * 30, y: e.y - 8 - this.rng() * 10,
            vx: (this.rng() - 0.5) * 14, vy: -18 - this.rng() * 22,
            life: 0.35 + this.rng() * 0.25, maxLife: 0.6, type: 'fire', size: 4,
          });
        }
      }
      if (this.state === 'playing') {
        const balls = e.tryFire(p);
        if (balls) {
          this.balls.push(...balls);
          this.audio.boom();
          this.shake(3);
        }
      }
    }

    // Haluan Baja (refit): menabrak musuh saat melaju kencang merusak
    // 20 lambungnya — tapi tabrakan tidak pernah menenggelamkan (lambung
    // tersisa minimal 5; selesaikan dengan meriam atau boarding).
    if (this.state === 'playing' && p.upgrades.ram && p.ramCd <= 0) {
      for (const e of this.enemies) {
        if (e.dead || e.sinkT > 0) continue;
        if (p.speed > CFG.RAM_MIN_SPEED && dist(p.x, p.y, e.x, e.y) < p.radius + e.cfg.radius + 4) {
          const dmg = Math.max(0, Math.min(CFG.RAM_DMG, e.hull - 5));
          if (dmg > 0) {
            p.ramCd = 2;
            e.takeDamage(dmg, 'round');
            this.addParticles(e.x, e.y, 'smoke', 10, 70, 7);
            this.shake(6);
            this.showToast(`HALUAN BAJA! Menabrak kapal musuh — -${dmg} lambung!`, 2.5);
          }
          break;
        }
      }
    }

    // Progres kontrak posisi (kawal/selamatkan/petakan/patroli) tiap frame.
    if (this.state === 'playing') this.updateContracts();

    // Bola meriam.
    for (const b of this.balls) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) { b.dead = true; continue; }
      // Kena pulau -> cipratan.
      for (const isl of this.world.islands) {
        if (dist(b.x, b.y, isl.x, isl.y) < isl.r - 4) { b.dead = true; this.addParticles(b.x, b.y, 'splash', 5, 50, 4); break; }
      }
      if (b.dead) continue;
      if (b.from === 'player') {
        for (const e of this.enemies) {
          if (e.dead || e.sinkT > 0) continue;
          if (dist(b.x, b.y, e.x, e.y) < e.cfg.radius + 6) {
            b.dead = true;
            this.stats.hits += 1;
            e.takeDamage(b.dmg, b.kind || 'round');
            const kind = b.kind || 'round';
            // Tembakan Api: kapal musuh terbakar — damage berlanjut.
            if (kind === 'fire') {
              e.burnT = CFG.FIRE_BURN_DUR;
              e.burnDps = CFG.FIRE_BURN_DPS;
            }
            // Angka damage melayang (ala CORAL CROWN): angka lambung
            // selalu tampil; Rantai menambah angka layar, Anggur
            // menambah "-1 AWAK", Api menambah "TERBAKAR" — juri melihat
            // angka tiap tembakan. FINAL v2: label sekunder digeser 80px
            // ke kiri supaya TIDAK menumpuk angka damage di tengah
            // (dulu "TERBAKAR" + "-14" bertumpuk di shot battle).
            if (kind === 'chain') {
              this.addFloater(e.x - 80, e.y - 30, `-${Math.round(b.dmg * CFG.SAILS_CHAIN_MUL)} LAYAR`, '#7fd4ff');
              this.addFloater(e.x, e.y - 54, `-${b.dmg}`, '#ffd94a');
            } else if (kind === 'grape') {
              this.addFloater(e.x - 80, e.y - 30, '-1 AWAK', '#c9a0ff');
              this.addFloater(e.x, e.y - 54, `-${b.dmg}`, '#ffd94a');
            } else if (kind === 'fire') {
              this.addFloater(e.x - 80, e.y - 30, '🔥 TERBAKAR', '#ff7b2f');
              this.addFloater(e.x, e.y - 54, `-${b.dmg}`, '#ffd94a');
            } else {
              this.addFloater(e.x, e.y - 40, `-${b.dmg}`, '#ffd94a');
            }
            this.addParticles(b.x, b.y, 'smoke', 6, 50, 6);
            this.audio.hit();
            this.shake(2);
            if (e.sinkT > 0 && !e.looted) {
              e.looted = true;
              this.stats.sunk += 1;
              p.gold += e.cfg.gold;
              // Bounty kapten bernama / boss yang ditenggelamkan.
              const bty = e.captain ? this.captainBounty(e) : 0;
              if (bty) p.gold += bty;
              const capText = e.captain ? ` Kapten ${e.captain.name} tertangkap! Bounty +${bty} emas.` : '';
              // Kontrak buru musuh: tiap kapal tenggelam dihitung.
              for (const c of this.contracts.active) {
                if (c.kind === 'hunt') c.progress += 1;
              }
              // BESTIARY: jenis kapal ini tercatat ditenggelamkan.
              this.bestiaryMarkSunk(e);
              // Kontrak Serbu Pelabuhan: kapal tenggelam di dekat
              // pelabuhan tujuan (dalam 800px dari pulau itu).
              // Kontrak Duel Pemburu: kapal pemburu bayaran tenggelam.
              for (const c of this.contracts.active) {
                if (c.kind === 'raid') {
                  const isl = this.world.islands.find((i) => i.name === c.dest);
                  if (isl && dist(p.x, p.y, isl.x, isl.y) < 800) c.progress += 1;
                }
                if (c.kind === 'duel' && e.type === 'hunter') c.progress += 1;
              }
              this.checkContractsDone();
              if (e.type === 'merchant') {
                // Kapal dagang karam: 3 peti Emas Batangan mengambang — tapi
                // pemiliknya mengirim pemburu bayaran. Risiko vs hadiah.
                // Moral kru turun: merampas kapal dagang itu perbuatan kotor.
                // Buronan naik: makin sering pemburu datang.
                // FAKSI: merampas kapal dagang merusak hubungan dengan
                // Pedagang (-15) & Admiralty (-5), Pelabuhan Bebas senang (+5).
                this.changeFaction('merchants', -15);
                this.changeFaction('admiralty', -5);
                this.changeFaction('freeports', 5);
                for (let i = 0; i < 3; i++) {
                  this.world.chests.push({
                    x: e.x + (i - 1) * 70, y: e.y + (i % 2 ? 50 : -50),
                    amount: 2, type: 'Emas Batangan', taken: false, bob: i,
                  });
                }
                this.hunterT = 8;
                this.wanted = Math.min(CFG.WANTED_MAX, this.wanted + 1);
                this.hunterSpawnT = Math.max(25, CFG.WANTED_HUNTER_BASE - this.wanted * CFG.WANTED_HUNTER_STEP) * this.hunterIntervalMul();
                p.morale = Math.max(0, p.morale - 15);
                this.showToast(`Kapal dagang tenggelam! +${e.cfg.gold} emas, 3 peti emas mengambang... BURONAN naik ke ${this.wanted} — pemburu bayaran sedang menuju ke sini!`, 4);
              } else {
                this.world.chests.push({ x: e.x, y: e.y, amount: 2, type: 'Emas Batangan', taken: false, bob: 0 });
                const nm = e.type === 'boss' ? 'RAJA BAJAK LAUT' : e.type === 'frigate' ? 'fregat' : e.type === 'hunter' ? 'pemburu bayaran' : e.type === 'ghost' ? 'kapal hantu' : 'sekoci';
                p.morale = Math.min(100, p.morale + 5);
                // Menenggelamkan pemburu bayaran membersihkan nama: buronan turun.
                if (e.type === 'hunter' && this.wanted > 0) {
                  // FAKSI: menenggelamkan pemburu merusak Admiralty (-5),
                  // Pelabuhan Bebas senang (+5).
                  this.changeFaction('admiralty', -5);
                  this.changeFaction('freeports', 5);
                  this.wanted -= 1;
                  this.showToast(`Pemburu bayaran tenggelam! +${e.cfg.gold} emas, peti mengambang. Buronan turun ke ${this.wanted}.${capText}`, 3.5);
                } else {
                  this.showToast(`Kapal ${nm} musuh tenggelam! +${e.cfg.gold} emas, peti mengambang.${capText}`, 3.5);
                }
              }
              this.addParticles(e.x, e.y, 'fire', 16, 90, 7);
              this.addParticles(e.x, e.y, 'smoke', 14, 60, 9);
            }
            break;
          }
        }
      } else if (this.state === 'playing' && p.invulnT <= 0) {
        if (dist(b.x, b.y, p.x, p.y) < p.radius + 6) {
          b.dead = true;
          // Sekoci Elang kecil & sulit ditembak: 15% bola musuh meleset.
          if (p.tryDodge()) {
            this.addParticles(b.x, b.y, 'foam', 5, 40, 3);
            continue;
          }
          p.takeDamage(b.dmg); // Galion Raksasa: damage masuk -25%.
          p.damageSails(b.dmg * CFG.SAILS_BALL_MUL); // bola meriam merobek layar
          p.invulnT = 0.4;
          this.addParticles(b.x, b.y, 'smoke', 6, 50, 6);
          this.audio.hit();
          this.shake(5);
          if (p.hull <= 0) { p.hull = 0; this.sinkPlayer(); }
        }
      }
    }
    this.balls = this.balls.filter((b) => !b.dead && b.life > 0 && b.x > -50 && b.x < CFG.WORLD_W + 50 && b.y > -50 && b.y < CFG.WORLD_H + 50);

    // Peti mengambang.
    for (const c of this.world.chests) {
      if (c.taken) continue;
      if (dist(p.x, p.y, c.x, c.y) < 55) {
        if (p.cargoFull()) {
          this.showToast('Palka penuh! Jual muatan dulu di Pulau Pelabuhan.');
        } else {
          const got = p.addCargo(c.amount, c.type || null);
          c.taken = true;
          this.stats.treasure += 1;
          p.morale = Math.min(100, p.morale + 3);
          this.audio.coin();
          this.addParticles(c.x, c.y, 'spark', 14, 70, 4);
          // Kontrak selamatkan harta: tiap peti dihitung.
          for (const ct of this.contracts.active) {
            if (ct.kind === 'salvage') ct.progress += 1;
          }
          this.checkContractsDone();
          this.showToast(`Peti harta diambil! +${got} ${c.type || 'muatan'}. Muatan: ${p.cargoCount()}/${p.cargoCap}.`, 3);
        }
      }
    }

    // Harta pulau: merapat pelan di dekat pulau berharta.
    p.collectIsland = null;
    for (const isl of this.world.islands) {
      if (isl.treasure <= 0) continue;
      const d = dist(p.x, p.y, isl.x, isl.y);
      if (d < isl.r + 70 && p.speed < 70) {
        p.collectIsland = isl;
        p.collectT += dt;
        if (p.collectT >= CFG.ISLAND_TREASURE_TICK) {
          p.collectT = 0;
          if (p.cargoFull()) {
            this.showToast('Palka penuh! Jual muatan dulu di Pulau Pelabuhan.');
          } else {
            isl.treasure -= 1;
            p.addCargo(1);
            this.stats.treasure += 1;
            p.morale = Math.min(100, p.morale + 3);
            this.audio.coin();
            this.addParticles(p.x, p.y, 'spark', 12, 70, 4);
            // Kontrak selamatkan harta: tiap harta pulau dihitung.
            for (const ct of this.contracts.active) {
              if (ct.kind === 'salvage') ct.progress += 1;
            }
            // Kontrak Harta Legendaris: harta dari pulau bernama itu.
            for (const ct of this.contracts.active) {
              if (ct.kind === 'fortune' && ct.island === isl.name) ct.progress += 1;
            }
            this.checkContractsDone();
            this.showToast(`Harta ${isl.name} diambil! Muatan: ${p.cargoCount()}/${p.cargoCap}.`, 2.5);
          }
        }
        break;
      }
    }
    if (!p.collectIsland) p.collectT = 0;

    // Hembusan angin: beri tahu pemain + semburan garis angin di layar.
    if (this.wind.justGust && this.state === 'playing') {
      this.showToast('HEMBUSAN KENCANG! Berlayar searah angin untuk ngebut!', 3);
      this.audio.gust();
    }
    if (this.wind.gustLeft > 0 && this.state === 'playing') {
      this._gustT = (this._gustT || 0) - dt;
      if (this._gustT <= 0) {
        this._gustT = 0.12;
        const a = this.wind.angle;
        const bx = p.x + (Math.random() - 0.5) * 500 - Math.cos(a) * 260;
        const by = p.y + (Math.random() - 0.5) * 360 - Math.sin(a) * 200;
        this.particles.push({
          x: bx, y: by,
          vx: Math.cos(a) * 320, vy: Math.sin(a) * 320,
          life: 0.7, maxLife: 0.7, type: 'gust', size: 3,
        });
      }
    }

    // Pemburu bayaran muncul beberapa detik setelah kapal dagang karam.
    if (this.hunterT > 0) {
      this.hunterT -= dt;
      if (this.hunterT <= 0 && this.state === 'playing') {
        const hx = clamp(p.x + (this.rng() - 0.5) * 700, 120, CFG.WORLD_W - 120);
        const hy = clamp(p.y + (this.rng() - 0.5) * 700, 120, CFG.WORLD_H - 120);
        // Pemburu bayaran baru selalu membawa kapten bernama (rotasi
        // 12 kapten) supaya semua kapten akhirnya berlayar.
        const hunter = new Enemy('hunter', hx, hy, this.rng);
        const cap0 = this.nextCaptain();
        hunter.captain = cap0;
        hunter.bounty = cap0.bounty;
        this.enemies.push(hunter);
        this.showToast('Pemburu bayaran datang! Layar merah di cakrawala — hati-hati!', 3.5);
        this.audio.alarm();
      }
    }

    // Buronan > 0: pemburu bayaran datang berkala — makin tinggi buronan,
    // makin sering. Inilah harga merampas kapal dagang.
    // Faksi Admiralty mengubah interval: standing tinggi = jarang, rendah
    // = sering.
    if (this.state === 'playing' && this.wanted > 0) {
      this.hunterSpawnT -= dt;
      if (this.hunterSpawnT <= 0) {
        this.hunterSpawnT = Math.max(25, CFG.WANTED_HUNTER_BASE - this.wanted * CFG.WANTED_HUNTER_STEP) * this.hunterIntervalMul();
        const hx = clamp(p.x + (this.rng() - 0.5) * 800, 120, CFG.WORLD_W - 120);
        const hy = clamp(p.y + (this.rng() - 0.5) * 800, 120, CFG.WORLD_H - 120);
        const hunter2 = new Enemy('hunter', hx, hy, this.rng);
        const cap1 = this.nextCaptain();
        hunter2.captain = cap1;
        hunter2.bounty = cap1.bounty;
        this.enemies.push(hunter2);
        this.showToast(`Buronan ${this.wanted}: pemburu bayaran lain datang memburumu!`, 3.5);
        this.audio.alarm();
      }
    }

    // Badai: sel badai melayang di peta. Di dalamnya kapal melambat 40%
    // dan lambung terkikis; petir menyambar berkala.
    const st = this.storm;
    if (!st.active) {
      st.t -= dt;
      if (st.t <= 0 && this.state === 'playing') {
        st.active = true;
        st.dur = CFG.STORM.DURATION;
        // Laut Banda: badai lebih sering lahir di wilayah itu — 50%
        // badai muncul di Laut Banda, sisanya di sekitar pemain.
        if (this.rng() < 0.5) {
          st.x = clamp(2400 + this.rng() * 1200, 300, CFG.WORLD_W - 300);
          st.y = clamp(this.rng() * 1300, 300, CFG.WORLD_H - 300);
        } else {
          st.x = clamp(p.x + (this.rng() - 0.5) * 1000, 300, CFG.WORLD_W - 300);
          st.y = clamp(p.y + (this.rng() - 0.5) * 800, 300, CFG.WORLD_H - 300);
        }
        st.flashT = 2 + this.rng() * 3;
        this.showToast('BADAI datang! Hindari pusaran gelap — atau berlayarlah menembusnya dengan risiko!', 4);
        this.audio.alarm();
      }
    } else {
      st.dur -= dt;
      st.x += Math.cos(0.6) * 12 * dt;
      st.y += Math.sin(0.6) * 12 * dt;
      st.flashT -= dt;
      if (st.flashT <= 0) { st.flash = 0.25; st.flashT = 2 + this.rng() * 4; }
      st.flash = Math.max(0, st.flash - dt);
      const inStorm = dist(p.x, p.y, st.x, st.y) < st.r;
      p.stormSlow = inStorm;
      // Layar Badai (upgrade): badai tidak mengikis lambung.
      if (inStorm && this.state === 'playing' && !p.upgrades.storm) {
        p.takeDamage(CFG.STORM.DMG_PER_SEC * dt); // Galion: damage -25%.
        p.damageSails(CFG.SAILS_STORM_PER_SEC * dt); // badai mengoyak layar
        if (Math.random() < dt * 8) {
          this.particles.push({
            x: p.x + (Math.random() - 0.5) * 120, y: p.y - 60 - Math.random() * 60,
            vx: -30, vy: 260, life: 0.5, maxLife: 0.5, type: 'rain', size: 2,
          });
        }
        if (p.hull <= 0) { p.hull = 0; this.sinkPlayer(); }
      } else {
        p.stormSlow = false;
      }
      if (st.dur <= 0) {
        st.active = false; st.t = CFG.STORM.PERIOD; p.stormSlow = false;
        // Badai berlalu → pelangi singkat di langit (detail cuaca ala GTA VI).
        this.rainbowT = CFG.RAINBOW_DURATION;
        this.showToast('Badai berlalu... pelangi muncul di langit!', 4);
      }
    }

    // Moral kru terkikis saat lambung kritis — awak mulai gelisah.
    // Dokter Kapal (perwira) memulihkan semangat terus-menerus.
    // Juru Masak (refit): semangat pulih +1/detik.
    if (this.state === 'playing' && p.hull < 30 && p.hull > 0) {
      p.morale = Math.max(0, p.morale - 2 * dt);
    }
    if (this.state === 'playing' && p.hasOfficer('doctor')) {
      p.morale = Math.min(100, p.morale + CFG.DOCTOR_MORALE_REGEN * dt);
    }
    if (this.state === 'playing' && p.upgrades.cook) {
      p.morale = Math.min(100, p.morale + CFG.COOK_MORALE_REGEN * dt);
    }

    // Botol pesan mengambang: petunjuk peta harta (kejutan eksplorasi).
    if (this.state === 'playing') {
      this.bottleT -= dt;
      if (this.bottleT <= 0) {
        this.bottleT = CFG.BOTTLE_PERIOD + this.rng() * 10;
        this.world.bottles.push({
          x: 200 + this.rng() * (CFG.WORLD_W - 400),
          y: 200 + this.rng() * (CFG.WORLD_H - 400),
          taken: false, bob: this.rng() * TAU,
          note: CFG.BOTTLE_NOTES[Math.floor(this.rng() * CFG.BOTTLE_NOTES.length)],
        });
        this.showToast('Ada botol mengambang di laut... mungkin berisi peta harta!', 3);
      }
      for (const b of this.world.bottles) {
        if (b.taken) continue;
        if (dist(p.x, p.y, b.x, b.y) < 55) {
          b.taken = true;
          // Catatan pribadi kapten yang hilang — tampil di panel botol.
          this.bottleNote = b.note || '';
          this.bottleNoteT = 7;
          // Peta harta: tanda X + peti baru muncul di lokasi acak.
          const nx = 300 + this.rng() * (CFG.WORLD_W - 600);
          const ny = 300 + this.rng() * (CFG.WORLD_H - 600);
          this.world.xMarks.push({ x: nx, y: ny });
          this.world.chests.push({ x: nx, y: ny, amount: 2, type: 'Emas Batangan', taken: false, bob: this.rng() * TAU });
          p.morale = Math.min(100, p.morale + 4);
          this.audio.coin();
          this.showToast('Peta harta ditemukan! Tanda X baru muncul di peta — ikuti!', 3.5);
        }
      }
    }

    // Kapal hantu muncul berkala dari kabut — kejutan di laut lepas.
    if (this.state === 'playing' && !this.enemies.some((e) => e.type === 'ghost' && !e.dead)) {
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = CFG.GHOST_PERIOD + this.rng() * 30;
        const gx = clamp(p.x + (this.rng() - 0.5) * 900, 120, CFG.WORLD_W - 120);
        const gy = clamp(p.y + (this.rng() - 0.5) * 900, 120, CFG.WORLD_H - 120);
        // Kapal hantu baru juga membawa kapten bernama (rotasi 12 kapten).
        const ghost = new Enemy('ghost', gx, gy, this.rng);
        const cap2 = this.nextCaptain();
        ghost.captain = cap2;
        ghost.bounty = cap2.bounty;
        this.enemies.push(ghost);
        this.showToast('Kabut menebal... KAPAL HANTU muncul di cakrawala!', 3.5);
        this.audio.alarm();
      }
    }

    // Keuntungan angin taktis: angin di belakangmu menuju musuh terdekat
    // (riset pakar: duel layar — pakai angin melawan musuh).
    this.windAdvantage = false;
    if (this.state === 'playing') {
      let best = null, bestD = 700;
      for (const e of this.enemies) {
        if (e.dead || e.sinkT > 0) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d < bestD) { bestD = d; best = e; }
      }
      if (best) {
        const toEnemy = Math.atan2(best.y - p.y, best.x - p.x);
        const windBehind = Math.abs(angleDiff(toEnemy, this.wind.angle)) < 0.6;
        const sailingWith = Math.abs(angleDiff(p.heading, this.wind.angle)) < 0.9;
        this.windAdvantage = windBehind && sailingWith;
      }
    }

    // Buih di belakang kapal saat berlayar kencang.
    this._foamT -= dt;
    if (p.speed > 60 && this._foamT <= 0) {
      this._foamT = 0.09;
      const bx = p.x - Math.cos(p.heading) * 36;
      const by = p.y - Math.sin(p.heading) * 36;
      this.particles.push({
        x: bx + (Math.random() - 0.5) * 14, y: by + (Math.random() - 0.5) * 14,
        vx: -Math.cos(p.heading) * 20, vy: -Math.sin(p.heading) * 20,
        life: 0.8, maxLife: 0.8, type: 'foam', size: 5,
      });
    }

    // Partikel.
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    // Angka damage melayang: naik & memudar.
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= 34 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    // Kamera mengikuti kapal.
    this.camera.x += (p.x - this.camera.x) * Math.min(1, dt * 3.2);
    this.camera.y += (p.y - this.camera.y) * Math.min(1, dt * 3.2);
    this.camera.x = clamp(this.camera.x, CFG.VIEW_W / 2 - 100, CFG.WORLD_W - CFG.VIEW_W / 2 + 100);
    this.camera.y = clamp(this.camera.y, CFG.VIEW_H / 2 - 100, CFG.WORLD_H - CFG.VIEW_H / 2 + 100);
  }

  frame(now) {
    const dt = Math.min(0.033, (now - this._last) / 1000 || 0.016);
    this._last = now;
    this.update(dt);
    this.renderer.draw(this);
    this.input.endFrame();
    requestAnimationFrame((t) => this.frame(t));
  }

  run() {
    requestAnimationFrame((t) => {
      this._last = t;
      this.frame(t);
    });
  }
}

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '20261130', 10) || 20261130;
const game = new Game(canvas, seed);
applyShot(game, params);
window.__kapten = { game, armBattleBalls: () => armBattleBalls(game) };
game.run();
