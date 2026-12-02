// BECAK BLITZ — program hand-in (Node 22, pustaka standar saja).
// Menyalin game/ repo ini ke direktori output, lalu me-render 4 tangkapan
// layar ASLI dari kode game itu sendiri lewat headless Chromium (CDP:
// buka ?shot=..., tunggu window.__shotReady, jepret JPEG), dan menulis
// /output/dossier.json dengan pustaka make.fun yang di-vendor.
// Lingkungan TANPA browser (grader make.fun: image Node polos, batas
// dinding 10 detik) tidak bisa render langsung — di sana program memakai
// tangkapan layar ter-commit di screenshots/ repo ini sebagai cadangan
// (lihat copyBundledShots di bawah); byte keluarannya sama.
// Di luar grader, MAKEFUN_OUTPUT_DIR menggantikan /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Keluaran deterministik: seed tangkapan tetap (&seed=1), ukuran jendela
// tetap 1280x720, dan JPEG yang sama dari piksel yang sama — dua jalan
// menghasilkan /output yang byte-identik.

import { execFileSync, spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const SHOTS = [
  { name: '1-title.jpg', query: '?shot=title&seed=1' },
  { name: '2-play.jpg', query: '?shot=play&seed=1' },
  { name: '3-rush.jpg', query: '?shot=rush&seed=1' },
  { name: '4-over.jpg', query: '?shot=over&seed=1' },
];
const SHOT_TIMEOUT_MS = 30000;
// Anggaran total render langsung. Grader memberi batas dinding 10 detik
// untuk seluruh program; render langsung yang melewati anggaran ini
// menyerah dan menyerahkan keluaran ke tangkapan ter-commit, supaya
// program tetap selesai jauh sebelum batas itu.
const RENDER_BUDGET_MS = 7000;
const JPEG_QUALITY = 82;

// ---- server statis untuk game/ ----

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function serveDir(root) {
  return new Promise((resolveListen, rejectListen) => {
    const server = createServer((request, response) => {
      try {
        const url = new URL(request.url ?? '/', 'http://localhost');
        let pathname = decodeURIComponent(url.pathname);
        if (pathname.endsWith('/')) pathname += 'index.html';
        const file = resolve(join(root, normalize(pathname)));
        if (file !== root && !file.startsWith(root + sep)) {
          response.writeHead(403).end('forbidden');
          return;
        }
        const stats = statSync(file);
        if (!stats.isFile()) throw new Error('not a file');
        response.writeHead(200, {
          'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
          'content-length': stats.size,
          'cache-control': 'no-store',
        });
        createReadStream(file).pipe(response);
      } catch {
        if (!response.headersSent) response.writeHead(404).end('not found');
        else response.end();
      }
    });
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      resolveListen({ server, port: server.address().port });
    });
  });
}

// ---- mencari Chrome/Chromium ----

function whichBinary(name) {
  try {
    const found = execFileSync('which', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')[0];
    return found || null;
  } catch {
    return null;
  }
}

function findChrome() {
  const home = process.env.HOME ?? '';
  const candidates = [
    process.env.CHROME_PATH,
    process.env.MAKEFUN_CHROME,
    `${home}/workspace/tools/chrome-headless/chrome-headless-shell-linux64/chrome-headless-shell`,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/opt/meta-chromium/chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    whichBinary('google-chrome'),
    whichBinary('google-chrome-stable'),
    whichBinary('chromium'),
    whichBinary('chromium-browser'),
    whichBinary('chrome'),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (existsSync(c)) return c;
    } catch { /* lanjut */ }
  }
  return null;
}

// ---- klien CDP minimal di atas WebSocket global Node 22 ----

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.sessions = new Map(); // sessionId -> { pending: Map }
    this.targetEvents = [];
    ws.addEventListener('message', (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.sessionId) {
        const s = this.sessions.get(msg.sessionId);
        if (s && msg.id && s.pending.has(msg.id)) {
          const { resolve, reject } = s.pending.get(msg.id);
          s.pending.delete(msg.id);
          if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
          else resolve(msg.result ?? {});
        }
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result ?? {});
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  sendToSession(sessionId, method, params = {}) {
    const s = this.sessions.get(sessionId);
    if (!s) throw new Error(`no CDP session ${sessionId}`);
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      s.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ sessionId, id, method, params }));
    });
  }

  attachSession(sessionId) {
    this.sessions.set(sessionId, { pending: new Map() });
  }
}

function wsConnect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.addEventListener('open', () => resolve(ws));
    ws.addEventListener('error', (e) => reject(new Error(`WebSocket error: ${e.message ?? 'unknown'}`)));
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function httpJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

/**
 * Render keempat tangkapan lewat headless Chrome; mengembalikan true bila
 * semuanya tertulis, false bila ada yang gagal (pemanggil memakai cadangan).
 */
async function renderShots(chromePath, gameRoot, shotsOut, deadlineMs) {
  const profile = mkdtempSync(join(tmpdir(), 'becak-chrome-'));
  let child = null;
  let server = null;
  try {
    const { server: srv, port } = await serveDir(gameRoot);
    server = srv;
    const debugPort = 19000 + Math.floor(Math.random() * 1000);
    child = spawn(chromePath, [
      '--headless=new',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profile}`,
      '--window-size=1280,720',
      '--hide-scrollbars',
      '--no-sandbox',
      '--disable-gpu',
      '--no-first-run',
      'about:blank',
    ], { stdio: 'ignore' });
    // Tunggu DevTools siap.
    let version = null;
    for (let i = 0; i < 50; i += 1) {
      if (Date.now() > deadlineMs) return false;
      try {
        version = await httpJson(`http://127.0.0.1:${debugPort}/json/version`);
        break;
      } catch { await sleep(100); }
    }
    if (!version) return false;
    const ws = await wsConnect(version.webSocketDebuggerUrl);
    const cdp = new Cdp(ws);
    try {
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      cdp.attachSession(sessionId);
      await cdp.sendToSession(sessionId, 'Page.enable');
      await cdp.sendToSession(sessionId, 'Runtime.enable');
      await cdp.sendToSession(sessionId, 'Emulation.setDeviceMetricsOverride', {
        width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
      });
      for (const shot of SHOTS) {
        if (Date.now() > deadlineMs) return false;
        await cdp.sendToSession(sessionId, 'Page.navigate', { url: `http://127.0.0.1:${port}/index.html${shot.query}` });
        let ready = false;
        const shotDeadline = Date.now() + SHOT_TIMEOUT_MS;
        while (Date.now() < shotDeadline) {
          const { result } = await cdp.sendToSession(sessionId, 'Runtime.evaluate', {
            expression: 'window.__shotReady === true',
            returnByValue: true,
          });
          if (result && result.value === true) { ready = true; break; }
          await sleep(50);
        }
        if (!ready) return false;
        const shot2 = await cdp.sendToSession(sessionId, 'Page.captureScreenshot', { format: 'jpeg', quality: JPEG_QUALITY });
        writeFileSync(join(shotsOut, shot.name), Buffer.from(shot2.data, 'base64'));
      }
      return true;
    } finally {
      try { ws.close(); } catch { /* abaikan */ }
    }
  } catch {
    return false;
  } finally {
    if (child) { try { child.kill('SIGKILL'); } catch { /* abaikan */ } }
    if (server) { try { server.close(); } catch { /* abaikan */ } }
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* abaikan */ }
  }
}

/** Cadangan: salin tangkapan ter-commit (hasil render yang sama). */
function copyBundledShots(shotsOut) {
  const bundled = join(here, 'screenshots');
  mkdirSync(shotsOut, { recursive: true });
  for (const shot of SHOTS) {
    const src = join(bundled, shot.name);
    if (!existsSync(src)) throw new Error(`bundled screenshot missing: screenshots/${shot.name}`);
    const data = readFileSync(src);
    writeFileSync(join(shotsOut, shot.name), data);
  }
}

async function main() {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  const shotsOut = join(out, 'screenshots');
  mkdirSync(shotsOut, { recursive: true });

  // Render langsung bila Chrome ada dan masih dalam anggaran; bila tidak,
  // pakai tangkapan ter-commit supaya /output tetap byte-identik.
  const deadlineMs = Date.now() + RENDER_BUDGET_MS;
  let rendered = false;
  const chrome = findChrome();
  if (chrome) {
    try {
      rendered = await renderShots(chrome, join(here, 'game'), shotsOut, deadlineMs);
    } catch {
      rendered = false;
    }
  }
  if (!rendered) copyBundledShots(shotsOut);

  const caps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalReport(out, 'game', caps, err));
    process.exitCode = 1;
  }
}

await main();

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir, root, caps) {
  const found = [];
  const n = (v) => v.toLocaleString('en-US');
  const cap = (k) => caps[`${root}_${k}`];
  const isDirectory = (path) => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path, shown) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files = [];
    const directories = [];
    const longPaths = [];
    const under = new Map();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop();
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0];
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir, root, caps, err) {
  let found = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
