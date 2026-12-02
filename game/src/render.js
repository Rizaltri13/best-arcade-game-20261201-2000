// BECAK BLITZ — menggambar semuanya di satu canvas 1280x720: langit senja
// Jakarta, jalan empat lajur yang bergulir, gedung, pohon, kendaraan,
// becak pemain, pickup, partikel, HUD, dan layar judul/jeda/game over.
// Semua gambar digambar dari bentuk (vector), tanpa aset luar.
// Goyang layar memakai sinus dari waktu game (deterministik) supaya
// tangkapan layar dari seed yang sama selalu byte-identik.
import { COLORS, PLAYER, ROAD, VIEW, laneCenter } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function drawSky(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, COLORS.skyTop);
  g.addColorStop(0.55, COLORS.skyMid);
  g.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, 300);
  // Matahari senja.
  circle(ctx, 1060, 120, 46);
  ctx.fillStyle = COLORS.sun;
  ctx.fill();
  circle(ctx, 1060, 120, 62);
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Awan.
  ctx.fillStyle = 'rgba(255, 220, 235, 0.85)';
  for (const c of state.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52 * c.scale, 16 * c.scale, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 34 * c.scale, c.y + 4, 36 * c.scale, 13 * c.scale, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 34 * c.scale, c.y + 5, 30 * c.scale, 12 * c.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Siluet kota: gedung jauh + tugu obelisk ala Monas di tengah kiri.
  ctx.fillStyle = COLORS.buildingFar;
  const far = [[60, 210, 90, 90], [170, 180, 70, 120], [1030, 200, 80, 100], [1130, 170, 66, 130], [1210, 215, 60, 85]];
  for (const [x, y, w, h] of far) ctx.fillRect(x, y, w, 300 - y + 0);
  // Tugu: tiang + lidah api emas.
  ctx.fillRect(246, 150, 14, 150);
  ctx.beginPath();
  ctx.moveTo(238, 150);
  ctx.lineTo(268, 150);
  ctx.lineTo(253, 118);
  ctx.closePath();
  ctx.fillStyle = '#ffd76a';
  ctx.fill();
  ctx.fillStyle = COLORS.buildingFar;
  ctx.fillRect(238, 296, 30, 6);
}

function drawSidewalk(ctx, state) {
  // Trotoar kiri & kanan dengan garis bata.
  ctx.fillStyle = COLORS.sidewalk;
  ctx.fillRect(ROAD.left - ROAD.sidewalk - 150, 280, 150, 440);
  ctx.fillRect(ROAD.right + ROAD.sidewalk, 280, 150, 440);
  ctx.fillStyle = COLORS.sidewalkEdge;
  ctx.fillRect(ROAD.left - ROAD.sidewalk, 280, ROAD.sidewalk, 440);
  ctx.fillRect(ROAD.right, 280, ROAD.sidewalk, 440);
  // Gedung di belakang trotoar.
  for (const b of state.buildings) {
    const x = b.side === 0 ? ROAD.left - ROAD.sidewalk - 150 + (b.seed % 40) : ROAD.right + ROAD.sidewalk + 10 + (b.seed % 30);
    const y = b.y - b.height;
    if (y > 740 || y + b.height < 270) continue;
    ctx.fillStyle = b.color;
    ctx.fillRect(x, y, b.width, b.height);
    ctx.fillStyle = 'rgba(255, 215, 106, 0.85)';
    if (b.lit) {
      const cols = Math.max(2, Math.floor(b.width / 30));
      const rows = Math.max(2, Math.floor(b.height / 34));
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if ((b.seed + r * 7 + c * 3) % 3 === 0) ctx.fillRect(x + 8 + c * 26, y + 10 + r * 30, 12, 16);
        }
      }
    }
    // Atap warung: garis awning di gedung paling dekat jalan.
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(x, y + b.height - 8, b.width, 8);
  }
  // Pohon palem di tepi trotoar — hanya bila pangkalnya sudah di atas
  // trotoar (y >= 280); pohon yang masih di atas tepi jalan tidak
  // digambar supaya tidak melayang di langit dengan batang terputus.
  for (const t of state.trees) {
    if (t.y < 280) continue;
    const x = t.side === 0 ? ROAD.left - 52 : ROAD.right + 52;
    const sway = Math.sin(state.time * 1.4 + t.sway) * 5;
    ctx.strokeStyle = '#6e4a2f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x, t.y + 26);
    ctx.quadraticCurveTo(x + sway, t.y - 6, x + sway * 1.6, t.y - 34);
    ctx.stroke();
    ctx.fillStyle = COLORS.grass;
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      ctx.beginPath();
      ctx.ellipse(x + sway * 1.6 + Math.cos(a) * 26, t.y - 34 + Math.sin(a) * 14, 26, 8, a, 0, Math.PI * 2);
      ctx.fill();
    }
    circle(ctx, x + sway * 1.6, t.y - 30, 7);
    ctx.fillStyle = '#8a5a2b';
    ctx.fill();
  }
}

function drawRoad(ctx, state) {
  ctx.fillStyle = COLORS.road;
  ctx.fillRect(ROAD.left, 280, ROAD.right - ROAD.left, 440);
  // Garis tepi kuning.
  ctx.fillStyle = COLORS.roadEdge;
  ctx.fillRect(ROAD.left + 4, 280, 5, 440);
  ctx.fillRect(ROAD.right - 9, 280, 5, 440);
  // Garis lajur putus-putus bergulir.
  ctx.fillStyle = COLORS.laneDash;
  const offset = state.distance % 64;
  for (let l = 1; l < ROAD.lanes; l += 1) {
    const x = ROAD.left + l * ROAD.laneWidth;
    for (let y = 280 - 64 + offset; y < 720; y += 64) {
      ctx.fillRect(x - 3, y, 6, 34);
    }
  }
}

function drawCar(ctx, v) {
  const x = v.x - v.width / 2;
  const y = v.y - v.height / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, x + 4, y + 8, v.width, v.height, 16);
  ctx.fill();
  ctx.fillStyle = v.color;
  rr(ctx, x, y, v.width, v.height, 16);
  ctx.fill();
  // Kaca depan + atap.
  ctx.fillStyle = '#bfe8ff';
  rr(ctx, x + 10, y + 22, v.width - 20, 30, 8);
  ctx.fill();
  rr(ctx, x + 10, y + v.height - 58, v.width - 20, 26, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x + 6, y + 60, v.width - 12, 8);
  // Lampu.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(x + 10, y + v.height - 8, 18, 6);
  ctx.fillRect(x + v.width - 28, y + v.height - 8, 18, 6);
  // Roda.
  ctx.fillStyle = '#14141a';
  for (const [wx, wy] of [[x - 4, y + 26], [x + v.width - 12, y + 26], [x - 4, y + v.height - 40], [x + v.width - 12, y + v.height - 40]]) {
    rr(ctx, wx, wy, 16, 26, 5);
    ctx.fill();
  }
}

function drawBus(ctx, v) {
  const x = v.x - v.width / 2;
  const y = v.y - v.height / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, x + 4, y + 8, v.width, v.height, 12);
  ctx.fill();
  ctx.fillStyle = v.color;
  rr(ctx, x, y, v.width, v.height, 12);
  ctx.fill();
  ctx.fillStyle = '#bfe8ff';
  for (let i = 0; i < 4; i += 1) ctx.fillRect(x + 10, y + 20 + i * 46, v.width - 20, 26);
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TRANSJAKARTA', v.x, y + v.height - 12);
  ctx.fillStyle = '#14141a';
  for (const [wx, wy] of [[x - 4, y + 30], [x + v.width - 12, y + 30], [x - 4, y + v.height - 46], [x + v.width - 12, y + v.height - 46]]) {
    rr(ctx, wx, wy, 16, 26, 5);
    ctx.fill();
  }
}

function drawMotor(ctx, v) {
  const x = v.x;
  const y = v.y;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 8, 26, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pengendara: helm + badan.
  circle(ctx, x, y - 18, 15);
  ctx.fillStyle = '#ff5a5a';
  ctx.fill();
  ctx.fillStyle = v.color;
  rr(ctx, x - 16, y - 8, 32, 40, 12);
  ctx.fill();
  // Motor.
  ctx.fillStyle = '#22222a';
  rr(ctx, x - 10, y + 22, 20, 34, 8);
  ctx.fill();
  circle(ctx, x, y + 40, 9);
  ctx.fillStyle = '#14141a';
  ctx.fill();
  circle(ctx, x, y - 46, 4);
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();
}

function drawPothole(ctx, v) {
  ctx.fillStyle = '#211f28';
  ctx.beginPath();
  ctx.ellipse(v.x, v.y, v.width / 2, v.height / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#55505f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(v.x - 40, v.y - 6);
  ctx.lineTo(v.x - 12, v.y + 4);
  ctx.lineTo(v.x + 8, v.y - 8);
  ctx.lineTo(v.x + 38, v.y + 6);
  ctx.stroke();
  ctx.fillStyle = '#ff5a5a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('! LUBANG !', v.x, v.y - v.height / 2 - 8);
}

function drawVehicle(ctx, v) {
  if (v.kind === 'car') drawCar(ctx, v);
  else if (v.kind === 'bus') drawBus(ctx, v);
  else if (v.kind === 'motor') drawMotor(ctx, v);
}

function drawCoin(ctx, pk) {
  const bob = Math.sin(pk.bob) * 3;
  circle(ctx, pk.x, pk.y + bob, 20);
  ctx.fillStyle = '#f7b731';
  ctx.fill();
  circle(ctx, pk.x, pk.y + bob, 20);
  ctx.strokeStyle = '#d68910';
  ctx.lineWidth = 3;
  ctx.stroke();
  circle(ctx, pk.x, pk.y + bob, 13);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8a5a00';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Rp', pk.x, pk.y + bob + 5);
}

function drawPassenger(ctx, pk) {
  const bob = Math.sin(pk.bob * 2) * 2;
  // Orang melambai + koper.
  ctx.fillStyle = '#2c2a33';
  ctx.fillRect(pk.x + 18, pk.y + 18 + bob, 20, 16);
  ctx.fillStyle = '#7fe7a8';
  circle(ctx, pk.x, pk.y - 22 + bob, 13);
  ctx.fill();
  rr(ctx, pk.x - 13, pk.y - 10 + bob, 26, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  rr(ctx, pk.x - 26, pk.y + 20 + bob, 12, 22, 4);
  ctx.fill();
  // Lengan melambai.
  ctx.strokeStyle = '#7fe7a8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(pk.x + 10, pk.y - 4 + bob);
  ctx.lineTo(pk.x + 30, pk.y - 26 + bob + Math.sin(pk.bob * 3) * 6);
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TAXI? BECAK!', pk.x, pk.y - 42 + bob);
}

function drawEsTeh(ctx, pk) {
  const bob = Math.sin(pk.bob) * 3;
  ctx.fillStyle = 'rgba(127, 231, 255, 0.25)';
  circle(ctx, pk.x, pk.y + bob, 30);
  ctx.fill();
  // Gelas es teh.
  ctx.fillStyle = '#c0392b';
  rr(ctx, pk.x - 12, pk.y - 14 + bob, 24, 30, 4);
  ctx.fill();
  ctx.fillStyle = '#f5d76e';
  ctx.fillRect(pk.x - 12, pk.y - 14 + bob, 24, 8);
  ctx.strokeStyle = '#fff7e0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pk.x + 4, pk.y - 12 + bob);
  ctx.lineTo(pk.x + 12, pk.y - 30 + bob);
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ES TEH', pk.x, pk.y + 34 + bob);
}

function drawBecak(ctx, state) {
  const p = state.player;
  const x = p.x;
  const y = p.y;
  const blink = p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.35;
  // Bayangan.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 52, 52, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Roda belakang kiri/kanan + roda depan.
  ctx.fillStyle = '#14141a';
  circle(ctx, x - 30, y + 38, 15);
  ctx.fill();
  circle(ctx, x + 30, y + 38, 15);
  ctx.fill();
  circle(ctx, x, y - 46, 11);
  ctx.fill();
  ctx.fillStyle = '#888';
  circle(ctx, x - 30, y + 38, 6);
  ctx.fill();
  circle(ctx, x + 30, y + 38, 6);
  ctx.fill();
  // Bak penumpang merah + kanopi kuning.
  ctx.fillStyle = COLORS.becakBody;
  rr(ctx, x - 34, y - 6, 68, 40, 10);
  ctx.fill();
  ctx.fillStyle = COLORS.becakCanopy;
  ctx.beginPath();
  ctx.moveTo(x - 38, y - 4);
  ctx.quadraticCurveTo(x, y - 52, x + 38, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d68910';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 38, y - 4);
  ctx.quadraticCurveTo(x, y - 52, x + 38, y - 4);
  ctx.stroke();
  // Pengemudi mengayuh.
  const pedal = Math.sin(state.time * 10) * 8;
  ctx.strokeStyle = '#2c2a33';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x, y - 30);
  ctx.lineTo(x - 8, y - 2);
  ctx.lineTo(x - 8 + pedal * 0.4, y + 22);
  ctx.moveTo(x, y - 30);
  ctx.lineTo(x + 10, y - 2);
  ctx.lineTo(x + 10 - pedal * 0.4, y + 22);
  ctx.stroke();
  circle(ctx, x + 2, y - 42, 12);
  ctx.fillStyle = '#f1c40f';
  ctx.fill();
  // Helm.
  ctx.fillStyle = '#3498db';
  ctx.beginPath();
  ctx.arc(x + 2, y - 44, 12, Math.PI, 0);
  ctx.fill();
  // Perisai es teh.
  if (state.shield) {
    circle(ctx, x, y - 4, 58);
    ctx.strokeStyle = 'rgba(127, 231, 255, 0.8)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Klakson: gelembung "TOT!".
  if (p.honkCooldown > HONK_COOLDOWN_SHOW) {
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOT! TOT!', x + 64, y - 56);
  }
}

// Ambang tampil gelembung klakson (sisa cooldown di atas ini).
const HONK_COOLDOWN_SHOW = 0.9;

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    circle(ctx, pt.x, pt.y, pt.size);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    // Tetap terbaca sampai hilang: alpha minimum + outline gelap.
    ctx.globalAlpha = Math.max(0.45, Math.min(1, f.life));
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 12, 40, 0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state) {
  ctx.fillStyle = COLORS.hudPanel;
  rr(ctx, 12, 10, 1256, 58, 12);
  ctx.fill();
  // Nyawa (kiri): hati.
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudText;
  ctx.fillText('NYAWA', 28, 30);
  for (let i = 0; i < PLAYER.startLives; i += 1) {
    const hx = 100 + i * 34;
    const hy = 40;
    ctx.fillStyle = i < state.lives ? '#ff5a5a' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 6);
    ctx.bezierCurveTo(hx - 11, hy - 6, hx - 20, hy + 4, hx, hy + 14);
    ctx.bezierCurveTo(hx + 20, hy + 4, hx + 11, hy - 6, hx, hy + 6);
    ctx.fill();
  }
  if (state.shield) {
    ctx.fillStyle = '#7fe7ff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('🛡 ES TEH', 210, 46);
  }
  // Skor (tengah atas).
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudGold;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(String(state.score).padStart(6, '0'), 640, 46);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('SKOR', 640, 22);
  // Rute + jarak (kanan).
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`RUTE ${state.route}`, 1252, 36);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#cbb8e8';
  ctx.fillText(`${Math.floor(state.distance)} m  •  ${state.coins} koin  •  ${state.passengers} penumpang`, 1252, 58);
  // Pengali kombo.
  if (state.combo > 1) {
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudGold;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`KOMBO x${state.combo}`, 640, 96);
    ctx.fillStyle = 'rgba(255,215,106,0.4)';
    ctx.fillRect(590, 104, 100 * (state.comboTimer / 4), 6);
  }
  // Kecepatan + klakson (kiri bawah) + skor terbaik.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,247,224,0.85)';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`KECEPATAN ${Math.round(state.speedMul * 100)}%  •  SPASI = KLAKSON${state.player.honkCooldown > 0 ? ' (isi ulang…)' : ''}${state.best > 0 ? `  •  TERBAIK ${state.best}` : ''}`, 24, 700);
  ctx.fillStyle = 'rgba(255,247,224,0.85)';
  ctx.textAlign = 'right';
  ctx.fillText('P jeda  •  M bisu  •  R ulang', 1256, 700);
  // Banner rute (hanya saat main; di layar akhir panel menutupinya).
  if (state.banner && state.screen === SCREEN_PLAY) {
    ctx.globalAlpha = Math.min(1, state.banner.t);
    ctx.fillStyle = 'rgba(20, 12, 40, 0.8)';
    rr(ctx, 390, 130, 500, 74, 12);
    ctx.fill();
    ctx.fillStyle = COLORS.hudGold;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.banner.text, 640, 164);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(state.banner.sub, 640, 190);
    ctx.globalAlpha = 1;
  }
  // Toast di bawah HUD — hanya saat main; di layar akhir toast tidak
  // boleh menembus panel game over.
  if (state.screen === SCREEN_PLAY) {
    ctx.textAlign = 'center';
    let ty = 120;
    for (const t of state.toasts) {
      ctx.globalAlpha = Math.max(0.5, Math.min(1, t.life));
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 640, ty);
      ty += 24;
    }
    ctx.globalAlpha = 1;
  }
}

function panel(ctx, x, y, w, h) {
  // Panel praktis buram supaya isi dunia di belakangnya (toast, floater,
  // koin) tidak menembus dan menumpuk teks panel.
  ctx.fillStyle = 'rgba(20, 12, 40, 0.97)';
  rr(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.7)';
  ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, 18);
  ctx.stroke();
}

function drawTitle(ctx, state) {
  panel(ctx, 290, 130, 700, 460);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudGold;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('BECAK BLITZ', 640, 210);
  ctx.fillStyle = '#ff9a3d';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('— Antar Penumpang Jakarta —', 640, 250);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Kayuh becakmu menembus macet ibu kota. Jemput penumpang,', 640, 300);
  ctx.fillText('kumpulkan koin, dan jangan sampai ditabrak mobil atau bus!', 640, 326);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = '#7fe7a8';
  ctx.fillText('← → / A D : pindah lajur      ↑ ↓ : kecepatan', 640, 372);
  ctx.fillText('SPASI : klakson (usir kendaraan di depanmu)', 640, 398);
  ctx.fillText('Klik kiri/kanan jalan : pindah lajur   •   Klik becak : klakson', 640, 424);
  ctx.fillStyle = COLORS.hudGold;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Near-miss +25  •  Koin +10  •  Penumpang +50  •  Es Teh = perisai', 640, 462);
  if (state.best > 0) {
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`Skor terbaik: ${state.best}`, 640, 500);
  }
  ctx.fillStyle = '#fff7e0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const blink = Math.floor(state.time * 2 + 0.5) % 2 === 0; // +0.5: fase nyala di detik bulat (tangkapan layar)
  if (blink) ctx.fillText('Tekan ENTER atau klik untuk mulai', 640, 552);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(20, 12, 40, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 440, 280, 400, 160);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('JEDA', 640, 348);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Tekan P untuk lanjut', 640, 390);
}

function drawOver(ctx, state) {
  panel(ctx, 330, 120, 620, 480);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a5a';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('GAME OVER', 640, 196);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Becakmu mogok di tengah macet!', 640, 234);
  ctx.fillStyle = COLORS.hudGold;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('SKOR AKHIR', 640, 282);
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(String(state.score), 640, 348);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`Rute dicapai: ${state.route}   •   Jarak: ${Math.floor(state.distance)} m`, 640, 392);
  ctx.fillText(`Koin: ${state.coins}   •   Penumpang: ${state.passengers}   •   Near-miss: ${state.nearMisses}`, 640, 420);
  ctx.fillText(`Tabrakan: ${state.stats.crashes}   •   Klakson: ${state.honks}`, 640, 448);
  ctx.fillStyle = state.score >= state.best && state.score > 0 ? COLORS.hudGold : COLORS.hudText;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(state.score >= state.best && state.score > 0 ? `★ REKOR BARU! Skor terbaik: ${state.best} ★` : `Skor terbaik: ${state.best}`, 640, 486);
  const blink = Math.floor(state.time * 2 + 0.5) % 2 === 0; // +0.5: fase nyala di detik bulat (tangkapan layar)
  if (blink) {
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Tekan R atau klik untuk main lagi', 640, 556);
  }
}

/** Pickup (bukan lubang) yang masih menempel di kendaraan — jangan digambar. */
function pickupBlockedByVehicle(state, pk) {
  for (const v of state.vehicles) {
    if (Math.abs(v.x - pk.x) < (v.width + 54) / 2 && Math.abs(v.y - pk.y) < (v.height + 84) / 2 + 4) return true;
  }
  return false;
}

/** Gambar satu frame penuh dari state dunia. */
export function render(ctx, state) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  const shakeAmp = state.shake * 9;
  const sx = Math.sin(state.time * 47.3) * shakeAmp;
  const sy = Math.cos(state.time * 39.7) * shakeAmp;
  ctx.save();
  ctx.translate(sx, sy);
  drawSky(ctx, state);
  drawSidewalk(ctx, state);
  drawRoad(ctx, state);
  // Isi jalan (pickup + kendaraan) digambar terpotong di wilayah jalan
  // saja (y >= 280): tidak ada kendaraan/koin yang melayang di langit
  // di atas ujung jalan.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 280, VIEW.width, 440);
  ctx.clip();
  // Pickup di bawah kendaraan, becak di atas semuanya.
  for (const pk of state.pickups) {
    if (pk.kind !== 'pothole' && pickupBlockedByVehicle(state, pk)) continue;
    if (pk.kind === 'coin') drawCoin(ctx, pk);
    else if (pk.kind === 'passenger') drawPassenger(ctx, pk);
    else if (pk.kind === 'esteh') drawEsTeh(ctx, pk);
    else if (pk.kind === 'pothole') drawPothole(ctx, pk);
  }
  for (const v of state.vehicles) drawVehicle(ctx, v);
  ctx.restore();
  if (state.screen !== SCREEN_TITLE) drawBecak(ctx, state);
  drawParticles(ctx, state);
  // Floater hanya saat main: di layar judul/game over floater tidak boleh
  // menembus panel.
  if (state.screen === SCREEN_PLAY) drawFloaters(ctx, state);
  ctx.restore();
  if (state.screen !== SCREEN_TITLE) drawHud(ctx, state);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state);
  else if (state.screen === SCREEN_PAUSE) drawPause(ctx);
  else if (state.screen === SCREEN_OVER) drawOver(ctx, state);
}
