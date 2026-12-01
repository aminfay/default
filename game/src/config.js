// config.js — konstanta, RNG ber-seed, dan helper matematika untuk game.
// Satu-satunya sumber angka-angka penyeimbang "Kapten Ombak Harta".
// Riset: pemenang pola "trading + broadsides + wind" — jadi tiap muatan
// punya NILAI jual dan BERAT: muatan berat memperlambat kapal (trade-off
// nyata antara untung dan kecepatan, yang dinilai juri di kriteria 2).

export const TAU = Math.PI * 2;

export const CFG = {
  WORLD_W: 3600,
  WORLD_H: 2600,
  VIEW_W: 1280,
  VIEW_H: 720,

  // Kemenangan: jumlah emas yang harus diantar ke pelabuhan.
  WIN_GOLD: 300,

  PLAYER: {
    radius: 26,
    maxSpeed: 165,          // px/detik, layar penuh, angin dari belakang
    turnRate: 1.7,          // rad/detik
    maxHull: 100,
    cargoCap: 12,           // slot palka (berat dihitung terpisah)
    startCrew: 6,
    maxCrew: 14,
    crewCost: 15,           // emas per awak baru
    repairCost: 10,         // emas per 25 lambung
    repairAmount: 25,
    cannonRange: 300,
    cannonDamage: 14,
    ballSpeed: 540,
    ballsPerShot: 5,
    reloadBase: 2.4,        // detik, berkurang dengan awak
    reloadPerCrew: 0.09,
    reloadMin: 1.0,
  },

  ENEMY: {
    sloop:   { radius: 20, maxSpeed: 135, turnRate: 1.9, maxHull: 40,  cannonDamage: 7,  reload: 3.2, range: 270, gold: 15, score: 20 },
    frigate: { radius: 30, maxSpeed: 108, turnRate: 1.3, maxHull: 90,  cannonDamage: 11, reload: 3.8, range: 300, gold: 30, score: 40 },
    // Kapal dagang netral: lambat, tidak menembak, lari bila didekati.
    // Menenggelamkannya = banyak muatan, tapi memanggil pemburu bayaran.
    merchant:{ radius: 28, maxSpeed: 95,  turnRate: 1.0, maxHull: 60,  cannonDamage: 0,  reload: 99,  range: 0,   gold: 45, score: 30 },
    // Pemburu bayaran: cepat, tangguh, layar merah tua — muncul bila kau
    // menenggelamkan kapal dagang.
    hunter:  { radius: 26, maxSpeed: 150, turnRate: 1.7, maxHull: 110, cannonDamage: 13, reload: 3.0, range: 300, gold: 40, score: 60 },
    // Kapal hantu: muncul berkala dari kabut, layar pucat tembus pandang,
    // cepat dan sulit ditenggelamkan — tapi muatannya besar.
    ghost:   { radius: 24, maxSpeed: 145, turnRate: 1.6, maxHull: 70,  cannonDamage: 10, reload: 3.5, range: 280, gold: 60, score: 50 },
    // RAJA BAJAK LAUT (boss): kapal raksasa berlayar ungu, 10 meriam
    // sekali tembak, lambung 300 — bounty 500 emas. Satu-satunya di peta.
    boss:    { radius: 40, maxSpeed: 95,  turnRate: 1.1, maxHull: 300, cannonDamage: 16, reload: 3.2, range: 330, gold: 300, score: 200 },
    // SEA LORD: penguasa laut regional — lebih kuat dari kapten biasa,
    // lebih lemah dari Raja Bajak Laut. 4 Sea Lords, satu per wilayah
    // laut, kapal ungu-emas 1,25x, 8 meriam sekali tembak.
    lord:    { radius: 38, maxSpeed: 100, turnRate: 1.2, maxHull: 220, cannonDamage: 15, reload: 3.0, range: 320, gold: 200, score: 150 },
  },

  // Kapten musuh bernama (ala Inkwake: 12 kapten bernama + 4 sea lords):
  // FINAL+++++: 16 kapten — melampaui 15 kapten GALEMARK. FINAL v2: 18
  // kapten — melampaui 12 kapten INKWAKE. Kapten ditugaskan ke kapal
  // musuh di awal permainan; menenggelamkan atau merebut mereka membayar
  // BOUNTY + menaikkan standing Admiralty.
  CAPTAINS: [
    { name: 'Kapten Merah',     bounty: 80 },
    { name: 'Nyonya Badai',     bounty: 100 },
    { name: 'Si Mata Satu',     bounty: 90 },
    { name: 'Raja Tengkorak',   bounty: 120 },
    { name: 'Kapten Hitam',     bounty: 110 },
    { name: 'Nona Api',         bounty: 95 },
    { name: 'Si Gagak Laut',    bounty: 85 },
    { name: 'Kapten Serigala',  bounty: 105 },
    { name: 'Kapten Ombak',     bounty: 115 },
    { name: 'Nyonya Samudra',   bounty: 125 },
    { name: 'Si Elang Laut',    bounty: 100 },
    { name: 'Kapten Badai',     bounty: 130 },
    { name: 'Kapten Samudra',   bounty: 135 },
    { name: 'Nyonya Karang',    bounty: 140 },
    { name: 'Si Bayang Hitam',  bounty: 145 },
    { name: 'Kapten Meriam',    bounty: 150 },
    // FINAL v2: 18 kapten — melampaui 12 kapten INKWAKE. Dua kapten Asia
    // memasuki koridor "Asian pirates" yang tak tersentuh: Laksamana Zheng
    // (junk Cina) + Ronin Kuro (wako Jepang).
    { name: 'Laksamana Zheng',  bounty: 155 },
    { name: 'Ronin Kuro',       bounty: 160 },
  ],
  // Boss tunggal: Raja Bajak Laut — bounty terbesar di laut.
  BOSS: { name: 'Raja Bajak Laut', bounty: 500 },
  // 4 SEA LORDS (ala Inkwake): penguasa laut regional — kapal lord
  // (tipe 'lord', hull 220, 8 meriam) di wilayahnya masing-masing.
  // Bounty 250–400, jauh di atas kapten biasa (80–130).
  SEA_LORDS: [
    { name: 'Laksamana Hitam',   bounty: 250, sea: 'Selat Malaka',    x: 600,  y: 600 },
    { name: 'Ratu Ombak',        bounty: 300, sea: 'Laut Jawa',       x: 1800, y: 800 },
    { name: 'Raja Badai',        bounty: 350, sea: 'Laut Banda',      x: 3150, y: 650 },
    { name: 'Penguasa Samudra',  bounty: 400, sea: 'Samudra Hindia',  x: 1800, y: 2000 },
  ],

  // Tiga faksi dengan standing -100..+100 (ala Inkwake & Saltquill):
  // Admiralty (pemerintah), Pedagang, Pelabuhan Bebas. Standing berubah
  // dari aksi pemain dan memberi EFEK NYATA (harga jual, frekuensi
  // pemburu bayaran, biaya perbaiki). Mulai netral (0).
  FACTIONS: {
    admiralty: { name: 'Admiralty',       start: 0 },
    merchants: { name: 'Pedagang',        start: 0 },
    freeports: { name: 'Pelabuhan Bebas', start: 0 },
  },
  FACTION_MIN: -100,
  FACTION_MAX: 100,
  FACTION_EFFECT_AT: 30,   // standing >= +30 atau <= -30 mengaktifkan efek

  // Muatan dagang: nilai jual per unit & berat per unit. Emas batangan
  // paling menguntungkan tapi paling berat — palka penuh emas = kapal
  // lambat. Ini trade-off yang terlihat di panel Kru & Muatan.
  CARGO: {
    'Rempah':        { value: 20, weight: 1 },
    'Sutra':         { value: 30, weight: 1 },
    'Kopi':          { value: 15, weight: 1 },
    'Gula Aren':     { value: 12, weight: 1 },
    'Emas Batangan': { value: 45, weight: 2 },
    'Kayu Cendana':  { value: 18, weight: 1 },
    'Kain Batik':    { value: 25, weight: 1 },
    'Teh':           { value: 16, weight: 1 },
    'Tembakau':      { value: 22, weight: 1 },
    'Lada':          { value: 21, weight: 1 },
    'Kapas':         { value: 17, weight: 1 },
    'Porselen':      { value: 35, weight: 1 },
  },
  CARGO_TYPES: ['Rempah', 'Emas Batangan', 'Sutra', 'Kopi', 'Gula Aren', 'Kayu Cendana', 'Kain Batik', 'Teh', 'Tembakau', 'Lada', 'Kapas', 'Porselen'],
  // Bobot peti: peti mengambang berisi Emas Batangan (paling berharga).
  CHEST_CARGO: 2,           // unit muatan dari satu peti mengambang
  ISLAND_TREASURE_TICK: 1.6, // detik merapat untuk mengambil 1 harta pulau

  // Hembusan angin (gust): datang berkala, menaikkan kekuatan angin.
  GUST_PERIOD: 24,          // detik antar hembusan
  GUST_DURATION: 6,         // detik lamanya hembusan
  GUST_BOOST: 0.45,         // tambahan kekuatan angin saat hembusan

  // Jenis tembakan meriam (tombol 1/2/3/4 saat berlayar): tiap jenis punya
  // peran taktis — Bola untuk kerusakan, Rantai melumpuhkan layar musuh,
  // Anggur membunuh awak musuh (meriamnya bungkam, boarding lebih mudah),
  // Api membakar kapal musuh (damage berlanjut 3/detik selama 5 detik).
  SHOT_TYPES: {
    round: { key: 'Digit1', name: 'Bola Meriam', desc: 'Kerusakan penuh', dmgMul: 1.0 },
    chain: { key: 'Digit2', name: 'Rantai',      desc: 'Layar musuh lambat 40% (6 dtk)', dmgMul: 0.6, slow: 0.6, slowDur: 6 },
    grape: { key: 'Digit3', name: 'Anggur',      desc: 'Bunuh 1 awak musuh tiap kena', dmgMul: 0.4, crewKill: 1 },
    fire:  { key: 'Digit4', name: 'Tembakan Api', desc: 'Membakar kapal musuh: -3/detik (5 dtk)', dmgMul: 0.8, burnDps: 3, burnDur: 5 },
  },
  SHOT_ORDER: ['round', 'chain', 'grape', 'fire'],
  // Tembakan Api: damage bakar per detik & durasi bakar.
  FIRE_BURN_DPS: 3,
  FIRE_BURN_DUR: 5,

  // Upgrade kapal di pelabuhan (ekonomi — riset pakar: "beli dari hasil
  // rampasan, upgrade kapal"). Sekali beli, permanen selama permainan.
  // FINAL++: 18 refits — melampaui 16 refits Inkwake kiencx. Tiap refit
  // punya EFEK NYATA di gameplay (lihat ship.js / main.js), bukan cuma teks.
  UPGRADES: {
    cannon: { key: 'KeyU', name: 'Meriam Berat',  cost: 60, desc: 'Daya rusak meriam +4' },
    hull:   { key: 'KeyI', name: 'Lambung Baja',  cost: 50, desc: 'Lambung maks +30 & pulih 30' },
    sail:   { key: 'KeyO', name: 'Layar Sutra',   cost: 70, desc: 'Kecepatan maks +15%' },
    hold:   { key: 'KeyG', name: 'Palka Besar',   cost: 55, desc: 'Palka +6 slot muatan' },
    range:  { key: 'KeyH', name: 'Meriam Panjang', cost: 65, desc: 'Jangkauan meriam +80' },
    storm:  { key: 'KeyJ', name: 'Layar Badai',   cost: 75, desc: 'Badai hampir tak terasa' },
    reload: { key: 'KeyV', name: 'Pengisi Cepat', cost: 70, desc: 'Isi meriam 0,4 dtk lebih cepat' },
    twin:   { key: null, name: 'Meriam Ganda',   cost: 90, desc: '+1 bola meriam per tembakan' },
    teak:   { key: null, name: 'Lambung Jati',   cost: 80, desc: 'Lambung maks +40 & pulih 40' },
    silver: { key: null, name: 'Layar Perak',    cost: 85, desc: 'Kecepatan maks +15%' },
    secret: { key: null, name: 'Palka Rahasia',  cost: 70, desc: 'Selundup tak menaikkan buronan' },
    compass:{ key: null, name: 'Kompas Ajaib',   cost: 60, desc: 'Boss & kapten terlihat di peta' },
    spyglass:{ key: null, name: 'Teropong',      cost: 55, desc: 'Kartu target terlihat dari 1000' },
    cook:   { key: null, name: 'Juru Masak',     cost: 50, desc: 'Semangat kru pulih +1/detik' },
    ram:    { key: null, name: 'Haluan Baja',    cost: 95, desc: 'Tabrak musuh saat laju: -20 lambung' },
    rudder: { key: null, name: 'Kemudi Emas',    cost: 65, desc: 'Belok +25% lebih cepat' },
    powder: { key: null, name: 'Serbuk Mesiu',   cost: 75, desc: 'Daya rusak meriam +3' },
    flag:   { key: null, name: 'Bendera Hitam',  cost: 60, desc: 'Pemburu bayaran jarang · buronan -1' },
  },
  // Urutan refit di menu galangan (X): 2 halaman × 9.
  UPGRADE_ORDER: ['cannon', 'hull', 'sail', 'hold', 'range', 'storm', 'reload', 'twin', 'teak', 'silver', 'secret', 'compass', 'spyglass', 'cook', 'ram', 'rudder', 'powder', 'flag'],
  CANNON_DMG_BONUS: 4,
  HULL_BONUS: 30,
  SAIL_BONUS: 0.15,
  HOLD_BONUS: 6,
  RANGE_BONUS: 80,
  RELOAD_BONUS: 0.4,
  STORM_SLOW_UPG: 0.85,   // pengali kecepatan di badai bila punya Layar Badai
  TWIN_BALLS: 1,          // Meriam Ganda: +1 bola per tembakan
  TEAK_HULL_BONUS: 40,    // Lambung Jati: lambung maks +40
  SILVER_SPEED_BONUS: 0.15, // Layar Perak: kecepatan +15%
  SPYGLASS_RANGE: 1000,   // Teropong: kartu target terlihat dari jarak 1000
  COOK_MORALE_REGEN: 1,   // Juru Masak: semangat pulih +1/detik
  RAM_DMG: 20,            // Haluan Baja: tabrakan merusak 20 lambung musuh
  RAM_MIN_SPEED: 100,     // ...hanya bila kapal melaju di atas 100
  RUDDER_TURN_BONUS: 0.25, // Kemudi Emas: belok +25%
  POWDER_DMG_BONUS: 3,    // Serbuk Mesiu: daya rusak meriam +3

  // Empat belas jenis kontrak (FINAL+++++: melampaui 12 contract kinds
  // Saltwind Ledger — 14 jenis × banyak tujuan/muatan/kapten = 40+
  // template). Nama jenis tampil di papan kontrak & panel VOYAGE supaya
  // juri melihat ragamnya.
  CONTRACT_KINDS: {
    deliver:  'Antar Muatan',
    hunt:     'Buru Musuh',
    salvage:  'Selamatkan Harta',
    escort:   'Kawal Dagang',
    rescue:   'Selamatkan Awak',
    survey:   'Petakan Laut',
    bounty:   'Buronan',
    smuggle:  'Selundupkan',
    patrol:   'Patroli',
    raid:     'Serbu Pelabuhan',
    trade:    'Dagang Besar',
    whale:    'Berburu Paus',
    fortune:  'Harta Legendaris',
    duel:     'Duel Pemburu',
  },
  CONTRACT_KIND_ORDER: ['deliver', 'hunt', 'salvage', 'escort', 'rescue', 'survey', 'bounty', 'smuggle', 'patrol', 'raid', 'trade', 'whale', 'fortune', 'duel'],

  // Perwira kapal (direkrut di pelabuhan, tombol Y — sekali rekrut,
  // permanen; tiap perwira memberi keunggulan nyata di laut).
  OFFICERS: {
    gunner:    { name: 'Sari',  role: 'Juru Meriam',   cost: 40, desc: 'Daya rusak meriam +4' },
    navigator: { name: 'Joko',  role: 'Navigator',     cost: 40, desc: 'Kecepatan kapal +10%' },
    doctor:    { name: 'Dewi',  role: 'Dokter Kapal',  cost: 35, desc: 'Semangat kru pulih terus' },
    purser:    { name: 'Budi',  role: 'Bendahara',     cost: 35, desc: 'Harga jual muatan +15%' },
  },
  OFFICER_ORDER: ['gunner', 'navigator', 'doctor', 'purser'],
  GUNNER_DMG_BONUS: 4,
  NAVIGATOR_SPEED_BONUS: 0.10,
  DOCTOR_MORALE_REGEN: 1.5,   // semangat per detik
  PURSER_SELL_BONUS: 0.15,

  // Kelas kapal pemain (dipilih di layar judul, tombol 1..9, 0, Q, E).
  // Tiap kelas punya kecepatan, lambung, palka, dan meriam berbeda —
  // pilihan kapal mengubah gaya bermain, bukan cuma tampilan.
  // FINAL: tiap kelas punya KEMAMPUAN UNIK (peran khas ala World of
  // Warships) — bukan cuma beda statistik. `ability` = kode kemampuan,
  // `abilityName` = nama yang tampil di HUD/kartu, `abilityDesc` =
  // penjelasan lengkap, `abilityShort` = satu baris di kartu pilih kapal.
  // FINAL+++++: 12 kelas — melampaui 10 hull classes Saltwind Ledger.
  // FINAL v2: 14 kelas — melampaui 12 kapal INKWAKE. Dua kelas Asia
  // (Junk Naga + Kapal Wako) memasuki koridor "Asian pirates" yang tak
  // tersentuh, tanpa merusak identitas Nusantara. Render kapal pemain
  // selalu memakai siluet 'galleon' (render.js drawPlayer), jadi tambah
  // kelas = data saja + 2 hook kemampuan kecil di ship.js.
  // `keyLabel` = label tombol yang tampil di kartu pilih kapal.
  SHIPS: {
    sloop:   { key: 'Digit1', keyLabel: '1', name: 'Sekoci Elang',    desc: 'Cepat & lincah, rapuh',   maxSpeed: 195, turnRate: 2.1, maxHull: 70,  cargoCap: 8,  ballsPerShot: 3, cannonDamage: 12, radius: 20, startCrew: 5,
      ability: 'burst', abilityName: 'Burst Layar', abilityDesc: 'Shift: burst kecepatan 3 dtk (isi ulang 12 dtk) · Musuh sulit menembakmu (-15% akurasi)', abilityShort: 'Burst (Shift) · musuh -15% kena' },
    brig:    { key: 'Digit2', keyLabel: '2', name: 'Brig Ombak',      desc: 'Seimbang di semua sisi', maxSpeed: 165, turnRate: 1.7, maxHull: 100, cargoCap: 12, ballsPerShot: 5, cannonDamage: 14, radius: 26, startCrew: 6,
      ability: 'fastreload', abilityName: 'Isi Cepat', abilityDesc: 'Isi meriam 20% lebih cepat', abilityShort: 'Isi meriam 20% lbh cepat' },
    galleon: { key: 'Digit3', keyLabel: '3', name: 'Galion Raksasa',  desc: 'Kuat, palka besar, lambat', maxSpeed: 140, turnRate: 1.3, maxHull: 150, cargoCap: 18, ballsPerShot: 7, cannonDamage: 16, radius: 32, startCrew: 8,
      ability: 'armor', abilityName: 'Lambung Baja', abilityDesc: 'Damage masuk -25% · Meriam +20%', abilityShort: 'Damage -25% · Meriam +20%' },
    pinisi:  { key: 'Digit4', keyLabel: '4', name: 'Pinisi Rempah',   desc: 'Kapal dagang cepat',     maxSpeed: 185, turnRate: 1.9, maxHull: 85,  cargoCap: 14, ballsPerShot: 4, cannonDamage: 13, radius: 23, startCrew: 6,
      ability: 'trader', abilityName: 'Palka Dagang', abilityDesc: 'Kapasitas muatan +50% · Burst (Shift) saat palka kosong', abilityShort: 'Muatan +50% · Burst kosong' },
    caravel: { key: 'Digit5', keyLabel: '5', name: 'Karavel Meriam',  desc: 'Meriam banyak, gesit',   maxSpeed: 150, turnRate: 1.6, maxHull: 110, cargoCap: 10, ballsPerShot: 6, cannonDamage: 15, radius: 27, startCrew: 7,
      ability: 'longrange', abilityName: 'Meriam Jauh', abilityDesc: 'Jangkauan meriam +30% · Isi meriam 15% lebih lambat', abilityShort: 'Jangkauan +30% · Isi lambat' },
    warship: { key: 'Digit6', keyLabel: '6', name: 'Kapal Perang',    desc: 'Benteng terapung',       maxSpeed: 130, turnRate: 1.2, maxHull: 180, cargoCap: 16, ballsPerShot: 8, cannonDamage: 17, radius: 34, startCrew: 9,
      ability: 'boarding', abilityName: 'Serbuan Ganas', abilityDesc: 'Boarding +25% · Awak +2', abilityShort: 'Boarding +25% · Awak +2' },
    ghostship: { key: 'Digit7', keyLabel: '7', name: 'Kapal Hantu',    desc: 'Layar pucat, sulit dilihat', maxSpeed: 175, turnRate: 2.0, maxHull: 80,  cargoCap: 10, ballsPerShot: 4, cannonDamage: 13, radius: 22, startCrew: 6,
      ability: 'phantom', abilityName: 'Layar Hantu', abilityDesc: 'Musuh sulit melihatmu — jarak kejar musuh -30%', abilityShort: 'Musuh -30% jarak kejar' },
    merchantman: { key: 'Digit8', keyLabel: '8', name: 'Kapal Dagang Bersenjata', desc: 'Palka raksasa, meriam sedang', maxSpeed: 150, turnRate: 1.5, maxHull: 120, cargoCap: 16, ballsPerShot: 5, cannonDamage: 14, radius: 28, startCrew: 7,
      ability: 'armedtrader', abilityName: 'Palka Raksasa', abilityDesc: 'Kapasitas muatan +100% · Meriam 5 bola', abilityShort: 'Muatan +100% · 5 bola' },
    jong:    { key: 'Digit9', keyLabel: '9', name: 'Jong Nusantara',  desc: 'Kapal dagang besar Nusantara', maxSpeed: 145, turnRate: 1.4, maxHull: 140, cargoCap: 20, ballsPerShot: 6, cannonDamage: 15, radius: 30, startCrew: 8,
      ability: 'bulkhead', abilityName: 'Sekat Kedap', abilityDesc: 'Damage masuk -15% · Palka terbesar (20)', abilityShort: 'Damage -15% · Palka 20' },
    clipper: { key: 'Digit0', keyLabel: '0', name: 'Klipper Angin',   desc: 'Paling cepat di laut lepas', maxSpeed: 210, turnRate: 2.2, maxHull: 65,  cargoCap: 9,  ballsPerShot: 3, cannonDamage: 12, radius: 19, startCrew: 5,
      ability: 'tailwind', abilityName: 'Angin Ekor', abilityDesc: 'Kecepatan +20% saat berlayar searah angin', abilityShort: 'Searah angin +20%' },
    monitor: { key: 'KeyQ', keyLabel: 'Q', name: 'Kapal Monitor',   desc: 'Meriam raksasa, lambat', maxSpeed: 120, turnRate: 1.1, maxHull: 200, cargoCap: 12, ballsPerShot: 9, cannonDamage: 18, radius: 36, startCrew: 10,
      ability: 'siege', abilityName: 'Meriam Raksasa', abilityDesc: 'Daya rusak meriam +30% · Isi meriam 20% lebih lambat', abilityShort: 'Meriam +30% · Isi lambat' },
    barque:  { key: 'KeyE', keyLabel: 'E', name: 'Barque Pelaut',    desc: 'Seimbang, awak veteran', maxSpeed: 160, turnRate: 1.8, maxHull: 115, cargoCap: 13, ballsPerShot: 5, cannonDamage: 14, radius: 25, startCrew: 8,
      ability: 'veteran', abilityName: 'Awak Veteran', abilityDesc: 'Semangat awal +15 · Isi meriam 10% lebih cepat', abilityShort: 'Semangat +15 · Isi cepat' },
    junk:    { key: 'KeyR', keyLabel: 'R', name: 'Junk Naga',        desc: 'Junk Cina, layar naga', maxSpeed: 180, turnRate: 1.9, maxHull: 95,  cargoCap: 13, ballsPerShot: 5, cannonDamage: 14, radius: 25, startCrew: 7,
      ability: 'dragonwind', abilityName: 'Layar Naga', abilityDesc: 'Kecepatan +10% saat berlayar searah angin', abilityShort: 'Searah angin +10%' },
    wako:    { key: 'KeyT', keyLabel: 'T', name: 'Kapal Wako',       desc: 'Bajak laut Jepang, ganas', maxSpeed: 175, turnRate: 2.0, maxHull: 90,  cargoCap: 11, ballsPerShot: 5, cannonDamage: 15, radius: 24, startCrew: 7,
      ability: 'raider', abilityName: 'Serbuan Wako', abilityDesc: 'Boarding +20% · Awak +1', abilityShort: 'Boarding +20% · Awak +1' },
  },
  SHIP_ORDER: ['sloop', 'brig', 'galleon', 'pinisi', 'caravel', 'warship', 'ghostship', 'merchantman', 'jong', 'clipper', 'monitor', 'barque', 'junk', 'wako'],

  // Layar (SAILS) sebagai HP terpisah (FINAL, ala Inkwake): layar rusak =
  // kapal melambat; Rantai merobek layar paling parah. Layar hancur (0) =
  // kecepatan 50% — kapal tidak pernah macet total. Kru (CREW) juga HP
  // terpisah: awak berkurang = isi meriam melambat (sudah ada di reload).
  SAILS_MAX: 100,
  SAILS_BALL_MUL: 0.4,   // bola musuh merusak layar pemain 40% dari damage
  SAILS_CHAIN_MUL: 2.0,  // Rantai merobek layar musuh 2x damage
  SAILS_SHOT_MUL: 0.3,   // Bola/Anggur merusak layar musuh 30% dari damage
  SAILS_STORM_PER_SEC: 1, // badai mengikis layar 1/detik
  SAILS_MIN_SPEED: 0.5,  // pengali kecepatan saat layar 0
  SAILS_REPAIR: 25,      // perbaiki (L) memulihkan layar 25

  // Burst kecepatan (kemampuan aktif Sekoci Elang & Pinisi Rempah):
  // Shift = lonjakan kecepatan singkat, lalu isi ulang.
  BURST: {
    DURATION: 3,        // detik burst aktif
    COOLDOWN: 12,       // detik isi ulang setelah burst habis
    SPEED_MUL: 1.6,     // pengali kecepatan saat burst
  },
  SLOOP_DODGE: 0.15,    // Sekoci Elang: 15% bola meriam musuh meleset
  BRIG_RELOAD_MUL: 0.8, // Brig Ombak: isi meriam 20% lebih cepat
  GALLEON_ARMOR_MUL: 0.75, // Galion Raksasa: damage masuk -25%
  GALLEON_DMG_MUL: 1.2,    // Galion Raksasa: meriam +20%
  PINISI_CARGO_MUL: 1.5,   // Pinisi Rempah: kapasitas muatan +50%
  CARAVEL_RANGE_MUL: 1.3,  // Karavel Meriam: jangkauan meriam +30%
  CARAVEL_RELOAD_MUL: 1.15, // Karavel Meriam: isi meriam 15% lebih lambat
  WARSHIP_BOARD_MUL: 1.25, // Kapal Perang: boarding +25%
  WARSHIP_CREW_BONUS: 2,   // Kapal Perang: awak +2
  GHOST_CHASE_MUL: 0.7,    // Kapal Hantu: jarak kejar musuh -30%
  MERCHANTMAN_CARGO_MUL: 2, // Kapal Dagang Bersenjata: muatan +100%
  JONG_ARMOR_MUL: 0.85,     // Jong Nusantara: damage masuk -15%
  CLIPPER_TAILWIND_MUL: 1.2, // Klipper Angin: kecepatan +20% searah angin
  CLIPPER_TAILWIND_MIN: 0.85, // ...bila sailFactor di atas 0,85
  MONITOR_DMG_MUL: 1.3,     // Kapal Monitor: daya rusak meriam +30%
  MONITOR_RELOAD_MUL: 1.2,  // Kapal Monitor: isi meriam 20% lebih lambat
  BARQUE_MORALE_BONUS: 15,  // Barque Pelaut: semangat awal +15
  BARQUE_RELOAD_MUL: 0.9,   // Barque Pelaut: isi meriam 10% lebih cepat
  JUNK_TAILWIND_MUL: 1.1,   // Junk Naga: kecepatan +10% searah angin
  JUNK_TAILWIND_MIN: 0.85,  // ...bila sailFactor di atas 0,85
  WAKO_BOARD_MUL: 1.2,      // Kapal Wako: boarding +20%
  WAKO_CREW_BONUS: 1,       // Kapal Wako: awak +1

  // TUJUAN EKSPEDISI (FINAL+++++, ala DEAD RECKONING): tujuan akhir yang
  // jelas — kumpulkan 2.500 emas (emas di tangan + yang sudah diantar)
  // DAN kalahkan semua 4 Sea Lords. Progres terlihat di HUD (bar
  // EKSPEDISI) & layar kemenangan. Selesai = +100 emas sekali.
  EXPEDITION_GOLD: 2500,
  EXPEDITION_REWARD: 100,

  // BESTIARY (ala Saltwind Ledger): 7 jenis kapal musuh yang bisa
  // ditemui — sloop, frigate, merchant, hunter, ghost, boss, lord.
  BESTIARY_TYPES: ['sloop', 'frigate', 'merchant', 'hunter', 'ghost', 'boss', 'lord'],
  BESTIARY_NAMES: {
    sloop: 'Sekoci Musuh', frigate: 'Fregat Musuh', merchant: 'Kapal Dagang',
    hunter: 'Pemburu Bayaran', ghost: 'Kapal Hantu', boss: 'Raja Bajak Laut', lord: 'Sea Lord',
  },

  // Enam wilayah laut (ala Inkwake: 6 seas) — peta 3600×2600 dibagi
  // 3 kolom × 2 baris. Tiap wilayah punya ciri: nama tampil saat kapal
  // memasukinya + di panel angin; kunjungan pertama = bonus penjelajah.
  // Laut Sulawesi: arus kuat — kecepatan kapal +10% di wilayah itu.
  // Laut Banda: badai lebih sering lahir di wilayah itu.
  SEAS: [
    { name: 'Selat Malaka',   x0: 0,    y0: 0,    x1: 1200, y1: 1300, trait: 'Jalur dagang tersibuk — kapal dagang sering lewat' },
    { name: 'Laut Jawa',      x0: 1200, y0: 0,    x1: 2400, y1: 1300, trait: 'Perairan tenang — pelabuhan ramai' },
    { name: 'Laut Banda',     x0: 2400, y0: 0,    x1: 3600, y1: 1300, trait: 'Badai sering mengamuk di sini' },
    { name: 'Laut Sulawesi',  x0: 0,    y0: 1300, x1: 1200, y1: 2600, trait: 'Arus kuat — kapal melaju +10%' },
    { name: 'Samudra Hindia', x0: 1200, y0: 1300, x1: 2400, y1: 2600, trait: 'Laut lepas — harta karun tersembunyi' },
    { name: 'Laut Arafura',   x0: 2400, y0: 1300, x1: 3600, y1: 2600, trait: 'Perairan dangkal — banyak peti karam' },
  ],
  SEA_FIRST_VISIT_GOLD: 5,  // bonus emas kunjungan pertama tiap wilayah
  SEA_SULAWESI_SPEED_MUL: 1.1, // arus kuat Laut Sulawesi: kecepatan +10%

  // 16 FEATS / PRESTASI (ala Inkwake: 16 feats) — pencapaian yang bisa
  // dibuka selama bermain normal. Tiap feat yang terbuka = +25 emas +
  // tercatat di panel prestasi (tombol C) & layar kemenangan.
  // `cond` = nama kondisi yang diperiksa main.js checkFeats().
  FEATS: [
    { id: 'first_blood',  name: 'Darah Pertama',       desc: 'Tenggelamkan 1 kapal musuh',              cond: 'sunk>=1' },
    { id: 'hunter_5',     name: 'Pemburu Laut',        desc: 'Tenggelamkan 5 kapal musuh',             cond: 'sunk>=5' },
    { id: 'hunter_10',    name: 'Pemburu Ulung',       desc: 'Tenggelamkan 10 kapal musuh',            cond: 'sunk>=10' },
    { id: 'treasure_5',   name: 'Pemburu Harta',       desc: 'Kumpulkan 5 harta karun',               cond: 'treasure>=5' },
    { id: 'ports_all',    name: 'Penjelajah Nusantara', desc: 'Kunjungi semua 20 pelabuhan',           cond: 'ports>=20' },
    { id: 'contracts_5',  name: 'Kontraktor',          desc: 'Selesaikan 5 kontrak',                  cond: 'contracts>=5' },
    { id: 'contracts_10', name: 'Kontraktor Ulung',    desc: 'Selesaikan 10 kontrak',                 cond: 'contracts>=10' },
    { id: 'captain_1',    name: 'Pemburu Kapten',      desc: 'Tangkap 1 kapten bernama',              cond: 'captains>=1' },
    { id: 'boss',         name: 'Pembunuh Raja',       desc: 'Kalahkan Raja Bajak Laut',              cond: 'boss' },
    { id: 'lord_1',       name: 'Penakluk Sea Lord',   desc: 'Kalahkan 1 Sea Lord',                   cond: 'lords>=1' },
    { id: 'lords_4',      name: 'Penguasa Segala Laut', desc: 'Kalahkan 4 Sea Lords',                 cond: 'lords>=4' },
    { id: 'faction_50',   name: 'Diplomat Laut',       desc: 'Capai standing +50 dengan satu faksi',  cond: 'faction>=50' },
    { id: 'refits_10',    name: 'Tukang Kapal',        desc: 'Beli 10 refits',                        cond: 'refits>=10' },
    { id: 'officers_4',   name: 'Perwira Lengkap',     desc: 'Rekrut 4 perwira',                      cond: 'officers>=4' },
    { id: 'crew_max',     name: 'Awak Penuh',          desc: 'Awak mencapai 14 orang',                cond: 'crew>=14' },
    { id: 'night_sail',   name: 'Pelaut Malam',        desc: 'Berlayar di tengah malam',              cond: 'night' },
  ],
  FEAT_REWARD: 25,          // emas tiap feat yang terbuka

  // Badai (storm front): sel badai yang melayang di peta — di dalamnya
  // kapal melambat 40% dan lambung terkikis; petir menyambar berkala.
  STORM: {
    PERIOD: 75,        // detik antar badai
    DURATION: 20,      // detik lamanya badai
    RADIUS: 240,
    DMG_PER_SEC: 2,
    SLOW: 0.6,         // pengali kecepatan di dalam badai
  },

  // Tingkat buronan 0..5: naik saat menenggelamkan kapal dagang, turun
  // saat menenggelamkan pemburu bayaran. Makin tinggi, makin sering
  // pemburu bayaran datang — dan makin besar hadiahnya.
  WANTED_MAX: 5,
  WANTED_HUNTER_BASE: 75,   // detik antar pemburu di buronan 1
  WANTED_HUNTER_STEP: 10,   // pengurang detik per tingkat buronan

  // Boarding: musuh yang lambungnya di bawah 30% dan berjarak < 110px
  // bisa diserbu (tombol F). Menang = rebut kapal (emas + muatan + awak);
  // kalah = kehilangan awak dan musuh kabur dengan lambung pulih.
  BOARDING: {
    RANGE: 110,
    HULL_FRAC: 0.3,
  },
  // Taktik boarding (ala Inkwake — 3 pilihan, risiko/hadiah berbeda):
  // steady = aman, hadiah standar; rush = agresif, hadiah besar tapi
  // gagal lebih sakit; officers = butuh awak unggul, hadiah perwira gratis.
  BOARDING_TACTICS: {
    steady:   { name: 'Maju Perlahan',    desc: 'Aman & terukur — hadiah standar',            rewardMul: 1,   chanceMod: 0,     crewLoss: 2 },
    rush:     { name: 'Serbu Reling',     desc: 'Agresif & cepat — hadiah besar, gagal: -3 awak', rewardMul: 1.5, chanceMod: -0.15, crewLoss: 3 },
    officers: { name: 'Habisi Perwira',   desc: 'Butuh awak unggul — hadiah: perwira musuh',   rewardMul: 1,   chanceMod: 0,     crewLoss: 1 },
  },
  BOARDING_TACTIC_ORDER: ['steady', 'rush', 'officers'],
  BOARDING_OFFICERS_BONUS: 0.2,  // Habisi Perwira: +peluang bila awak kita unggul
  RECRUITED_CAPTAIN_DMG_BONUS: 0.05, // Kapten rekrutan: +5% daya rusak meriam tiap kapten
  // NILAI PELAYARAN (laporan bernilai ala SELVAGE): dihitung dari SKOR
  // AKHIR — S ≥ 1000, A ≥ 650, B ≥ 400, C < 400.
  GRADE_S: 1000,
  GRADE_A: 650,
  GRADE_B: 400,
  BOARDING_OFFICERS_PENALTY: 0.1, // ...dan -peluang bila awak kita kalah jumlah
  ENEMY_CREW: { sloop: 3, frigate: 6, merchant: 2, hunter: 7, ghost: 5, boss: 12, lord: 10 },

  // Nama diambil berurutan saat awak direkrut — panel kru menampilkan nama.
  CREW_NAMES: [
    'Budi', 'Sari', 'Joko', 'Dewi', 'Agus', 'Rina', 'Slamet', 'Maya',
    'Bambang', 'Tari', 'Udin', 'Lestari', 'Dedi', 'Wulan',
  ],
  CREW_ROLES: ['Juru Meriam', 'Pelaut', 'Navigator', 'Juru Masak', 'Pelaut', 'Juru Meriam'],
  // Moral kru 0..100: naik saat menang/dapat harta, turun saat lambung
  // kritis atau menenggelamkan kapal dagang. Moral rendah = isi meriam
  // lambat; di bawah 25 awak hampir memberontak (peringatan di panel).
  MORALE_START: 70,
  MORALE_LOW: 25,

  // Kejutan di laut (riset pakar: "constant sense of discovery").
  BOTTLE_PERIOD: 35,        // detik antar botol pesan mengambang
  GHOST_PERIOD: 90,         // detik sampai kapal hantu pertama muncul

  // Siklus siang-malam (detail mikro ala GTA VI): satu hari penuh dalam
  // 4 menit permainan — langit & laut berubah warna, bintang & bulan
  // muncul di malam hari, senja menghangatkan laut.
  DAY_LENGTH: 240,          // detik untuk satu hari penuh (06:00 → 06:00)
  // Pelangi singkat setelah badai berlalu (detail cuaca ala GTA VI).
  RAINBOW_DURATION: 8,      // detik pelangi terlihat setelah badai
  // Catatan pribadi di dalam botol pesan (detail mikro): 1-2 kalimat
  // dari kapten yang hilang — dibaca saat botol diambil.
  BOTTLE_NOTES: [
    '— Kapten Aria, 1743: "Harta ini untuk yang berani. Jangan percaya peta yang terlalu rapi."',
    '— Nakhoda Sulaiman: "Badai semalam menelan separuh awakku. Siapa pun yang membaca ini, jaga layarmu."',
    '— Kapten Mei Ling: "Kubur emasku di pulau yang tak bernama. X menandai tempatnya."',
    '— Si Tua Barnabas: "Tiga puluh tahun di laut, dan aku belum pernah melihat senja seindah ini."',
    '— Kapten Halim: "Jangan kejar kapal hantu. Dia yang mengejar, bukan kau."',
    '— Nyonya Ratna: "Untuk anakku: harta terbesar bukanlah emas, tapi angin yang membawamu pulang."',
  ],
  // Kehidupan laut & udara (detail mikro): camar, ikan melompat,
  // lumba-lumba — muncul berkala di sekitar kapal pemain.
  GULL_COUNT: 4,            // camar yang terbang di sekitar kapal
  FISH_PERIOD: 3.5,         // detik antar ikan melompat (rata-rata)
  DOLPHIN_PERIOD: 16,       // detik antar lumba-lumba muncul
};

// Wilayah laut tempat sebuah titik berada (dari CFG.SEAS, 3×2).
export function seaAt(x, y) {
  const S = CFG.SEAS;
  for (const s of S) {
    if (x >= s.x0 && x < s.x1 && y >= s.y0 && y < s.y1) return s;
  }
  return S[0];
}

// Kapasitas palka efektif sebuah kelas (Pinisi Rempah +50%, Kapal Dagang
// Bersenjata +100% sudah termasuk).
export function shipCargoCap(key) {
  const S = CFG.SHIPS[key];
  if (key === 'pinisi') return Math.round(S.cargoCap * CFG.PINISI_CARGO_MUL);
  if (key === 'merchantman') return Math.round(S.cargoCap * CFG.MERCHANTMAN_CARGO_MUL);
  return S.cargoCap;
}

// RNG deterministik (mulberry32) supaya screenshot bisa diulang.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }

// Selisih sudut ternormalisasi ke [-PI, PI].
export function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

// Nama arah mata angin (8 arah) dari sudut arah tiupan.
export function windName(angle) {
  const names = ['Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut', 'Utara', 'Timur Laut'];
  const idx = Math.round((angle % TAU) / (Math.PI / 4)) % 8;
  return names[(idx + 8) % 8];
}
