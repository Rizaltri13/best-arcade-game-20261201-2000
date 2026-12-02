// BECAK BLITZ — Antar Penumpang Jakarta.
// Satu-satunya tempat angka-angka tuning game tinggal: ukuran lapangan,
// lajur jalan, kecepatan, skor, dan palet warna. Tidak ada logika di sini,
// supaya world.js dan render.js membaca konstanta yang sama.
export const VIEW = { width: 1280, height: 720 };

// Jalan: empat lajur di tengah layar, trotoar + bangunan di kiri-kanan.
export const ROAD = {
  left: 340,
  right: 940,
  lanes: 4,
  laneWidth: 150,
  sidewalk: 34,
};
// Pusat-x tiap lajur, dihitung dari ROAD (lajur 0 paling kiri).
export function laneCenter(lane) {
  return ROAD.left + (lane + 0.5) * ROAD.laneWidth;
}

export const STEP = 1 / 60;
export const PLAYER = {
  y: 592,
  width: 74,
  height: 96,
  laneMoveSpeed: 1200, // px/detik saat pindah lajur
  minSpeedMul: 0.65,
  maxSpeedMul: 1.35,
  invulnerableSeconds: 2.0,
  startLives: 3,
};

export const SCROLL = {
  base: 300, // px/detik jalan bergulir di RUTE 1
  perRoute: 34, // tambahan px/detik tiap rute naik
  max: 560,
};

// Jarak (px jalan) yang ditempuh untuk naik satu rute.
export const ROUTE_LENGTH = 6000;

export const SCORE = {
  coin: 10,
  passenger: 50,
  nearMiss: 25,
  routeBonus: 200,
  distancePerPoint: 14, // tiap 14 px jalan = +1 skor
  comboStep: 1, // tiap pickup/near-miss beruntun menaikkan pengali
  comboMax: 8,
};

// Peluang spawn per detik di RUTE 1 (diskalakan naik tiap rute).
export const SPAWN = {
  vehicle: 1.15,
  perRoute: 0.22,
  coin: 0.9,
  passenger: 0.16,
  powerup: 0.1,
  pothole: 0.35,
  perRoutePothole: 0.05,
  minGapSeconds: 0.55,
};

// Jenis rintangan dan perilakunya (kecepatan relatif terhadap jalan).
export const VEHICLE = {
  car: { width: 96, height: 150, rel: 0.62, weight: 46, colors: ['#e74c3c', '#3498db', '#f1c40f', '#9b59b6', '#1abc9c'] },
  bus: { width: 104, height: 210, rel: 0.45, weight: 16, colors: ['#e67e22', '#16a085'] },
  motor: { width: 56, height: 92, rel: 0.92, weight: 30, colors: ['#ecf0f1', '#e74c3c', '#2ecc71'] },
  pothole: { width: 110, height: 56, rel: 1.0, weight: 8, colors: ['#2c2a33'] },
};

export const PICKUP = {
  coin: { radius: 20 },
  passenger: { width: 54, height: 84 },
  esteh: { radius: 22 }, // Es Teh: perisai satu pukulan
};

export const HONK = {
  cooldownSeconds: 1.2,
  rangePx: 300,
  slidePxPerSec: 420, // klakson: minggir dengan geser halus, bukan teleport
};

// Palet: senja Jakarta — langit jingga, jalan aspal, trotoar bata.
export const COLORS = {
  skyTop: '#2b1a4e',
  skyMid: '#b83a5e',
  skyLow: '#ff9a3d',
  sun: '#ffd76a',
  buildingFar: '#3a2350',
  buildingNear: '#4b2b63',
  sidewalk: '#8a6d4b',
  sidewalkEdge: '#6e5638',
  road: '#33313d',
  roadEdge: '#f5d76e',
  laneDash: '#f8f8f2',
  grass: '#2f7a3d',
  hudPanel: 'rgba(20, 12, 40, 0.72)',
  hudText: '#fff7e0',
  hudGold: '#ffd76a',
  hudRed: '#ff5a5a',
  becakBody: '#e74c3c',
  becakCanopy: '#f1c40f',
};
