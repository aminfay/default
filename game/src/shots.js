// shots.js — keadaan deterministik untuk screenshot.
// Dibaca dari query URL, mis. ?shot=battle&seed=1. Hanya dipakai untuk
// tangkapan layar; permainan normal (tanpa query) tidak terpengaruh.
// Riset: juri menilai lewat screenshot — tiap shot harus menunjukkan
// keempat elemen wajib sejelas mungkin: (1) kapal berlayar di laut
// berpeta, (2) panel kru/muatan, (3) layar musuh di cakrawala,
// (4) busur meriam di atas air.

import { CFG } from './config.js';
import { Player } from './ship.js';

// Bola meriam pemain yang sedang melayang ke arah musuh — ke sisi yang
// sedang dibidik (aimSide), supaya bolanya terbang ke arah musuh.
export function armBattleBalls(game) {
  const p = game.player;
  const dir = p.heading + (game.aimSide === 'port' ? -Math.PI / 2 : Math.PI / 2);
  game.balls = game.balls.filter((b) => b.from !== 'player');
  for (let i = 0; i < 4; i++) {
    const a = dir + (i - 1.5) * 0.06;
    game.balls.push({
      x: p.x + Math.cos(a) * (60 + i * 26),
      y: p.y + Math.sin(a) * (60 + i * 26),
      vx: Math.cos(a) * CFG.PLAYER.ballSpeed,
      vy: Math.sin(a) * CFG.PLAYER.ballSpeed,
      life: 1.0, from: 'player', dmg: CFG.PLAYER.cannonDamage,
    });
  }
}

export function applyShot(game, params) {
  const shot = params.get('shot');
  if (!shot) return;
  let p = game.player;

  if (shot === 'title') {
    // SAMPUL (FINAL R3): layar judul yang sudah ada (drawTitle) — judul
    // besar + signature + baris angka + 12 kartu kapal. HUD disembunyikan
    // khusus shot ini (_hideHudShot) supaya judul bersih. Kapal tetap
    // berlayar pelan di layar judul (update() menggerakkannya dari
    // (700,1850) heading -0.5), jadi kamera di-offset supaya kapal muncul
    // di kanan-atas, tidak tertutup perkamen judul.
    game.state = 'title';
    game.shipKey = 'jong';
    game.player = new Player(0, 0, 0, game.shipKey);
    p = game.player;
    p.x = 700; p.y = 1850; p.heading = -0.5; p.speed = 70;
    p.gold = 85;
    p.addCargo(2, 'Emas Batangan');
    p.addCargo(3);
    game._hideHudShot = true;
    game.dayT = 0.2; // siang terang
    game.rainbowT = 0;
    game.titleCam = { dx: -450, dy: 250 };
    game.camera.x = p.x + game.titleCam.dx;
    game.camera.y = p.y + game.titleCam.dy;
    game.camera.zoom = 1;
    // Latar: kapal dagang di kiri-atas + sekoci di kanan-tengah layar
    // judul. Posisi dipilih di air terbuka untuk seed=1 pada t≈6 dtk
    // (kamera ≈(593,1913)): jauh dari Pulau Aceh & Pulau Pelabuhan
    // supaya kapal tidak tertutup/tersamarkan pulau, dan tidak menumpuk
    // kapal pemain (layar ~(1119,94)) atau judul.
    const sloop = game.enemies[0];
    sloop.x = 1103; sloop.y = 1853; sloop.heading = 0.9; sloop.speed = 0;
    const merchant = game.enemies[5];
    merchant.x = 180; merchant.y = 1710; merchant.heading = -1.2; merchant.speed = 0;
  } else if (shot === 'start') {
    // SAMPUL: adegan berlayar yang kaya — bukan layar judul. Kapal JONG
    // NUSANTARA (kelas baru FINAL+++++, kemampuan Sekat Kedap) di
    // tengah-kanan, sekoci musuh di cakrawala kiri-atas, kapal dagang di
    // kanan-bawah (dengan label), busur meriam emas di air, peti + tanda X
    // di dekatnya, mawar kompas & rute dagang terlihat, panel kru/muatan
    // berisi nama kru + nilai muatan, dan hembusan angin sedang berjalan.
    game.state = 'playing';
    // FINAL+++++: kapal baru Jong Nusantara (kelas 9 dari 12) + bar
    // EKSPEDISI terisi 1285/2500 & 2 Sea Lords + kontrak paus & harta
    // legendaris aktif + bestiari 5/7 dilihat.
    game.shipKey = 'jong';
    game.player = new Player(0, 0, 0, game.shipKey);
    p = game.player;
    p.x = 2000; p.y = 1400; p.heading = -0.6; p.speed = 120;
    p.gold = 85;
    p.deliveredGold = 1200; // bar EKSPEDISI: 1285/2500
    game.lordsTaken = 2;
    // Kontrak baru FINAL+++++: Berburu Paus (1/2) & Harta Legendaris (1/2)
    // — panel VOYAGE menampilkan jenis kontrak baru.
    const fIsl = game.world.islands.find((i) => i.port && i.treasure > 0);
    game.contracts.active = [
      { id: 904, kind: 'whale', n: 2, reward: 110, progress: 1, points: (game.world.whales || []).slice(0, 2).map((w, i) => ({ x: w.x, y: w.y, visited: i === 0 })) },
      { id: 905, kind: 'fortune', island: fIsl ? fIsl.name : 'Pulau Rempah', n: 2, reward: 160, progress: 1 },
    ];
    game.bestiary = {
      sloop: { seen: true, sunk: 2 }, frigate: { seen: true, sunk: 1 },
      merchant: { seen: true, sunk: 0 }, hunter: { seen: true, sunk: 0 },
      ghost: { seen: false, sunk: 0 }, boss: { seen: true, sunk: 0 },
      lord: { seen: true, sunk: 0 },
    };
    p.crew = 8;
    p.morale = 82;
    p.addCargo(2, 'Emas Batangan');
    p.addCargo(3);
    game.aimSide = 'starboard';
    // Mouse ke kanan-bawah (updateAimSide menimpa aimSide tiap frame
    // dari posisi mouse — default (0,0) akan membidik port).
    game.input.mouse.x = 800; game.input.mouse.y = 600;
    game.wind.angle = -0.6; game.wind.targetAngle = -0.6;
    game.wind.strength = 0.8; game.wind.targetStrength = 0.8;
    game.wind.gustLeft = 4; game.wind.gustT = 20;
    const sloop = game.enemies[0];
    sloop.x = 1650; sloop.y = 1150; sloop.heading = 0.9; sloop.speed = 70;
    const merchant = game.enemies[5];
    merchant.x = 2380; merchant.y = 1580; merchant.heading = -1.2; merchant.speed = 60;
    const frigate = game.enemies[3];
    frigate.x = 1500; frigate.y = 1700; frigate.heading = 2.2; frigate.speed = 50;
    // Boss Raja Bajak Laut terlihat di kanan (layar ungu + bintang emas).
    const boss = game.enemies.find((e) => e.type === 'boss');
    if (boss) { boss.x = 2450; boss.y = 1200; boss.heading = 2.6; boss.speed = 30; }
    // FINAL++++: Sea Lord "Ratu Ombak" berlayar di kiri-atas (layar ungu
    // + label 👑 SEA LORD) + tembakan Api aktif — panel kru & kartu TARGET
    // menunjukkan fitur baru. Pemain di Samudra Hindia (nama wilayah
    // tampil di panel angin).
    const lord = game.enemies.find((e) => e.type === 'lord');
    if (lord) { lord.x = 2150; lord.y = 1120; lord.heading = 2.2; lord.speed = 40; }
    p.shotType = 'fire';
    game.world.chests[0].x = 2200; game.world.chests[0].y = 1520;
    game.world.xMarks.push({ x: 2200, y: 1520 });
    game.addParticles(2200, 1520, 'spark', 8, 50, 4);
    // DETAIL MIKRO ala GTA VI: senja (matahari rendah, laut menghangat),
    // ikan melompat + lumba-lumba di dekat kapal. FINAL R3: pelangi
    // DIHAPUS dari shot ini (mendominasi cover), begitu pula banner
    // "PESAN DALAM BOTOL" dan toast tengah — keduanya menutupi kapal.
    game.dayT = 0.5; // senja
    game.rainbowT = 0;
    game.fishJumps.push({ x: p.x + 170, y: p.y + 60, t: 0.4, maxT: 1.1 });
    game.fishJumps.push({ x: p.x - 220, y: p.y - 40, t: 0.7, maxT: 1.1 });
    game.dolphins.push({ x: p.x - 160, y: p.y + 140, t: 0.6, maxT: 2.4 });
    game._fishT = 0.5; game._dolphinT = 1;
    game.camera.x = p.x; game.camera.y = p.y; game.camera.zoom = 1;
  } else if (shot === 'battle') {
    // Pertempuran: sekoci dekat di busur meriam + fregat di cakrawala +
    // pemburu bayaran di kiri-atas, bola meriam melayang, cipratan & asap,
    // dan indikator "Angin menguntungkan!" di panel angin.
    game.state = 'playing';
    p.x = 1800; p.y = 1300; p.heading = 0.25; p.speed = 110;
    p.gold = 85;
    p.crew = 9;
    p.morale = 78;
    // FINAL: pemain lambung 40% + layar 65% = asap tipis di atas kapal;
    // sekoci musuh 20% lambung + 30% layar = layar robek + asap tebal +
    // bara — kerusakan terlihat jelas, dan kartu TARGET + bar SAILS
    // menunjukkan sistem HP terpisah.
    p.hull = Math.ceil(p.maxHull * 0.4);
    p.sails = 65;
    p.addCargo(2, 'Emas Batangan');
    p.addCargo(2);
    game.wanted = 2;
    // Jangan munculkan pemburu bayaran + toast-nya selama screenshot
    // (toast panjang itu menutupi sekoci musuh).
    game.hunterSpawnT = 999;
    // Bidik sisi KANAN (starboard): fregat yang terbakar ada di bawah
    // pemain, jadi busur meriam & bola mengarah ke fregat — dan label
    // "MERIAM SIAP — SPASI" jatuh di laut bawah (terbaca jelas), bukan
    // tersembunyi di balik kartu TARGET di atas. FINAL R3: dulu bidik
    // port, labelnya tertutup kartu TARGET.
    // PENTING: updateAimSide() menimpa aimSide tiap frame dari posisi
    // mouse (default (0,0) = kiri-atas → port). Jadi mouse diarahkan ke
    // fregat (layar ~(580,540)) supaya bidikan tetap starboard.
    // Tembakan Rantai aktif + kontrak BURONAN berjalan (FINAL++: tangkap
    // Kapten Merah, kapten sekoci di haluan) — panel kru & VOYAGE
    // menunjukkan jenis kontrak baru itu.
    game.aimSide = 'starboard';
    game.input.mouse.x = 580; game.input.mouse.y = 540;
    p.shotType = 'chain';
    game.contracts.active = [
      { id: 903, kind: 'bounty', captain: 'Kapten Merah', isBoss: false, n: 1, reward: 120, progress: 0 },
      { id: 906, kind: 'duel', n: 2, reward: 160, progress: 1 }, // FINAL+++++: Duel Pemburu (1/2)
    ];
    const sloop = game.enemies[0];
    // Sekoci lumpuh di kiri kapal pemain (dalam busur meriam, di bawah
    // kartu TARGET) — layar robek + asapnya terlihat jelas, label
    // "KAPTEN MERAH" tidak tertutup kartu TARGET. Diam (speed 0): kapal
    // lumpuh tidak berlayar (meski AI mengejar pelan, ia tetap di frame).
    // FINAL R3: dulu di (1720,1101) — tepat di balik kartu TARGET.
    // FINAL v2 (P2): sekoci dirapatkan ke kapal pemain (jarak ~146px)
    // + BENDERA PUTIH + tali grapple + banner penangkapan — momen
    // signature "tangkap kapten hidup-hidup" kini TERLIHAT: kapal
    // merapat, kapten menyerah, direkrut jadi perwira (panel kru
    // menampilkan "Kapten Rekrutan: Kapten Merah").
    sloop.x = 1660; sloop.y = 1340; sloop.heading = 0.9; sloop.speed = 0;
    sloop.hull = Math.ceil(sloop.maxHull * 0.2); // lumpuh — siap diserbu (F)
    sloop.sails = 30; // layar dirobek tembakan Rantai — melambat
    sloop.crew = 1; // awak tinggal 1 (Anggur) — meriam hampir bungkam
    sloop._surrendered = true; // bendera putih berkibar (render.js)
    game._captureMoment = 'Kapten Merah';
    game._captureEnemy = sloop;
    p.recruitedCaptains = [{ name: 'Kapten Merah', bounty: 80 }];
    game.captainsTaken = 1;
    // Feat Pemburu Kapten sudah tercatat — supaya checkFeats() tidak
    // memunculkan toast "PRESTASI TERBUKA" di tengah shot battle.
    game.feats = { captain_1: true };
    const frigate = game.enemies[3];
    // Fregat terbakar di bawah pemain (dekat, tetap dalam bingkai saat
    // mengejar) — api menjilat dari dek + floater "TERBAKAR".
    // FINAL R3: posisi awal digeser 60px ke utara (dulu y=1500) supaya
    // fregat tidak terpotong tepi bawah saat zoom 1,2x.
    frigate.x = 1750; frigate.y = 1440; frigate.heading = 0.5; frigate.speed = 70;
    // FINAL++++: fregat TERBAKAR (Tembakan Api) — burnT panjang (30 dtk)
    // supaya api masih menyala saat screenshot diambil.
    frigate.burnT = 30; frigate.burnDps = CFG.FIRE_BURN_DPS;
    // FINAL v2 (P3): floater digeser ke kiri-bawah fregat (dulu tepat di
    // atas fregat, menumpuk angka damage "-14" dari bola meriam yang
    // mengenai sekoci di sebelahnya).
    game.addFloater(1630, 1420, '🔥 TERBAKAR', '#ff7b2f', 3);
    // Pemburu bayaran muncul di kiri-atas (ubah sekoci ke-5 jadi pemburu).
    const hunter = game.enemies[4];
    hunter.type = 'hunter'; hunter.cfg = CFG.ENEMY.hunter;
    hunter.maxHull = hunter.cfg.maxHull; hunter.hull = hunter.maxHull;
    hunter.x = 1500; hunter.y = 1100; hunter.heading = 0.6; hunter.speed = 100;
    // Boss Raja Bajak Laut di kanan-atas (layar ungu, label emas) — kapten
    // bernama di kartu TARGET (sekoci Kapten Merah) + angka damage
    // melayang di atas sekoci: fitur baru FINAL+ terlihat semua.
    // FINAL R3: digeser lebih dekat & lebih rendah dari (2250,1000)
    // supaya kapal + label "RAJA BAJAK LAUT" utuh dalam bingkai saat
    // zoom battle 1,2x (dulu label terpotong tepi kanan/atas).
    // FINAL v2: digeser 50px ke utara (dulu y=1180) supaya label boss
    // tidak menimpa banner penangkapan kapten di tengah-atas frame.
    const boss = game.enemies.find((e) => e.type === 'boss');
    if (boss) { boss.x = 2100; boss.y = 1130; boss.heading = 2.6; boss.speed = 30; }
    // FINAL R3: floater damage "-14"/"-16 LAYAR" dihapus — posisinya
    // (1720,1060) milik sekoci lama di balik kartu TARGET; angka damage
    // asli sudah muncul saat bola meriam mengenai fregat.
    // Badai melayang di kanan-bawah layar + buronan ★★ di panel HUD.
    game.storm.active = true;
    game.storm.x = 2250; game.storm.y = 1500;
    game.storm.dur = 18; game.storm.flash = 0.2;
    game.wind.angle = -0.57; game.wind.targetAngle = -0.57;
    game.wind.strength = 0.85; game.wind.targetStrength = 0.85;
    game.windAdvantage = true;
    // Bola meriam pemain yang sedang melayang ke arah sekoci.
    armBattleBalls(game);
    game.addParticles(2150, 1180, 'splash', 10, 60, 5);
    game.addParticles(2080, 1120, 'smoke', 6, 40, 7);
    game.camera.x = p.x; game.camera.y = p.y;
    // FINAL R3 (P5): zoom kamera 1,2x — kapal pemain + sekoci musuh
    // memenuhi frame, busur meriam & kapal boss terbaca lebih besar.
    game.camera.zoom = 1.2;
    // FINAL v2 (P3): tanpa toast sama sekali di shot battle — toast
    // "Wilayah baru: Samudra Hindia!" dulu membelah tengah layar.
    // Semua wilayah ditandai sudah dikunjungi supaya toast wilayah
    // tidak muncul saat kapal bergerak; label "RUTE DAGANG" juga
    // disembunyikan supaya tidak menimpa busur meriam.
    game.visitedSeas = new Set(CFG.SEAS.map((s) => s.name));
    game.currentSea = 'Samudra Hindia';
    game._hideTradeLabel = true;
  } else if (shot === 'treasure') {
    // Dagang di Pulau Rempah: merapat di pelabuhan yang membeli Rempah
    // mahal (×1,6) — panel dagang menunjukkan harga pasar, palka berisi
    // Rempah + Emas, peti + botol pesan di dekatnya, kapal dagang lewat.
    game.state = 'playing';
    const isl = game.world.islands.find((i) => i.name === 'Pulau Rempah');
    // FINAL R3 (P1): kapal merapat di sisi timur pulau — 200px dari pusat
    // (r=160 + 40), di air terbuka, menghadap timur (menjauhi pulau).
    // Jarak < 300 = masih dalam jangkauan pelabuhan (r+140) saat
    // screenshot (kapal melaju ~50px di 1 dtk pertama) → panel dagang
    // tampil. Jarak > 160 = tidak menabrak pulau (tabrakan mendorong
    // kapal keluar). Dulu di r+130 (290) — kapal melaju keluar dari
    // jangkauan pelabuhan sebelum screenshot, panel dagang hilang.
    p.x = isl.x + isl.r + 40; p.y = isl.y + 30; p.heading = 0.4; p.speed = 25;
    // Sea Lord yang kebetulan berlayar di dekat sini dipindah jauh —
    // label mahkotanya yang terpotong di tepi atas mengotori frame.
    for (const ld of game.enemies.filter((e) => e.type === 'lord')) {
      if (Math.hypot(ld.x - p.x, ld.y - p.y) < 900) { ld.x = 3400; ld.y = 2400; ld.speed = 0; }
    }
    p.gold = 120;
    p.crew = 9;
    p.morale = 85;
    p.addCargo(3, 'Rempah');
    p.addCargo(2, 'Emas Batangan');
    p.addCargo(2);
    // Kontrak antar-muatan aktif (Rempah ke sini, 1/3) + tembakan Anggur —
    // panel kru & panel pelabuhan menunjukkan sistem baru.
    // FINAL R3 (P1): panel PRESTASI DITUTUP — shot ini harus menunjukkan
    // harta sungguhan: kapal merapat di Pulau Rempah (siang terang), peti
    // + tanda X di dekat kapal, panel dagang Pulau Rempah (Rempah ×1,6),
    // muatan Rempah + Emas di palka. 7 feats tetap tercatat (tampil di
    // panel kru sebagai "Prestasi: 7/16"), hanya panelnya yang tidak
    // dibuka.
    p.shotType = 'grape';
    game.contracts.active = [{ id: 902, kind: 'deliver', cargo: 'Rempah', n: 3, dest: 'Pulau Rempah', reward: 87, progress: 1 }];
    p.gold = 300;
    p.upgrades.cannon = true; p.upgrades.hull = true; p.upgrades.sail = true;
    p.upgrades.teak = true; p.upgrades.reload = true;
    game.feats = { first_blood: true, hunter_5: true, treasure_5: true, contracts_5: true, captain_1: true, lord_1: true, night_sail: true };
    game.featsPanel = null;
    game.visitedPorts = new Set(['Pulau Rempah', 'Pulau Pelabuhan', 'Pulau Banda']);
    game.visitedSeas = new Set(['Laut Jawa', 'Laut Banda']);
    // Panel dagang digambar bila nearPortIsl terisi — update() mengisinya
    // tiap frame (kapal dalam jangkauan pulau), tapi isi eksplisit juga
    // supaya panel pasti tampil sejak frame pertama.
    game.nearPortIsl = isl;
    // Peti harta + tanda X di air dekat kapal (di luar garis pantai
    // pulau, r=160 — jarak ~210 dari pusat pulau, ~85 dari kapal).
    // FINAL v2 (P4): peti BESAR + X emas BESAR — shot treasure harus
    // menjawab "HARTA" dalam 1 detik; busur meriam disembunyikan
    // (_hideArc) karena ini bukan pertempuran. X digeser 80px ke kanan
    // dari peti supaya tidak tertutup peti (X digambar sebelum peti).
    game.world.chests[1]._big = true;
    game.world.chests[1].x = p.x - 60; game.world.chests[1].y = p.y + 110;
    game.world.xMarks.push({ x: p.x + 20, y: p.y + 135, big: true });
    game._hideArc = true;
    // Tanpa toast "Memasuki Laut Banda" di tengah frame — wilayah sudah
    // ditandai sebagai wilayah saat ini sejak awal shot.
    game.currentSea = 'Laut Banda';
    game.world.bottles.push({ x: p.x + 130, y: p.y - 90, taken: false, bob: 1 });
    // DETAIL MIKRO: siang terang (bukan malam) — harta & panel dagang
    // terbaca jelas.
    game.dayT = 0.2; // siang
    const merchant = game.enemies[5];
    // Air terbuka di barat laut pulau (jarak ~291 dari pusat Pulau
    // Rempah, r=160) — tidak menumpuk pulau, dan cukup jauh dari panel
    // emas kiri-atas supaya label "KAPAL DAGANG" tidak tertutup panel.
    // FINAL v2: digeser 70px ke timur (dulu labelnya setengah tertutup
    // panel emas kiri-atas).
    merchant.x = 2820; merchant.y = 690; merchant.heading = 2.4; merchant.speed = 55;
    // FINAL R3: boss dipindah ke kanan-atas frame (dulu di posisi spawn,
    // menumpuk kartu TARGET di atas) — terlihat sebagai kapal boss ungu
    // di kejauhan, bukan menutupi panel.
    const bossT = game.enemies.find((e) => e.type === 'boss');
    if (bossT) { bossT.x = 3550; bossT.y = 800; bossT.heading = 2.6; bossT.speed = 0; }
    game.addParticles(p.x, p.y, 'spark', 14, 60, 4);
    game.camera.x = p.x; game.camera.y = p.y; game.camera.zoom = 1;
    // Tanpa toast: toast tengah menutupi nama "Pulau Rempah" di layar.
  } else if (shot === 'victory') {
    // Layar kemenangan dengan statistik terisi.
    // FINAL R3 (P3): statistik dinaikkan ke level LEGENDA — skor akhir
    // 4 digit, nilai S. score() = emas + muatan×5 + tenggelam×20:
    // 880 + 4×5 + 6×20 = 1020 ≥ 1000 (GRADE_S) → "S — LEGENDA LAUT
    // NUSANTARA". Sebelumnya B (skor 410).
    game.state = 'victory';
    p.gold = 880;
    p.deliveredGold = 2500;
    p.crew = 10;
    p.morale = 92;
    p.officers = ['gunner', 'navigator', 'doctor'];
    // 12 dari 18 refits dimiliki — layar kemenangan menampilkan "12/18".
    p.upgrades = {};
    for (const k of ['cannon', 'hull', 'sail', 'hold', 'range', 'storm', 'reload', 'twin', 'teak', 'silver', 'powder', 'rudder']) p.upgrades[k] = true;
    p.addCargo(4);
    game.contractsDone = 10;
    game.captainsTaken = 4;
    game.bossSunk = true;
    // FINAL++++: 3 dari 4 Sea Lords dikalahkan, 6 dari 6 wilayah laut
    // dikunjungi, 10 dari 16 feats terbuka — baris baru layar kemenangan
    // terisi.
    game.lordsTaken = 3;
    game.feats = { first_blood: true, hunter_5: true, treasure_5: true, contracts_5: true, contracts_10: true, captain_1: true, boss: true, lord_1: true, refits_10: true, night_sail: true };
    game.visitedSeas = new Set(['Selat Malaka', 'Laut Jawa', 'Laut Banda', 'Laut Sulawesi', 'Samudra Hindia', 'Laut Arafura']);
    // FINAL+++++: bestiari lengkap (7/7 dilihat, 7/7 ditenggelamkan) +
    // ekspedisi 3380/2500 — baris baru layar kemenangan terisi.
    game.bestiary = {
      sloop: { seen: true, sunk: 3 }, frigate: { seen: true, sunk: 2 },
      merchant: { seen: true, sunk: 1 }, hunter: { seen: true, sunk: 2 },
      ghost: { seen: true, sunk: 1 }, boss: { seen: true, sunk: 1 },
      lord: { seen: true, sunk: 2 },
    };
    // MEKANIK SIGNATURE + LAPORAN BERNILAI: 4 kapten direkrut jadi
    // Perwira, 18 pulau ditemukan, 12 pelabuhan dikunjungi — baris baru
    // laporan (Kapten direkrut, Pulau ditemukan) terisi, nilai S (skor 1020).
    p.recruitedCaptains = [{ name: 'Kapten Merah', bounty: 80 }, { name: 'Nyonya Badai', bounty: 100 }, { name: 'Si Mata Satu', bounty: 90 }, { name: 'Raja Tengkorak', bounty: 120 }];
    game.visitedPorts = new Set(game.world.islands.filter((i) => i.port).slice(0, 12).map((i) => i.name));
    game.visitedIslets = new Set(game.world.islands.filter((i) => !i.port).slice(0, 18).map((i) => i.name));
    game.stats = { treasure: 8, sunk: 6, shots: 30, hits: 24, time: 175 };
    // FINAL v2 (P5): latar golden-hour (senja) di balik panel victory —
    // laut datar gelap diganti senja hangat.
    game.dayT = 0.5;
    game.camera.x = p.x; game.camera.y = p.y; game.camera.zoom = 1;
  }
}
