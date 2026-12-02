// BECAK BLITZ — boot game: canvas 1280x720, loop langkah-tetap, layar
// judul/main/jeda/game over, bunyi dari event dunia, skor terbaik di
// localStorage, dan mode tangkapan layar (?shot=title|play|rush|over&seed=1)
// yang memainkan adegan lalu menandai window.__shotReady untuk CDP.
import { PLAYER, STEP, VIEW } from './config.js';
import { ACTION_HONK, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_START, createInput } from './input.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { EVENT_COIN, EVENT_HIT, EVENT_HONK, EVENT_NEAR_MISS, EVENT_OVER, EVENT_PASSENGER, EVENT_POWERUP, EVENT_ROUTE, EVENT_SHIELD, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, createWorld, currentScore, resetWorld, stepAmbient, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? '1') || 1;

const world = createWorld(seed);
const input = createInput(canvas, () => ({ x: world.state.player.x, y: PLAYER.y }));
const audio = createAudio();
let best = 0;
try {
  best = Number(localStorage.getItem('becak-blitz-best') ?? '0') || 0;
} catch { /* penyimpanan tidak tersedia: skor terbaik sesi saja */ }
world.state.best = best;

function saveBest() {
  try {
    localStorage.setItem('becak-blitz-best', String(world.state.best));
  } catch { /* abaikan */ }
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startGame() {
  resetWorld(world, (Math.random() * 1e9) | 0, world.state.best);
  world.state.screen = SCREEN_PLAY;
  audio.unlock();
  audio.startEngine();
  announce('Bermain! Pindah lajur dengan panah kiri kanan, klakson dengan spasi.');
}

function toTitle() {
  resetWorld(world, seed, world.state.best);
  world.state.screen = SCREEN_TITLE;
  audio.stopEngine();
}

function handleEvents(events) {
  if (events & EVENT_COIN) audio.coin();
  if (events & EVENT_PASSENGER) audio.passenger();
  if (events & EVENT_NEAR_MISS) audio.coin();
  if (events & EVENT_POWERUP) audio.shield();
  if (events & EVENT_ROUTE) audio.route();
  if (events & EVENT_HONK) audio.honk();
  if (events & EVENT_SHIELD) audio.shield();
  if (events & EVENT_HIT) audio.crash();
  if (events & EVENT_OVER) {
    audio.gameOver();
    audio.stopEngine();
    saveBest();
    announce(`Game over! Skor akhir ${world.state.score}. Tekan R untuk main lagi.`);
  }
  audio.setEngineSpeed(world.state.speedMul);
}

// ---- mode tangkapan layar: mainkan adegan, gambar sekali, tandai siap. ----
if (shotName) {
  audio.setMuted(true);
  const staged = stageShot(shotName, world);
  world.state.best = staged.best;
  render(ctx, world.state);
  window.__shotReady = true;
  window.__becak = { state: world.state, staged };
} else {
  // ---- mode main biasa: loop requestAnimationFrame, langkah tetap 1/60. ----
  let last = performance.now();
  let acc = 0;
  let paused = false;
  // Aksi game (lajur/kecepatan/klakson) yang dikonsumsi loop atas harus
  // sampai ke stepWorld: ditampung di sini, bukan dibuang.
  let pendingGameActions = [];
  const isGameAction = (a) => a === ACTION_HONK || a === 1 || a === 2 || a === 4 || a === 8;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const state = world.state;

    // Aksi sekali-tekan: layar dulu, baru dunia.
    const actions = input.drainQueue();
    const click = input.takeClick();
    for (const a of actions) {
      if (a === ACTION_MUTE) {
        audio.setMuted(!audio.isMuted());
        continue;
      }
      if (a === ACTION_PAUSE && (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSE)) {
        state.screen = state.screen === SCREEN_PLAY ? SCREEN_PAUSE : SCREEN_PLAY;
        paused = state.screen === SCREEN_PAUSE;
        if (paused) audio.stopEngine();
        else audio.startEngine();
        continue;
      }
      if (state.screen === SCREEN_TITLE && (a === ACTION_START || a === ACTION_HONK)) { startGame(); continue; }
      if (state.screen === SCREEN_OVER && (a === ACTION_RESTART || a === ACTION_START)) { startGame(); continue; }
      if (state.screen === SCREEN_PLAY && a === ACTION_RESTART) { startGame(); continue; }
      if (state.screen === SCREEN_PLAY && isGameAction(a)) pendingGameActions.push(a);
    }
    if (click) {
      audio.unlock();
      if (state.screen === SCREEN_TITLE) startGame();
      else if (state.screen === SCREEN_OVER) startGame();
    }

    if (state.screen === SCREEN_PLAY && !paused) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 5) {
        const gameActions = pendingGameActions;
        pendingGameActions = [];
        const events = stepWorld(world, STEP, gameActions, input.heldDirection());
        handleEvents(events);
        acc -= STEP;
        steps += 1;
        if (world.state.screen !== SCREEN_PLAY) break;
      }
      if (steps === 5) acc = 0;
    } else if (state.screen === SCREEN_TITLE) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 5) {
        stepAmbient(world, STEP);
        acc -= STEP;
        steps += 1;
      }
      if (steps === 5) acc = 0;
    }

    render(ctx, world.state);
    requestAnimationFrame(frame);
  }

  // Untuk play-test otomatis: keadaan + pemicu layar.
  window.__becak = {
    get state() { return world.state; },
    start: startGame,
    toTitle,
    score: () => currentScore(world.state),
  };
  requestAnimationFrame(frame);
}
