/**
 * Sancakları üretir. Önce geliştirme sunucusu açık olmalı (npm run dev -- --port 5199), sonra: node scripts/sancaklar/cek.mjs [onizle]
 * Bir devlet ~30 sn sürer; DEVLET=ottoman,russia ve KAPI=9692 ile parça parça, aynı anda çalıştırılabilir. YALNIZ_GONDER=1 dalga karelerini atlar.
 *   public/duel/bez-<devlet>[-ters].webp  48 karelik dalgalanma (8 × 6 göz)     public/duel/gonder-<devlet>.webp  mızraklı gönder
 *   public/flags/<devlet>-bez.webp        gönderli tek resim (oda, maç sonu)       <taslak>/grafik/sancak/<devlet>-direk.png  haritanın sancağı (kur.mjs)
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SUNUCU = process.env.SUNUCU ?? 'http://localhost:5199', port = Number(process.env.KAPI ?? 9691);
const tmp = fs.mkdtempSync(path.join(tmpdir(), 'sancak-'));
const tarayici = spawn(process.env.TARAYICI ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--no-first-run', '--ignore-gpu-blocklist', '--use-angle=d3d11', `--user-data-dir=${tmp}/profil`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await bekle(200); } }
const sayfa = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(sayfa.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let n = 0;
const bekleyen = new Map();
ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id) bekleyen.get(d.id)?.(d); else if (d.method === 'Runtime.exceptionThrown') console.log('HATA', JSON.stringify(d.params).slice(0, 900)); };
const gonder = (method, params = {}) => new Promise((r) => { const id = ++n; bekleyen.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const calis = async (q) => (await gonder('Runtime.evaluate', { expression: q, awaitPromise: true, returnByValue: true })).result.result?.value;
await gonder('Runtime.enable'); await gonder('Page.enable');
await gonder('Page.navigate', { url: `${SUNUCU}/scripts/sancaklar/index.html` });
for (let i = 0; i < 120 && !(await calis('!!window.hazir')); i++) await bekle(250);
const png = async (q) => Buffer.from((await calis(q)).split(',')[1], 'base64');
const ff = (args, input) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 }); if (r.status) throw new Error(String(r.stderr)); };
const DEVLET = process.env.DEVLET?.split(',') ?? ['ottoman', 'habsburg', 'mamluk', 'safavid', 'france', 'russia'];
const [KW, KH] = [270, 243];

if (process.argv[2] === 'onizle') {
  const hedef = process.argv[3];
  let i = 0;
  for (const id of DEVLET) { await calis(`hazirla('${id}',false)`); fs.writeFileSync(`${tmp}/o${i}.png`, await png(`butun(${i * 5},640,640,[-0.06,1.1,0.34,-0.82])`)); i++; }
  ff(['-i', `${tmp}/o%d.png`, '-vf', 'format=rgba,tile=3x2', '-frames:v', '1', hedef]);
} else {
  const TASLAK = process.argv[2] ?? '../bilge-sancak-taslak/grafik/sancak';
  for (const id of DEVLET) for (const ters of [false, true]) {
    await calis(`hazirla('${id}',${ters})`);
    // İki kat büyük çizilip küçültülür: kenarlar ve dokuma pürüzsüz olur
    if (!process.env.YALNIZ_GONDER) {
    const kareler = [];
    for (let i = 0; i < 48; i++) kareler.push(await png(`kare(${i},${KW * 2},${KH * 2})`));
    ff(['-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-vf', `format=rgba,premultiply=inplace=1,scale=${KW}:${KH}:flags=lanczos,unpremultiply=inplace=1,tile=8x6`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', `public/duel/bez-${id}${ters ? '-ters' : ''}.webp`], Buffer.concat(kareler));
    }
    if (ters) continue;
    ff(['-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-vf', 'format=rgba,scale=iw/2:-1:flags=lanczos', '-c:v', 'libwebp', '-quality', '88', `public/duel/gonder-${id}.webp`], await png('direk(80,2560)'));
    ff(['-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-vf', 'format=rgba,scale=iw/3:-1:flags=lanczos', '-c:v', 'libwebp', '-quality', '88', `public/flags/${id}-bez.webp`], await png('butun(6,1080,1260,[-0.05,1.03,0.34,-0.92])'));
    // Haritada küçücük görünür: seçilsin diye aydınlatılır
    ff(['-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-vf', 'format=rgba,colorchannelmixer=rr=1.28:gg=1.28:bb=1.28', `${TASLAK}/${id}-direk.png`], await png('butun(6,1100,1540,[-0.05,1.05,0.34,-1.2])'));
    console.log(id);
  }
}
tarayici.kill();
process.exit(0);
