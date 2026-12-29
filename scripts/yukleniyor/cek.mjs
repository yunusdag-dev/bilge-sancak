/**
 * Yükleniyor ekranının döngüsünü ve hareketsiz hâlini üretir. Önce geliştirme sunucusu açık olmalı (npm run dev -- --port 5199).
 * node scripts/yukleniyor/cek.mjs → src/studio/yukleniyor.mp4, public/menu/yukleniyor.webp (yanları menünün salon-yan.webp'i)
 * baykus.webp: retus.js'in özgün resimden (yazılar silindi, piyonlar altı devletin yerinde) ürettiği hâl.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const FPS = 30;
const SURE = 12;
const tmp = mkdtempSync(path.join(tmpdir(), 'yukleniyor-'));
const port = 9690;
const EDGE = process.env.TARAYICI ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const tarayici = spawn(EDGE, ['--headless=new', '--no-first-run', '--ignore-gpu-blocklist', '--use-angle=d3d11', `--user-data-dir=${tmp}/profil`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await bekle(200); } }
const sayfa = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(sayfa.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let n = 0;
const bekleyen = new Map();
ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id) bekleyen.get(d.id)?.(d); else if (d.method === 'Runtime.exceptionThrown') console.log('HATA', JSON.stringify(d.params).slice(0, 600)); };
const gonder = (method, params = {}) => new Promise((r) => { const id = ++n; bekleyen.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const calis = async (q) => (await gonder('Runtime.evaluate', { expression: q, awaitPromise: true, returnByValue: true })).result.result.value;
await gonder('Runtime.enable');
await gonder('Page.enable');
await gonder('Page.navigate', { url: `http://localhost:5199/scripts/yukleniyor/index.html` });
for (let i = 0; i < 120 && !(await calis('!!window.hazir')); i++) await bekle(250);
const al = async (i) => Buffer.from((await calis(`kare(${i},${FPS}),document.getElementById('c').toDataURL('image/jpeg',.97)`)).split(',')[1], 'base64');
const ilk = path.join(tmp, 'ilk.jpg');
writeFileSync(ilk, await al(0));
spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', ilk, '-c:v', 'libwebp', '-quality', '86', 'public/menu/yukleniyor.webp']);
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-maxrate', '9M', '-bufsize', '12M', '-profile:v', 'high', '-level', '4.0', '-refs', '4', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', 'src/studio/yukleniyor.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let i = 0; i < SURE * FPS; i++) if (!ff.stdin.write(await al(i))) await new Promise((r) => ff.stdin.once('drain', r));
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
tarayici.kill();
process.exit(0);
