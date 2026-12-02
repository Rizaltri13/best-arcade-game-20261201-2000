// BECAK BLITZ — logika game murni (tanpa DOM/canvas): keadaan, spawn,
// tabrakan, skor, rute, nyawa, partikel. Bisa diimpor Node untuk tes.
// Semua acak datang dari rng ber-seed, jadi dunia yang sama terulang
// dari seed yang sama — syarat tangkapan layar yang deterministik.
import { COLORS, HONK, PICKUP, PLAYER, ROAD, ROUTE_LENGTH, SCORE, SCROLL, SPAWN, VEHICLE, laneCenter } from './config.js';
import { int, makeRng, shuffle, weighted } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_COIN = 2;
export const EVENT_PASSENGER = 4;
export const EVENT_NEAR_MISS = 8;
export const EVENT_ROUTE = 16;
export const EVENT_OVER = 32;
export const EVENT_SHIELD = 64;
export const EVENT_HONK = 128;
export const EVENT_POWERUP = 256;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

const VEHICLE_KINDS = Object.entries(VEHICLE).map(([kind, def]) => ({ value: kind, weight: def.weight }));

function makeBuilding(rng, side, y) {
  const palette = ['#4b2b63', '#5d3a6e', '#3a2350', '#6e3a5e', '#2e4a6e'];
  return {
    side, y,
    width: 96 + rng() * 60,
    height: 90 + rng() * 130,
    color: palette[int(rng, 0, palette.length - 1)],
    lit: rng() < 0.55,
    seed: int(rng, 0, 9999),
  };
}

export function createWorld(seed = 1) {
  const rng = makeRng(seed);
  const state = {
    seed,
    screen: SCREEN_TITLE,
    time: 0,
    distance: 0,
    score: 0,
    bonusScore: 0,
    coins: 0,
    passengers: 0,
    nearMisses: 0,
    honks: 0,
    route: 1,
    combo: 0,
    comboTimer: 0,
    best: 0,
    lives: PLAYER.startLives,
    shield: false,
    speedMul: 1,
    scrollSpeed: SCROLL.base,
    player: { lane: 1, x: laneCenter(1), y: PLAYER.y, invuln: 0, honkCooldown: 0, holdCooldown: 0 },
    vehicles: [],
    pickups: [],
    particles: [],
    floaters: [],
    toasts: [],
    buildings: [],
    trees: [],
    clouds: [],
    banner: null,
    shake: 0,
    spawnDist: 500, // px jalan sejak baris spawn terakhir
    nextGap: 430, // px jalan sampai baris spawn berikut
    powerupTimer: 9,
    potholeTimer: 6,
    stats: { crashes: 0 },
    crashLog: [],
  };

  // Latar: gedung di kedua trotoar, pohon, awan — tersebar dari seed.
  for (let side = 0; side < 2; side += 1) {
    let y = -80;
    while (y < 820) {
      const b = makeBuilding(rng, side, y);
      state.buildings.push(b);
      y += b.height + 18 + rng() * 40;
    }
    let ty = rng() * 700;
    for (let i = 0; i < 5; i += 1) {
      state.trees.push({ side, y: ty, sway: rng() * Math.PI * 2 });
      ty += 130 + rng() * 90;
    }
  }
  for (let i = 0; i < 6; i += 1) {
    state.clouds.push({ x: rng() * 1280, y: 30 + rng() * 130, speed: 8 + rng() * 14, scale: 0.7 + rng() * 0.9 });
  }
  return { state, rng };
}

export function resetWorld(world, seed = 1, best = 0) {
  const fresh = createWorld(seed);
  fresh.state.best = best;
  world.state = fresh.state;
  world.rng = fresh.rng;
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1.1 });
}

function addToast(state, text, color = '#fff7e0') {
  state.toasts.push({ text, color, life: 2.2 });
}

function spawnParticles(world, x, y, color, n, speed = 220) {
  const { state, rng } = world;
  for (let i = 0; i < n; i += 1) {
    const angle = rng() * Math.PI * 2;
    const v = speed * (0.4 + rng() * 0.8);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 60,
      life: 0.5 + rng() * 0.5,
      maxLife: 1,
      color,
      size: 3 + rng() * 5,
    });
  }
}

function scrollSpeedFor(route) {
  return Math.min(SCROLL.max, SCROLL.base + (route - 1) * SCROLL.perRoute);
}

/** Lajur terhalang kendaraan di pita-y tertentu (untuk spawn pickup). */
function laneBlockedByVehicle(state, lane, y0, y1) {
  return state.vehicles.some((v) => v.lane === lane && v.y > y0 && v.y < y1);
}

/** Lajur bebas pertama dari daftar (yang tidak terhalang kendaraan), atau null. */
function firstFreeLane(state, lanes, y0, y1) {
  for (const lane of lanes) {
    if (!laneBlockedByVehicle(state, lane, y0, y1)) return lane;
  }
  return null;
}

function spawnRow(world) {
  const { state, rng } = world;
  const roll = rng();
  const lanes = shuffle(rng, [0, 1, 2, 3]);
  if (roll < 0.55) {
    spawnVehicle(world, lanes[0]);
  } else if (roll < 0.8) {
    spawnVehicle(world, lanes[0]);
    spawnVehicle(world, lanes[1]);
  } else if (roll < 0.88) {
    // Deret koin di satu lajur — hadiah yang aman diambil.
    // Jangan taruh koin di lajur yang sedang ditempati kendaraan: koin
    // bergerak secepat jalan (lebih cepat dari kendaraan) dan akan
    // menempel di kendaraan itu.
    const lane = firstFreeLane(state, lanes, -320, 80);
    if (lane === null) return;
    const n = 3 + int(rng, 0, 2);
    for (let i = 0; i < n; i += 1) {
      state.pickups.push({ kind: 'coin', lane, x: laneCenter(lane), y: -120 - i * 72, taken: false, bob: rng() * Math.PI * 2 });
    }
  } else {
    // Penumpang menunggu di tepi lajur — jemput dia.
    const lane = firstFreeLane(state, lanes, -320, 80);
    if (lane === null) return;
    state.pickups.push({ kind: 'passenger', lane, x: laneCenter(lane), y: -120, taken: false, bob: 0 });
  }
}

function spawnVehicle(world, lane) {
  const { state, rng } = world;
  const kind = weighted(rng, VEHICLE_KINDS);
  const def = VEHICLE[kind];
  const color = def.colors[int(rng, 0, def.colors.length - 1)];
  state.vehicles.push({
    kind, lane,
    x: laneCenter(lane) + (rng() - 0.5) * 14,
    y: -def.height - rng() * 60,
    width: def.width,
    height: def.height,
    rel: def.rel,
    color,
    phase: rng() * Math.PI * 2,
    passed: false,
    honked: false,
    slideLane: null, // klakson: lajur tujuan geser halus (null = tidak menggeser)
  });
}

function spawnPothole(world) {
  const { state, rng } = world;
  const lane = int(rng, 0, 3);
  // Jaga satu lajur tetap bisa dilewati di pita baris ini: jangan spawn
  // lubang bila lajur itu sudah tertutup, atau bila itu akan menutup
  // lajur terakhir yang masih bebas (kendaraan + lubang dihitung).
  const y0 = -220;
  const y1 = 60;
  const blocked = new Set();
  for (const pk of state.pickups) {
    if (pk.kind === 'pothole' && pk.y > y0 && pk.y < y1) blocked.add(pk.lane);
  }
  for (const v of state.vehicles) {
    if (v.y > y0 && v.y < y1) blocked.add(v.lane);
  }
  if (blocked.has(lane)) return;
  if (blocked.size >= ROAD.lanes - 1) return;
  state.pickups.push({ kind: 'pothole', lane, x: laneCenter(lane), y: -80, taken: false, bob: 0 });
}

function spawnPowerup(world) {
  const { state, rng } = world;
  const lanes = shuffle(rng, [0, 1, 2, 3]);
  const lane = firstFreeLane(state, lanes, -320, 80);
  if (lane === null) return;
  state.pickups.push({ kind: 'esteh', lane, x: laneCenter(lane), y: -120, taken: false, bob: rng() * Math.PI * 2 });
}

function applyCombo(state, base) {
  state.combo = Math.min(SCORE.comboMax, state.combo + SCORE.comboStep);
  state.comboTimer = 4;
  const gained = base * state.combo;
  state.bonusScore += gained;
  return gained;
}

function crash(world, vehicle) {
  const { state } = world;
  const p = state.player;
  spawnParticles(world, p.x, p.y, '#ffb347', 26, 300);
  spawnParticles(world, p.x, p.y, '#e74c3c', 18, 240);
  state.shake = 0.55;
  state.combo = 0;
  if (state.shield) {
    state.shield = false;
    p.invuln = PLAYER.invulnerableSeconds;
    addFloater(state, p.x, p.y - 70, 'PERISAI PECAH!', '#7fe7ff');
    addToast(state, 'Es Teh menyelamatkanmu!', '#7fe7ff');
    return EVENT_SHIELD;
  }
  state.stats.crashes += 1;
  state.crashLog.push({ time: +state.time.toFixed(2), lane: p.lane, x: Math.round(p.x), lives: state.lives - 1, route: state.route, by: vehicle ? `${vehicle.kind}@lane${vehicle.lane},x${Math.round(vehicle.x)},y${Math.round(vehicle.y)}` : 'pothole' });
  state.lives -= 1;
  p.invuln = PLAYER.invulnerableSeconds;
  addFloater(state, p.x, p.y - 70, 'TABRAKAN!', '#ff5a5a');
  if (state.lives <= 0) {
    state.screen = SCREEN_OVER;
    state.score = Math.floor(state.distance / SCORE.distancePerPoint) + state.bonusScore;
    if (state.score > state.best) state.best = state.score;
    return EVENT_HIT | EVENT_OVER;
  }
  return EVENT_HIT;
}

function doHonk(world) {
  const { state } = world;
  const p = state.player;
  if (p.honkCooldown > 0) return 0;
  p.honkCooldown = HONK.cooldownSeconds;
  state.honks += 1;
  // Kendaraan terdekat di depan dalam lajur pemain minggir / kabur.
  let target = null;
  for (const v of state.vehicles) {
    if (v.lane !== p.lane || v.honked) continue;
    const ahead = p.y - (v.y + v.height / 2);
    if (ahead > 0 && ahead < HONK.rangePx && (target === null || ahead < target.ahead)) {
      target = { v, ahead };
    }
  }
  if (!target) return EVENT_HONK;
  const v = target.v;
  v.honked = true;
  if (v.kind === 'motor') {
    v.rel = -0.9; // motor kabur ke depan layar
    addFloater(state, v.x, v.y, 'WUSH!', '#fff7e0');
  } else {
    const options = [v.lane - 1, v.lane + 1].filter((l) => l >= 0 && l < ROAD.lanes);
    const free = options.filter((l) => !state.vehicles.some((o) => o !== v && o.lane === l && Math.abs(o.y - v.y) < 200));
    if (free.length > 0) {
      // Geser halus ke lajur sebelah selama beberapa frame (lihat
      // stepWorld), bukan teleport satu frame — supaya tidak muncul
      // tabrakan mendadak yang tak terhindarkan.
      v.slideLane = free[0];
      addFloater(state, v.x, v.y, 'MINGGIR!', '#fff7e0');
    }
  }
  return EVENT_HONK;
}

/**
 * Majukan dunia satu langkah tetap dt. `actions` = daftar ACTION_* sekali
 * tekan; `heldDir` = -1/0/1 arah lajur yang ditahan. Mengembalikan bitmask
 * EVENT_* untuk bunyi dan transisi layar di main.js.
 */
export function stepWorld(world, dt, actions, heldDir = 0) {
  const { state, rng } = world;
  let events = 0;
  if (state.screen !== SCREEN_PLAY) return events;
  const p = state.player;
  state.time += dt;

  for (const a of actions) {
    if (a === 1) { p.lane = Math.max(0, p.lane - 1); p.holdCooldown = 0.28; }
    else if (a === 2) { p.lane = Math.min(ROAD.lanes - 1, p.lane + 1); p.holdCooldown = 0.28; }
    else if (a === 4) state.speedMul = Math.min(PLAYER.maxSpeedMul, +(state.speedMul + 0.15).toFixed(2));
    else if (a === 8) state.speedMul = Math.max(PLAYER.minSpeedMul, +(state.speedMul - 0.15).toFixed(2));
    else if (a === 16) events |= doHonk(world);
  }
  // Tahan tombol lajur = pindah berulang tiap 0,28 dtk.
  p.holdCooldown -= dt;
  if (heldDir !== 0 && p.holdCooldown <= 0) {
    p.lane = Math.max(0, Math.min(ROAD.lanes - 1, p.lane + heldDir));
    p.holdCooldown = 0.28;
  }

  // Gerak pemain menuju pusat lajur.
  const targetX = laneCenter(p.lane);
  const dx = targetX - p.x;
  const step = PLAYER.laneMoveSpeed * dt;
  p.x += Math.abs(dx) <= step ? dx : Math.sign(dx) * step;
  p.invuln = Math.max(0, p.invuln - dt);
  p.honkCooldown = Math.max(0, p.honkCooldown - dt);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  // Kecepatan jalan mengikuti rute + pilihan pemain.
  state.scrollSpeed = scrollSpeedFor(state.route) * state.speedMul;
  const scroll = state.scrollSpeed * dt;
  state.distance += scroll;

  // Naik rute tiap ROUTE_LENGTH px.
  const route = Math.floor(state.distance / ROUTE_LENGTH) + 1;
  if (route > state.route) {
    state.route = route;
    state.bonusScore += SCORE.routeBonus;
    state.banner = { text: `RUTE ${route} — JALAN MAKIN MACET!`, t: 2.4, sub: `+${SCORE.routeBonus} bonus rute` };
    addToast(state, `Rute ${route} — kecepatan naik!`, COLORS.hudGold);
    events |= EVENT_ROUTE;
  }

  // Spawn berbasis JARAK, bukan waktu: baris-baris rintangan terpisah
  // vertikal lebih dari tinggi kendaraan, jadi selalu ada jalan lolos.
  state.spawnDist += scroll;
  if (state.spawnDist >= state.nextGap) {
    spawnRow(world);
    state.spawnDist = 0;
    state.nextGap = Math.max(300, 430 - state.route * 15) * (0.85 + rng() * 0.3);
  }
  state.powerupTimer -= dt;
  if (state.powerupTimer <= 0) {
    spawnPowerup(world);
    state.powerupTimer = 13 + rng() * 8;
  }
  state.potholeTimer -= dt;
  if (state.potholeTimer <= 0) {
    spawnPothole(world);
    state.potholeTimer = Math.max(5, 11 - state.route * 0.5) + rng() * 5;
  }

  // Kendaraan: turun mengikuti jalan, motor meliuk.
  // Jarak aman se-lajur: kendaraan yang lebih cepat di belakang pemimpin
  // yang lebih lambat menyesuaikan kecepatan pemimpin, supaya sprite
  // tidak menumpuk (fuse) di lajur yang sama. Pemimpin diproses dulu
  // (y terbesar = paling depan) supaya pengikut menempel ke posisi
  // baru pemimpin.
  const dyByVehicle = new Map();
  for (const v of state.vehicles) dyByVehicle.set(v, state.scrollSpeed * v.rel * dt);
  const orderedVehicles = [...state.vehicles].sort((a, b) => b.y - a.y);
  for (const v of orderedVehicles) {
    let dy = dyByVehicle.get(v);
    if (v.rel > 0) {
      let leader = null;
      for (const o of state.vehicles) {
        if (o === v || o.lane !== v.lane || o.rel <= 0) continue;
        if (o.y <= v.y) continue;
        if (leader === null || o.y < leader.y) leader = o;
      }
      if (leader) {
        const minGap = 28;
        const gap = (leader.y - leader.height / 2) - (v.y + v.height / 2);
        const maxDy = gap - minGap;
        // Bila sudah menempel (mis. spawn berimpitan), geser mundur
        // pelan-pelan sampai celah pulih, maks 60 px/langkah.
        if (dy > maxDy) dy = Math.max(maxDy, -60);
      }
    }
    v.y += dy;
    // Geser halus klakson menuju lajur tujuan.
    if (v.slideLane !== null && v.slideLane !== undefined) {
      const targetX = laneCenter(v.slideLane);
      const dx = targetX - v.x;
      const stepX = HONK.slidePxPerSec * dt;
      if (Math.abs(dx) <= stepX) {
        v.x = targetX;
        v.lane = v.slideLane;
        v.slideLane = null;
      } else {
        v.x += Math.sign(dx) * stepX;
      }
    }
    if (v.kind === 'motor') v.x = laneCenter(v.lane) + Math.sin(state.time * 3.2 + v.phase) * 34;
    // Near-miss: lolos di samping pemain tanpa tabrakan.
    if (!v.passed && v.y > p.y + PLAYER.height / 2) {
      v.passed = true;
      const gapX = Math.abs(v.x - p.x) - (v.width + PLAYER.width) / 2;
      if (gapX > 0 && gapX < 46) {
        state.nearMisses += 1;
        const gained = applyCombo(state, SCORE.nearMiss);
        addFloater(state, p.x, p.y - 80, `NEAR MISS +${gained}`, COLORS.hudGold);
        spawnParticles(world, p.x, p.y - 40, COLORS.hudGold, 8, 140);
        events |= EVENT_NEAR_MISS;
      }
    }
  }
  state.vehicles = state.vehicles.filter((v) => v.y < 820 && v.y > -420);

  // Pickup: turun bersama jalan; pothole menabrak seperti kendaraan.
  for (const pk of state.pickups) {
    pk.y += state.scrollSpeed * dt;
    pk.bob += dt * 4;
    // Pickup bergerak secepat jalan — lebih cepat dari kendaraan — jadi
    // bisa menyusul kendaraan di lajurnya dan menempel di sprite itu.
    // Bila menabrak kendaraan, tahan pickup tepat di belakang (atas)
    // kendaraan terdepan supaya tetap terlihat dan tetap bisa diambil
    // begitu kendaraan itu lewat.
    if (pk.kind !== 'pothole') {
      let blocker = null;
      for (const v of state.vehicles) {
        if (v.lane !== pk.lane) continue;
        const halfH = pk.kind === 'passenger' ? 42 : 22;
        if (Math.abs(v.x - pk.x) >= (v.width + 54) / 2) continue;
        if (Math.abs(v.y - pk.y) >= (v.height + halfH * 2) / 2 + 4) continue;
        if (blocker === null || v.y > blocker.y) blocker = v;
      }
      if (blocker) {
        const halfH = pk.kind === 'passenger' ? 42 : 22;
        pk.y = blocker.y - blocker.height / 2 - halfH - 6;
      }
    }
  }
  state.pickups = state.pickups.filter((pk) => pk.y < 800);

  // Tabrakan pemain vs kendaraan / lubang.
  if (p.invuln <= 0) {
    const px0 = p.x - PLAYER.width * 0.32;
    const px1 = p.x + PLAYER.width * 0.32;
    const py0 = p.y - PLAYER.height * 0.42;
    const py1 = p.y + PLAYER.height * 0.42;
    for (const v of state.vehicles) {
      if (v.y + v.height * 0.42 < py0 || v.y - v.height * 0.42 > py1) continue;
      if (v.x + v.width * 0.32 < px0 || v.x - v.width * 0.32 > px1) continue;
      events |= crash(world, v);
      break;
    }
    if (!(events & (EVENT_HIT | EVENT_OVER)) && p.invuln <= 0) {
      for (const pk of state.pickups) {
        if (pk.kind !== 'pothole' || pk.taken) continue;
        if (Math.abs(pk.x - p.x) < 78 && Math.abs(pk.y - p.y) < 62) {
          pk.taken = true;
          events |= crash(world, null);
          break;
        }
      }
    }
  }
  if (events & EVENT_OVER) return events;

  // Ambil pickup.
  for (const pk of state.pickups) {
    if (pk.taken) continue;
    const dxp = Math.abs(pk.x - p.x);
    const dyp = Math.abs(pk.y - p.y);
    if (pk.kind === 'coin' && dxp < 58 && dyp < 66) {
      pk.taken = true;
      state.coins += 1;
      const gained = applyCombo(state, SCORE.coin);
      addFloater(state, pk.x, pk.y - 24, `+${gained}`, COLORS.hudGold);
      spawnParticles(world, pk.x, pk.y, COLORS.hudGold, 8, 130);
      events |= EVENT_COIN;
    } else if (pk.kind === 'passenger' && dxp < 62 && dyp < 70) {
      pk.taken = true;
      state.passengers += 1;
      const gained = applyCombo(state, SCORE.passenger);
      addFloater(state, pk.x, pk.y - 30, `PENUMPANG +${gained}`, '#7fe7a8');
      addToast(state, 'Penumpang naik — antar sampai tujuan!', '#7fe7a8');
      spawnParticles(world, pk.x, pk.y, '#7fe7a8', 12, 160);
      events |= EVENT_PASSENGER;
    } else if (pk.kind === 'esteh' && dxp < 60 && dyp < 68) {
      pk.taken = true;
      state.shield = true;
      addFloater(state, pk.x, pk.y - 26, 'ES TEH! PERISAI AKTIF', '#7fe7ff');
      spawnParticles(world, pk.x, pk.y, '#7fe7ff', 12, 160);
      events |= EVENT_POWERUP;
    }
  }
  state.pickups = state.pickups.filter((pk) => !pk.taken);

  // Latar bergulir: gedung, pohon, awan.
  const bgScroll = scroll;
  for (const b of state.buildings) {
    b.y += bgScroll;
    if (b.y > 840) {
      b.y -= 940 + rng() * 60;
      b.height = 90 + rng() * 130;
      b.width = 96 + rng() * 60;
    }
  }
  for (const t of state.trees) {
    t.y += bgScroll;
    if (t.y > 780) t.y -= 860;
  }
  for (const c of state.clouds) {
    c.x += c.speed * dt;
    if (c.x > 1360) { c.x = -140; c.y = 30 + rng() * 130; }
  }

  // Partikel, floater, toast, banner, shake menua.
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 320 * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) { f.y -= 46 * dt; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const t of state.toasts) t.life -= dt;
  state.toasts = state.toasts.filter((t) => t.life > 0);
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  state.shake = Math.max(0, state.shake - dt);

  state.score = Math.floor(state.distance / SCORE.distancePerPoint) + state.bonusScore;
  return events;
}

/** Gulir latar saja (layar judul): waktu jalan, gedung/pohon/awan bergerak. */
export function stepAmbient(world, dt) {
  const { state, rng } = world;
  state.time += dt;
  state.scrollSpeed = SCROLL.base;
  const scroll = state.scrollSpeed * dt;
  for (const b of state.buildings) {
    b.y += scroll;
    if (b.y > 840) {
      b.y -= 940 + rng() * 60;
      b.height = 90 + rng() * 130;
      b.width = 96 + rng() * 60;
    }
  }
  for (const t of state.trees) {
    t.y += scroll;
    if (t.y > 780) t.y -= 860;
  }
  for (const c of state.clouds) {
    c.x += c.speed * dt;
    if (c.x > 1360) { c.x = -140; c.y = 30 + rng() * 130; }
  }
}

/** Skor saat ini (dipakai HUD dan layar akhir). */
export function currentScore(state) {
  return Math.floor(state.distance / SCORE.distancePerPoint) + state.bonusScore;
}
