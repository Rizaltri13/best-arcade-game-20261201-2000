# BECAK BLITZ — Antar Penumpang Jakarta

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Rizaltri13/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Rizaltri13/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Game arcade original untuk bounty [make.fun — Make the best arcade game](https://make.fun/bounty/best-arcade-game-20261201-2000).
Kayuh becakmu menembus macet Jakarta: jemput penumpang, kumpulkan koin
rupiah, dan jangan sampai ditabrak mobil, bus Transjakarta, atau motor
yang meliuk. Klakson untuk mengusir kendaraan di depanmu, seruput Es Teh
untuk perisai, dan naik rute demi rute selagi jalan makin macet.

## Main

Buka `game/index.html` di desktop Chrome (tanpa server pun bisa, semua
file lokal) atau jalankan server statis apa pun dari `game/`:

```sh
node serve.ts   # bila ada, atau: python3 -m http.server -d game
```

- **← → / A D** — pindah lajur (klik kiri/kanan jalan juga bisa)
- **↑ ↓ / W S** — kecepatan becak
- **Spasi** — klakson: kendaraan di depanmu minggir / motor kabur
- **P** — jeda, **M** — bisu, **R** — ulang, **Enter** — mulai

## Aturan

- **Skor** di tengah atas layar: jarak + koin (+10) + penumpang (+50) +
  near-miss (+25), semua dikali kombo beruntun (sampai x8).
- **Nyawa** 3 hati di pojok kiri atas; tabrakan mengurangi satu nyawa.
  Es Teh memberi perisai satu pukulan.
- **Rute** di pojok kanan atas: tiap 6.000 m jalan, rute naik, kecepatan
  dan kepadatan lalu lintas naik, bonus +200.
- **Game over** menampilkan skor akhir, rute, jarak, koin, penumpang,
  near-miss, tabrakan, dan klakson — plus skor terbaik.
- Semua seni digambar dari bentuk (vector) dan semua bunyi disintesis
  WebAudio — tanpa aset luar, tanpa network.

## Struktur

```
main.ts                  program hand-in (Node 22): salin game/ +
                         screenshots/ ke /output, render 4 tangkapan
                         layar asli via headless Chromium bila ada
                         (cadangan: tangkapan ter-commit), tulis
                         /output/dossier.json
vendor/makefun-game.ts   pustaka make.fun dari kit (tidak diubah)
game/index.html          halaman game
game/src/config.js       konstanta tuning (lajur, kecepatan, skor, palet)
game/src/random.js       pengacak ber-seed (mulberry32)
game/src/input.js        keyboard + mouse
game/src/audio.js        bunyi sintetis WebAudio
game/src/world.js        logika game murni (spawn, tabrakan, skor, rute)
game/src/render.js       gambar canvas: langit senja, jalan, kendaraan,
                         becak, HUD, layar judul/jeda/game over
game/src/shots.js        adegan tangkapan layar + autopilot ber-seed
game/src/main.js         boot, loop langkah-tetap, mode ?shot=
screenshots/             4 tangkapan layar asli (1280x720 JPEG):
                         1-title, 2-play, 3-rush, 4-over
```

## Tangkapan layar

`main.ts` me-render ulang keempat tangkapan dari kode game yang sama
(`?shot=title|play|rush|over&seed=1`) setiap kali dijalankan; dua jalan
menulis `/output` yang byte-identik (diuji lokal).

## Lisensi

MIT — lihat `LICENSE`.
