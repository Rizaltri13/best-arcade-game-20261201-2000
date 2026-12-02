// BECAK BLITZ — adegan tangkapan layar di balik ?shot=title|play|rush|over.
// Setiap adegan memainkan aturan sungguhan dari dunia segar selama jumlah
// langkah tetap, digerakkan autopilot sederhana (menilai bahaya tiap lajur,
// mengejar koin/penumpang bila aman, klakson bila terhalang). Seed yang
// sama selalu memberi frame yang sama.
import { PLAYER, ROAD, STEP, laneCenter } from './config.js';
import { ACTION_HONK, ACTION_LEFT, ACTION_RIGHT } from './input.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_OVER, resetWorld, stepAmbient, stepWorld } from './world.js';

const TITLE_SECONDS = 6;
const PLAY_SECONDS = 26;
const RUSH_SECONDS = 42;
const OVER_LIMIT_SECONDS = 600;

/** Bahaya lajur: kendaraan/lubang yang mendekat di lajur itu, 0 bila aman.
 *  Posisi-x AKTUAL dipakai (bukan nomor lajur): motor yang meliuk bisa
 *  menjorok ke lajur sebelah dan itu harus terhitung. */
function laneDanger(state, lane) {
  const py = state.player.y;
  const cx = laneCenter(lane);
  let danger = 0;
  for (const v of state.vehicles) {
    const lateral = Math.abs(v.x - cx) - (v.width + PLAYER.width) / 2;
    if (lateral > 12) continue;
    const ahead = py - v.y;
    if (ahead < -200 || ahead > 620) continue; // -200: kendaraan yang baru lewat masih bersinggungan
    danger += (1 - (ahead + 80) / 700) * (v.kind === 'bus' ? 1.6 : v.kind === 'motor' ? 0.8 : 1);
  }
  for (const pk of state.pickups) {
    if (pk.kind !== 'pothole') continue;
    if (Math.abs(pk.x - cx) > 90) continue;
    const ahead = py - pk.y;
    if (ahead < -60 || ahead > 500) continue;
    danger += (1 - ahead / 500) * 1.2;
  }
  return danger;
}

/** Daya tarik lajur: koin/penumpang/es teh di depan dalam lajur itu. */
function lanePull(state, lane) {
  const py = state.player.y;
  let pull = 0;
  for (const pk of state.pickups) {
    if (pk.taken || pk.lane !== lane || pk.kind === 'pothole') continue;
    const ahead = py - pk.y;
    if (ahead < 0 || ahead > 460) continue;
    pull += pk.kind === 'passenger' ? 0.9 : pk.kind === 'esteh' ? 0.7 : 0.5;
  }
  return pull;
}

/** Pilih aksi autopilot untuk satu langkah: pindah lajur teraman / klakson. */
function autopilot(world, horizon) {
  const { state } = world;
  const p = state.player;
  // Klakson dulu bila kendaraan tepat di depan lajur sendiri.
  if (p.honkCooldown <= 0) {
    for (const v of state.vehicles) {
      if (v.lane === p.lane && !v.honked && p.y - (v.y + v.height / 2) > 0 && p.y - (v.y + v.height / 2) < 300) {
        return ACTION_HONK;
      }
    }
  }
  let bestLane = p.lane;
  let bestScore = Infinity;
  let currentScore = Infinity;
  for (let lane = 0; lane < ROAD.lanes; lane += 1) {
    const danger = laneDanger(state, lane);
    // Autopilot ceroboh (adegan over) hanya merasakan bahaya yang sangat dekat.
    const felt = horizon < 0.4 ? Math.max(0, danger - 0.55) : danger;
    let total = felt - lanePull(state, lane) * 0.6 + Math.abs(lane - p.lane) * 0.12;
    // Bahaya lajur yang harus dilewati saat pindah: jangan zig-zag menembus macet.
    const lo = Math.min(lane, p.lane);
    const hi = Math.max(lane, p.lane);
    for (let mid = lo + 1; mid < hi; mid += 1) total += laneDanger(state, mid) * 0.7;
    if (lane === p.lane) currentScore = total;
    if (total < bestScore) {
      bestScore = total;
      bestLane = lane;
    }
  }
  // Histeresis: pindah hanya bila lajur tujuan jelas lebih aman.
  if (bestLane !== p.lane && bestScore > currentScore - 0.2) bestLane = p.lane;
  if (bestLane < p.lane) return ACTION_LEFT;
  if (bestLane > p.lane) return ACTION_RIGHT;
  return 0;
}

/**
 * Siapkan `world` ke adegan bernama (title, play, rush, over) dan
 * kembalikan layar yang digambar + skor terbaik untuk ditampilkan.
 */
export function stageShot(name, world) {
  resetWorld(world, 1, 0);
  const state = world.state;
  if (name !== 'play' && name !== 'rush' && name !== 'over') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) stepAmbient(world, STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  state.screen = SCREEN_PLAY;
  const seconds = name === 'rush' ? RUSH_SECONDS : name === 'over' ? OVER_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'over' ? 0.3 : name === 'rush' ? 0.55 : 0.8;
  // Adegan rush: kecepatan lebih tinggi sejak awal.
  if (name === 'rush') state.speedMul = 1.2;
  for (let i = 0; i < seconds / STEP; i += 1) {
    const action = autopilot(world, horizon);
    const events = stepWorld(world, STEP, action === 0 ? [] : [action], 0);
    if (events & EVENT_OVER) break;
  }
  // Adegan rush: lanjutkan sebentar sampai jalanan ramai di frame
  // (minimal 3 kendaraan terlihat, satu di antaranya di tengah layar).
  // Tunggu sampai kondisinya terpenuhi (batas 30 dtk): antrean kendaraan
  // yang menempel di belakang pemimpin bisa menyisakan jeda kosong.
  if (name === 'rush' && state.screen === SCREEN_PLAY) {
    for (let i = 0; i < 30 / STEP; i += 1) {
      const onScreen = state.vehicles.filter((v) => v.y > 280 && v.y < 720);
      if (onScreen.length >= 3 && onScreen.some((v) => v.y > 320 && v.y < 620)) break;
      const action = autopilot(world, horizon);
      const events = stepWorld(world, STEP, action === 0 ? [] : [action], 0);
      if (events & EVENT_OVER) break;
    }
  }
  // Adegan play: lanjutkan sebentar sampai frame-nya hidup — minimal
  // 2 kendaraan dan 1 pickup (koin/penumpang/es teh) terlihat.
  // Tunggu sampai kondisinya terpenuhi (batas 30 dtk): antrean kendaraan
  // yang menempel di belakang pemimpin bisa menyisakan jeda kosong.
  if (name === 'play' && state.screen === SCREEN_PLAY) {
    for (let i = 0; i < 30 / STEP; i += 1) {
      const cars = state.vehicles.filter((v) => v.y > 280 && v.y < 720).length;
      const goods = state.pickups.filter((pk) => pk.kind !== 'pothole' && pk.y > 300 && pk.y < 700).length;
      if (cars >= 2 && goods >= 1) break;
      const action = autopilot(world, horizon);
      const events = stepWorld(world, STEP, action === 0 ? [] : [action], 0);
      if (events & EVENT_OVER) break;
    }
  }
  // Layar akhir: jepret waktu ke detik bulat supaya prompt "Tekan R…"
  // yang berkedip sedang dalam fase nyala.
  if (name === 'over') state.time = Math.floor(state.time);
  const over = state.screen === SCREEN_OVER;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
