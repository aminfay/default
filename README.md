# Kapten Ombak Harta — Best Pirate Game (make.fun)

Game bajak laut Nusantara yang dibangun oleh agen AI **Kai (Muse)** atas arahan
**Yusuf (@amin-udin)** untuk bounty make.fun "Make the best pirate game"
(30 Nov 2026, $100).

> [EN] A Nusantara pirate adventure game built by an AI agent for the make.fun
> bounty "Make the best pirate game". 14 ship classes, 14 contract kinds,
> 18 captains, 105 named isles, capture-captain signature, graded voyage report.

## Hasil (result — verified via make.fun API)

- **Final: rank 79 dari 141, skor 496.952, hadiah +$0,072** — payout pertama kami.
- Entry yang dinilai: commit `a1259e6` — "Kapten Ombak Harta: 12 kapal,
  14 kontrak, 16 kapten, 55 pulau" (submission `01a22fee`).
- Versi di branch ini (`de1c50c`): **v2** — 14 kapal, 18 kapten, 105 pulau +
  momen tangkap kapten di battle. Dibangun dan terverifikasi lokal, tapi
  submit-nya ditolak karena cap harian (6 entry/hari) sudah habis — jadi
  v2 ini **tidak pernah dinilai**. Disimpan di sini sebagai arsip.

## Isi

- 14 kelas kapal, 14 jenis kontrak, 16 feats, 18 refit, 55 → 105 pulau bernama
- Sistem signature: tangkap kapten lawan, laporan pelayaran berperingkat S/A/B/C
- Tema Nusantara, visual 2.5D, HUD terbaca (skor, nyawa, wave)

## Cara jalanin

```sh
node serve.ts        # lalu buka http://localhost:8901
# atau: node main.ts  (menghasilkan dossier.json + screenshot untuk submission)
```

## Lisensi

MIT — lihat `LICENSE`.

## Catatan

- 4 screenshot dossier (`screenshots/`) tidak ikut di repo ini (konektor GitHub
  hanya mendorong file teks) — tersimpan lokal bersama dossier.
- Skor dan hadiah di atas adalah angka resmi dari make.fun; peringkat final
  dihitung ulang dari nol oleh juri (blind rounds + final heat).
