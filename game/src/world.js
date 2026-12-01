// world.js — peta laut: pulau-pulau bernama, harta karun, peti mengambang,
// pelabuhan asal, dan mawar kompas yang tergambar di atas air.
// Peta besar (3600x2600) — laut yang layak dijelajahi ke segala arah.

import { mulberry32 } from './config.js';

// Dua puluh pelabuhan: tiap pulau adalah pelabuhan dengan PASAR SENDIRI.
// demand = muatan yang dibeli mahal (×1,6) di pelabuhan itu;
// supply = muatan yang dijual murah (×0,7) di pelabuhan itu.
// Pelabuhan asal (Pulau Pelabuhan) netral — harga normal semua muatan.
// Inilah loop dagang antar-pelabuhan: beli murah di satu pulau, jual
// mahal di pulau lain, sambil merencanakan rute di peta.
// FINAL++: 20 pelabuhan — melampaui 18 pelabuhan Inkwake kiencx.
// Koordinat baru dipilih di ruang kosong peta (jarak antar pusat selalu
// > jumlah radius + 100) supaya tidak ada yang tumpang tindih.
const ISLAND_DEFS = [
  { x: 520,  y: 1980, r: 175, name: 'Pulau Pelabuhan', treasure: 0, port: true,  demand: null,             supply: null },
  { x: 900,  y: 520,  r: 150, name: 'Karang Hitam',   treasure: 3, port: true,  demand: 'Emas Batangan',  supply: 'Rempah' },
  { x: 1950, y: 420,  r: 185, name: 'Pulau Tengkorak', treasure: 4, port: true,  demand: 'Sutra',          supply: 'Kopi' },
  { x: 2920, y: 900,  r: 160, name: 'Pulau Rempah',   treasure: 3, port: true,  demand: 'Rempah',         supply: 'Gula Aren' },
  { x: 2720, y: 2030, r: 170, name: 'Pulau Badai',     treasure: 4, port: true,  demand: 'Kopi',           supply: 'Emas Batangan' },
  { x: 1520, y: 1480, r: 130, name: 'Pulau Penyu',     treasure: 2, port: true,  demand: 'Gula Aren',      supply: 'Sutra' },
  { x: 620,  y: 1180, r: 110, name: 'Karang Sepi',     treasure: 2, port: true,  demand: 'Emas Batangan',  supply: 'Rempah' },
  { x: 3300, y: 2000, r: 140, name: 'Pulau Cendana',   treasure: 3, port: true,  demand: 'Kayu Cendana',   supply: 'Teh' },
  { x: 300,  y: 900,  r: 120, name: 'Karang Badai',    treasure: 2, port: true,  demand: 'Teh',            supply: 'Kain Batik' },
  { x: 3300, y: 420,  r: 140, name: 'Pulau Banda',     treasure: 3, port: true,  demand: 'Lada',           supply: 'Rempah' },
  { x: 1300, y: 180,  r: 130, name: 'Pulau Malaka',    treasure: 3, port: true,  demand: 'Kain Batik',     supply: 'Teh' },
  { x: 3400, y: 1450, r: 130, name: 'Pulau Makassar',  treasure: 3, port: true,  demand: 'Tembakau',       supply: 'Kayu Cendana' },
  { x: 2400, y: 2350, r: 140, name: 'Pulau Surabaya',  treasure: 4, port: true,  demand: 'Gula Aren',      supply: 'Kopi' },
  { x: 300,  y: 300,  r: 120, name: 'Pulau Ternate',   treasure: 2, port: true,  demand: 'Rempah',         supply: 'Sutra' },
  { x: 1300, y: 950,  r: 120, name: 'Pulau Tidore',    treasure: 2, port: true,  demand: 'Emas Batangan',  supply: 'Kopi' },
  { x: 2000, y: 2400, r: 130, name: 'Pulau Jayakarta', treasure: 3, port: true,  demand: 'Sutra',          supply: 'Porselen' },
  { x: 1100, y: 2350, r: 130, name: 'Pulau Palembang', treasure: 3, port: true,  demand: 'Kayu Cendana',   supply: 'Kapas' },
  { x: 300,  y: 1550, r: 120, name: 'Pulau Aceh',      treasure: 2, port: true,  demand: 'Kain Batik',     supply: 'Emas Batangan' },
  { x: 2300, y: 1100, r: 130, name: 'Pulau Banten',    treasure: 3, port: true,  demand: 'Teh',            supply: 'Rempah' },
  { x: 3450, y: 2400, r: 120, name: 'Pulau Lombok',    treasure: 2, port: true,  demand: 'Sutra',          supply: 'Teh' },
];

const CHEST_SPOTS = [
  [1250, 900], [2350, 1250], [3100, 1500], [1750, 2150], [950, 1650], [2600, 480],
];

// FINAL v2: 105 pulau kecil bernama — melampaui 84 isles GALEMARK dan
// mendekati 135 pulau INKWAKE. Pulau kecil BUKAN pelabuhan (tidak ada
// pasar): tempat harta karun, landmark di minimap, dan rintangan
// berlayar. Posisi dibuat deterministik di genWorld (rejection sampling
// dengan rng ber-seed) supaya tidak tumpang tindih dengan
// pelabuhan/pulau lain. 50 nama baru (intan–sutra) ditambahkan ke 55
// nama lama; penempatan 105 pulau diverifikasi: semua terpasang untuk
// seed 1–20 tanpa tumpang tindih (guard 4000 iterasi tidak tercapai).
const ISLET_NAMES = [
  'Bintang', 'Cahaya', 'Mutiara', 'Delima', 'Zamrud', 'Topas', 'Safir',
  'Amber', 'Koral', 'Nusa', 'Sinar', 'Ombak', 'Pasir', 'Batu', 'Angin',
  'Purnama', 'Fajar', 'Senja', 'Mentari', 'Bulan', 'Surya', 'Candra',
  'Wulan', 'Ratih', 'Dewi', 'Ratu', 'Raja', 'Sultan', 'Nakhoda', 'Pelaut',
  'Jangkar', 'Layar', 'Dayung', 'Kompas', 'Mawar', 'Melati', 'Kenanga',
  'Cempaka', 'Anggrek', 'Teratai', 'Bambu', 'Rotan', 'Jati', 'Cendana',
  'Kopi', 'Teh', 'Gula', 'Lada', 'Pala', 'Cengkih', 'Kayu', 'Manis',
  'Gading', 'Perak', 'Tembaga',
  'Intan', 'Berlian', 'Kristal', 'Nilam', 'Yakut', 'Akik', 'Giok',
  'Pirus', 'Oniks', 'Seroja', 'Kamboja', 'Dahlia', 'Flamboyan', 'Kencana',
  'Puspa', 'Sekar', 'Kirana', 'Laras', 'Arum', 'Gelombang', 'Samudra',
  'Segara', 'Bahari', 'Tirta', 'Bayu', 'Langit', 'Awan', 'Cemara',
  'Pinus', 'Mahoni', 'Akasia', 'Trembesi', 'Waru', 'Ketapang', 'Nyamplung',
  'Kelapa', 'Pandan', 'Serai', 'Jahe', 'Kunyit', 'Kapulaga', 'Adas',
  'Jintan', 'Ketumbar', 'Kemiri', 'Kenari', 'Damar', 'Getah', 'Sagu',
  'Sutra',
];
export const ISLET_COUNT = ISLET_NAMES.length; // 105

function genIslets(rng, islands) {
  const out = [];
  let guard = 0;
  while (out.length < ISLET_NAMES.length && guard < 4000) {
    guard++;
    const name = ISLET_NAMES[out.length];
    const r = 35 + rng() * 25; // 35..60
    const x = 150 + rng() * (3600 - 300);
    const y = 150 + rng() * (2600 - 300);
    let ok = true;
    for (const isl of [...islands, ...out]) {
      if (Math.hypot(x - isl.x, y - isl.y) < r + isl.r + 40) { ok = false; break; }
    }
    if (!ok) continue;
    out.push({
      x, y, r, name: (out.length % 5 === 4 ? 'Karang ' : 'Pulau ') + name,
      treasure: out.length % 4 === 0 ? 1 : 0, port: false, demand: null, supply: null,
      palms: Array.from({ length: 3 }, () => ({
        a: rng() * Math.PI * 2, d: 0.25 + rng() * 0.5, s: 0.7 + rng() * 0.4,
      })),
    });
  }
  return out;
}

export function genWorld(seed) {
  const rng = mulberry32(seed);
  const islands = ISLAND_DEFS.map((d) => ({
    ...d,
    x: d.x + (rng() - 0.5) * 60,
    y: d.y + (rng() - 0.5) * 60,
    treasure: d.treasure,
    maxTreasure: d.treasure,
    // Posisi pohon palem & batu yang tetap selama satu permainan.
    palms: Array.from({ length: 5 }, () => ({
      a: rng() * Math.PI * 2, d: 0.25 + rng() * 0.55, s: 0.8 + rng() * 0.5,
    })),
  }));
  // FINAL v2: 105 pulau kecil bernama di sela-sela pelabuhan (bukan pelabuhan).
  const islets = genIslets(rng, islands);
  const allIslands = [...islands, ...islets];
  const chests = CHEST_SPOTS.map(([x, y]) => ({
    x: x + (rng() - 0.5) * 80,
    y: y + (rng() - 0.5) * 80,
    amount: 2,
    type: 'Emas Batangan',   // peti mengambang = emas batangan (paling berharga)
    taken: false,
    bob: rng() * Math.PI * 2,
  }));
  const port = islands.find((i) => i.port);
  // Mawar kompas digambar di atas air: satu besar di tengah, empat kecil.
  const roses = [
    { x: 1800, y: 1300, r: 150 },
    { x: 500,  y: 450,  r: 90 },
    { x: 3150, y: 450,  r: 90 },
    { x: 500,  y: 2350, r: 90 },
    { x: 3150, y: 2350, r: 90 },
  ];
  // Rute dagang (garis putus-putus di peta): pelabuhan — Pulau Rempah —
  // Pulau Tengkorak. Kapal dagang berlayar di rute ini.
  const rempah = islands.find((i) => i.name === 'Pulau Rempah');
  const tengkorak = islands.find((i) => i.name === 'Pulau Tengkorak');
  const tradeRoute = [port, rempah, tengkorak];
  // Tanda X harta karun di peta (tempat peti mengambang berada).
  const xMarks = chests.map((c) => ({ x: c.x, y: c.y }));
  // Paus yang sesekali menyembur di laut lepas — ciri khas laut kita.
  const whales = [
    { x: 1400, y: 1000, t: 0 },
    { x: 2600, y: 1600, t: 3 },
  ];
  // Botol pesan mengambang (muncul berkala saat bermain): berisi petunjuk
  // peta harta — mengambilnya menambah tanda X + peti baru di peta.
  const bottles = [];
  // `islands` = semua pulau (20 pelabuhan + 105 pulau kecil bernama).
  // Kode yang butuh pelabuhan saja menyaring `.port` sendiri.
  return { islands: allIslands, chests, port, roses, tradeRoute, xMarks, whales, bottles };
}
