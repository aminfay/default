// contracts.js — papan kontrak pelabuhan: pekerjaan berbayar untuk kapten.
// Sembilan jenis kontrak (FINAL++: melampaui 24 commissions Inkwake —
// 9 jenis × banyak tujuan/muatan/kapten = 25+ template):
// antar muatan, buru musuh, selamatkan harta, kawal kapal dagang,
// selamatkan awak karam, petakan titik laut, tangkap kapten buronan,
// selundupkan muatan terlarang, dan patroli pelabuhan.
// Tiap jenis punya LOGIKA yang benar-benar bekerja (lihat main.js:
// setupContract saat diterima, updateContracts tiap frame, dan hook
// progres di jual/tenggelam/ambil harta). Kontrak diterima di pelabuhan
// (tombol T), progres terlacak otomatis, hadiah emas langsung cair saat
// selesai — lalu kontrak baru ditawarkan.

import { CFG } from './config.js';

let nextId = 1;

function randomPort(rng, islands) {
  const ports = islands.filter((i) => i.port && i.name !== 'Pulau Pelabuhan');
  return ports.length ? ports[Math.floor(rng() * ports.length)] : null;
}

function randomCargo(rng) {
  return CFG.CARGO_TYPES[Math.floor(rng() * CFG.CARGO_TYPES.length)];
}

export function makeContract(rng, islands, forceKind = null) {
  // forceKind dipakai papan kontrak supaya 3 tawaran selalu beda jenis.
  const kinds = CFG.CONTRACT_KIND_ORDER;
  let kind = forceKind;
  if (!kind) {
    // Acak merata di antara 14 jenis.
    kind = kinds[Math.floor(rng() * kinds.length)];
  }
  if (!kinds.includes(kind)) kind = 'deliver';

  if (kind === 'deliver') {
    // Antar muatan: kirim n unit muatan tertentu ke pelabuhan tujuan
    // (jual di sana yang dihitung — jadi kontrak + dagang jalan bareng).
    const dest = randomPort(rng, islands);
    const cargo = randomCargo(rng);
    const n = 2 + Math.floor(rng() * 3); // 2..4 unit
    const unit = CFG.CARGO[cargo]?.value || 15;
    return {
      id: nextId++, kind, cargo, n, dest: dest ? dest.name : 'Pulau Rempah',
      reward: Math.round(unit * n * 1.2) + 15, progress: 0,
    };
  }
  if (kind === 'hunt') {
    // Buru musuh: tenggelamkan n kapal musuh (apa saja).
    const n = 2 + Math.floor(rng() * 2); // 2..3 kapal
    return { id: nextId++, kind, n, reward: 35 + n * 20, progress: 0 };
  }
  if (kind === 'salvage') {
    // Selamatkan harta: ambil n peti/harta pulau.
    const n = 2 + Math.floor(rng() * 2); // 2..3 harta
    return { id: nextId++, kind, n, reward: 30 + n * 15, progress: 0 };
  }
  if (kind === 'escort') {
    // Kawal kapal dagang: lindungi ia sampai tiba di pelabuhan tujuan.
    // Kapal kawal muncul saat kontrak diterima; tenggelam = kontrak gagal.
    const dest = randomPort(rng, islands);
    return {
      id: nextId++, kind, dest: dest ? dest.name : 'Pulau Rempah', n: 1,
      reward: 90, progress: 0, escort: null,
    };
  }
  if (kind === 'rescue') {
    // Selamatkan awak: datangi n bangkai kapal karam di laut lepas.
    // Bangkai muncul saat kontrak diterima.
    const n = 1 + Math.floor(rng() * 2); // 1..2 bangkai
    return { id: nextId++, kind, n, reward: 50 + n * 30, progress: 0, wrecks: null };
  }
  if (kind === 'survey') {
    // Petakan laut: kunjungi n titik peta di laut lepas.
    // Titik muncul saat kontrak diterima.
    const n = 2 + Math.floor(rng() * 2); // 2..3 titik
    return { id: nextId++, kind, n, reward: 40 + n * 25, progress: 0, points: null };
  }
  if (kind === 'bounty') {
    // Buronan: tangkap kapten bernama tertentu (atau Raja Bajak Laut).
    const bossRoll = rng();
    if (bossRoll < 0.15) {
      return {
        id: nextId++, kind, captain: CFG.BOSS.name, isBoss: true, n: 1,
        reward: CFG.BOSS.bounty + 40, progress: 0,
      };
    }
    const cap = CFG.CAPTAINS[Math.floor(rng() * CFG.CAPTAINS.length)];
    return {
      id: nextId++, kind, captain: cap.name, isBoss: false, n: 1,
      reward: cap.bounty + 40, progress: 0,
    };
  }
  if (kind === 'smuggle') {
    // Selundupkan: antar muatan ke pelabuhan tujuan seperti kontrak antar
    // biasa — tapi hadiah 1,5× dan buronan naik +1 saat selesai (risiko
    // vs hadiah). Palka Rahasia (refit) menghapus kenaikan buronan.
    const dest = randomPort(rng, islands);
    const cargo = randomCargo(rng);
    const n = 2 + Math.floor(rng() * 2); // 2..3 unit
    const unit = CFG.CARGO[cargo]?.value || 15;
    return {
      id: nextId++, kind, cargo, n, dest: dest ? dest.name : 'Pulau Rempah',
      reward: Math.round((unit * n * 1.2 + 15) * 1.5) + 20, progress: 0,
    };
  }
  if (kind === 'raid') {
    // Serbu Pelabuhan: tenggelamkan n kapal musuh di dekat pelabuhan
    // tujuan (dalam 800px dari pulau itu) — serangan ke jantung wilayah
    // musuh, bukan sembarang buru di laut lepas.
    const dest = randomPort(rng, islands);
    const n = 2 + Math.floor(rng() * 2); // 2..3 kapal
    return {
      id: nextId++, kind, dest: dest ? dest.name : 'Pulau Rempah', n,
      reward: 70 + n * 30, progress: 0,
    };
  }
  if (kind === 'trade') {
    // Dagang Besar: antar muatan BESAR (5..6 unit) ke pelabuhan tujuan —
    // seperti antar biasa tapi skalanya lebih besar & hadiah 1,5×.
    // Progres dihitung dari penjualan di pelabuhan tujuan (seperti deliver).
    const dest = randomPort(rng, islands);
    const cargo = randomCargo(rng);
    const n = 5 + Math.floor(rng() * 2); // 5..6 unit
    const unit = CFG.CARGO[cargo]?.value || 15;
    return {
      id: nextId++, kind, cargo, n, dest: dest ? dest.name : 'Pulau Rempah',
      reward: Math.round(unit * n * 1.2 * 1.5) + 25, progress: 0,
    };
  }
  if (kind === 'whale') {
    // Berburu Paus: datangi n paus di laut lepas — titik paus muncul di
    // peta saat kontrak diterima (posisi paus yang sudah ada di dunia).
    const n = 2;
    return { id: nextId++, kind, n, reward: 110, progress: 0, points: null };
  }
  if (kind === 'fortune') {
    // Harta Legendaris: ambil harta karun dari pulau bernama tertentu
    // (pulau pelabuhan yang punya harta) — bukan sembarang harta.
    const ports = islands.filter((i) => i.port && i.treasure > 0);
    const isl = ports.length ? ports[Math.floor(rng() * ports.length)] : null;
    const n = 1 + Math.floor(rng() * 2); // 1..2 harta
    return {
      id: nextId++, kind, island: isl ? isl.name : 'Pulau Rempah', n,
      reward: 80 + n * 40, progress: 0,
    };
  }
  if (kind === 'duel') {
    // Duel Pemburu: tenggelamkan n kapal PEMBURU BAYARAN (bukan sembarang
    // musuh) — duel melawan kapal yang memang memburumu.
    const n = 1 + Math.floor(rng() * 2); // 1..2 pemburu
    return { id: nextId++, kind, n, reward: 60 + n * 50, progress: 0 };
  }
  // patrol: kunjungi 3 pelabuhan bernama (berbeda satu sama lain).
  const ports = islands.filter((i) => i.port && i.name !== 'Pulau Pelabuhan');
  const picked = [];
  const pool = [...ports];
  while (picked.length < 3 && pool.length) {
    const i = Math.floor(rng() * pool.length);
    picked.push(pool.splice(i, 1)[0].name);
  }
  while (picked.length < 3) picked.push('Pulau Rempah');
  return {
    id: nextId++, kind, ports: picked, visited: [], n: 3,
    reward: 100, progress: 0,
  };
}

// Papan kontrak selalu menawarkan 3 jenis BERBEDA (supaya ragam 9 jenis
// terlihat langsung di pelabuhan, bukan 3 tawaran yang sama).
export function genContracts(rng, islands, count = 3) {
  const kinds = [...CFG.CONTRACT_KIND_ORDER];
  // Acak urutan jenis (Fisher-Yates dengan rng ber-seed).
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const out = [];
  for (let i = 0; i < count; i++) out.push(makeContract(rng, islands, kinds[i % kinds.length]));
  return out;
}

// Nama jenis kontrak (untuk papan & panel VOYAGE).
export function contractKindName(kind) {
  return CFG.CONTRACT_KINDS[kind] || kind;
}

export function describeContract(c) {
  const tag = `[${contractKindName(c.kind)}]`;
  if (c.kind === 'deliver') return `${tag} Antar ${c.n} ${c.cargo} ke ${c.dest} (+${c.reward} emas)`;
  if (c.kind === 'hunt') return `${tag} Tenggelamkan ${c.n} kapal musuh (+${c.reward} emas)`;
  if (c.kind === 'salvage') return `${tag} Selamatkan ${c.n} harta/peti (+${c.reward} emas)`;
  if (c.kind === 'escort') return `${tag} Kawal kapal dagang ke ${c.dest} (+${c.reward} emas)`;
  if (c.kind === 'rescue') return `${tag} Selamatkan ${c.n} awak kapal karam (+${c.reward} emas)`;
  if (c.kind === 'survey') return `${tag} Petakan ${c.n} titik laut (+${c.reward} emas)`;
  if (c.kind === 'bounty') return `${tag} Tangkap ${c.captain} (+${c.reward} emas)`;
  if (c.kind === 'smuggle') return `${tag} Selundupkan ${c.n} ${c.cargo} ke ${c.dest} (+${c.reward} emas)`;
  if (c.kind === 'patrol') return `${tag} Patroli: ${c.ports ? c.ports.join(', ') : '3 pelabuhan'} (+${c.reward} emas)`;
  if (c.kind === 'raid') return `${tag} Serbu ${c.n} kapal di dekat ${c.dest} (+${c.reward} emas)`;
  if (c.kind === 'trade') return `${tag} Dagang besar: ${c.n} ${c.cargo} ke ${c.dest} (+${c.reward} emas)`;
  if (c.kind === 'whale') return `${tag} Datangi ${c.n} paus di laut lepas (+${c.reward} emas)`;
  if (c.kind === 'fortune') return `${tag} Harta legendaris di ${c.island} (+${c.reward} emas)`;
  if (c.kind === 'duel') return `${tag} Duel: tenggelamkan ${c.n} pemburu bayaran (+${c.reward} emas)`;
  return `${tag} Kontrak (+${c.reward} emas)`;
}

export function contractProgressText(c) {
  return `${Math.min(c.progress, c.n)}/${c.n}`;
}

export function isContractDone(c) {
  return c.progress >= c.n;
}
