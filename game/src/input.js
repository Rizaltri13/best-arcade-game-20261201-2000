// BECAK BLITZ — masukan keyboard + mouse.
// Keyboard: panah/WASD pindah lajur & atur kecepatan, Spasi klakson,
// Enter mulai, R ulang, P jeda, M bisu. Mouse: klik kiri/kanan layar
// pindah lajur, klik becak (atau tombol klakson) membunyikan klakson.
// Semua aksi sekali-tekan masuk antrean agar tidak hilang di antara frame.
export const ACTION_LEFT = 1;
export const ACTION_RIGHT = 2;
export const ACTION_FASTER = 4;
export const ACTION_SLOWER = 8;
export const ACTION_HONK = 16;
export const ACTION_START = 32;
export const ACTION_RESTART = 64;
export const ACTION_PAUSE = 128;
export const ACTION_MUTE = 256;

export function createInput(canvas, getPlayerPos) {
  const held = new Set();
  const queue = [];
  let clickPos = null;

  function push(action) {
    queue.push(action);
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const k = event.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { push(ACTION_LEFT); held.add('left'); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { push(ACTION_RIGHT); held.add('right'); }
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') { push(ACTION_FASTER); held.add('up'); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { push(ACTION_SLOWER); held.add('down'); }
    else if (k === ' ') { push(ACTION_HONK); event.preventDefault(); }
    else if (k === 'Enter') push(ACTION_START);
    else if (k === 'r' || k === 'R') push(ACTION_RESTART);
    else if (k === 'p' || k === 'P') push(ACTION_PAUSE);
    else if (k === 'm' || k === 'M') push(ACTION_MUTE);
    if (k.startsWith('Arrow')) event.preventDefault();
  }

  function onKeyUp(event) {
    const k = event.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') held.delete('left');
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') held.delete('right');
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') held.delete('up');
    else if (k === 'ArrowDown' || k === 's' || k === 'S') held.delete('down');
  }

  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    clickPos = { x, y };
    // Klik tepat di becak = klakson (didahulukan atas pindah lajur).
    const p = typeof getPlayerPos === 'function' ? getPlayerPos() : null;
    if (p && Math.abs(x - p.x) < 58 && Math.abs(y - p.y) < 62) {
      push(ACTION_HONK);
      return;
    }
    // Klik di separuh kiri/kanan jalan = pindah lajur; klik dekat becak = klakson.
    if (y > 480 && x > 300 && x < 980) {
      if (x < 640) push(ACTION_LEFT);
      else push(ACTION_RIGHT);
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Aksi sekali-tekan sejak pemanggilan terakhir (dikonsumsi). */
    drainQueue() {
      const out = queue.splice(0, queue.length);
      return out;
    },
    /** Arah lajur yang sedang ditahan (-1 kiri, +1 kanan, 0 diam). */
    heldDirection() {
      if (held.has('left') && !held.has('right')) return -1;
      if (held.has('right') && !held.has('left')) return 1;
      return 0;
    },
    /** Posisi klik terakhir (atau null); dikonsumsi saat dibaca. */
    takeClick() {
      const c = clickPos;
      clickPos = null;
      return c;
    },
  };
}
