/**
 * Haritanın boyalı resimlerini (saray, kale, asker, köy, ağaç, dağ, sancak) tek dosyada toplar:
 * public/map/resimler.webp ve src/map3d/atlas.json. Kaynaklar 2K boyunda ve depoya girmez:
 *   node scripts/harita-resimleri/kur.mjs <kaynak klasörü>
 * ffmpeg gerekir.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const SRC = process.argv[2] ?? '../bilge-sancak-taslak/grafik';
const [W, H, GAP] = [3072, 1792, 4];
const run = (args, input) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });
  if (r.status) throw new Error(String(r.stderr));
  return r.stdout;
};
const cache = new Map();
/** Resmin ham pikselleri (RGBA). */
function raw(file) {
  if (!cache.has(file)) {
    const head = fs.readFileSync(`${SRC}/${file}`).subarray(16, 24);
    cache.set(file, { w: head.readUInt32BE(0), h: head.readUInt32BE(4), px: run(['-i', `${SRC}/${file}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']) });
  }
  return cache.get(file);
}

const items = [];
/** `size`: resmin haritadaki en uzun kenarı (piksel). `cell`: 3x3'lük karttaki göz. `foot`: yere değen yerin alttan payı. */
const add = (name, file, size, foot, cell = null) => items.push({ name, file, size, foot, cell });
const STATES = { ottoman: [14, 1, 'osmanli'], habsburg: [15, 7, 'habsburg'], mamluk: [16, 17, 'memluk'], safavid: [23, 24, 'safevi'], france: [30, 31, 'fransa'], russia: [37, 38, 'rusya'] };
const no = (n) => String(n).padStart(2, '0');
for (const [id, [palace, castle, ad]] of Object.entries(STATES)) {
  add(`saray-${id}`, `${no(palace)}-${ad}-saray.png`, 420, 0.1);
  add(`kale-${id}`, `${no(castle)}-${ad}-buyuk-kale.png`, 350, 0.1);
  add(`kule-${id}`, `${no(castle + 1)}-${ad}-kucuk-kale.png`, 290, 0.1);
  add(`asker-${id}`, `${no(castle + 2)}-${ad}-asker.png`, 340, 0.055);
  add(`sancak-${id}`, `sancak/${id}-direk.png`, 230, 0.03);
}
[['ladin', 210], ['cam', 210], ['tekcam', 180], ['mese', 230], ['guz', 200], ['ulumese', 220], ['servi', 210], ['vaha', 230], ['hurma', 190]].forEach(([n, s], i) => add(n, '44-harita-agaclar.png', s, 0.14, i));
[['kar1', 300], ['kar2', 320], ['kar3', 280], ['yesildag', 300], ['kaya', 290], ['yayla', 290], ['colkaya', 290], ['masa', 270], ['kumul', 250]].forEach(([n, s], i) => add(n, '45-harita-daglar.png', s, 0.16, i));
[['koy', 270], ['kasaba', 270], ['colkoy', 270], ['katedral', 350], ['cami', 350], ['hisar', 330], ['ordugah', 300], ['yikinti', 270], ['kadirga', 260]].forEach(([n, s], i) => add(n, '46-harita-yapilar.png', s, 0.12, i));

for (const it of items) {
  const { w, h, px } = raw(it.file);
  const n = w / 3;
  const [ox, oy, cw, ch] = it.cell === null ? [0, 0, w, h] : [Math.round((it.cell % 3) * n), Math.round(Math.floor(it.cell / 3) * n), Math.floor(n), Math.floor(n)];
  // Komşu gözden taşan kırıntılar atılır: yalnız en büyük parça ve ondan %3'ten iri olanlar kalır
  const part = new Int32Array(cw * ch);
  const sizes = [0];
  for (let i = 0; i < cw * ch; i++) {
    const solid = (j) => px[((oy + Math.floor(j / cw)) * w + ox + (j % cw)) * 4 + 3] > 24;
    if (part[i] || !solid(i)) continue;
    const id = sizes.push(0) - 1;
    const stack = [i];
    part[i] = id;
    while (stack.length) {
      const j = stack.pop();
      sizes[id]++;
      const c = j % cw;
      for (const q of [c ? j - 1 : -1, c < cw - 1 ? j + 1 : -1, j - cw, j + cw]) if (q >= 0 && q < cw * ch && !part[q] && solid(q)) { part[q] = id; stack.push(q); }
    }
  }
  const least = Math.max(...sizes) * 0.03;
  const kept = (x, y) => sizes[part[y * cw + x]] > least;
  let [x0, y0, x1, y1] = [cw, ch, 0, 0];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (px[((oy + y) * w + ox + x) * 4 + 3] > 70 && kept(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  [x0, y0, x1, y1] = [Math.max(0, x0 - 6), Math.max(0, y0 - 6), Math.min(cw - 1, x1 + 6), Math.min(ch - 1, y1 + 6)];
  const [bw, bh] = [x1 - x0 + 1, y1 - y0 + 1];
  const k = it.size / Math.max(bw, bh);
  it.w = Math.round(bw * k);
  it.h = Math.round(bh * k);
  // Silik hâle atılır; saydamlık çarpılmış hâlde küçültülür ki kenarda koyu çizgi kalmasın
  const cut = Buffer.alloc(bw * bh * 4);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const s = ((oy + y0 + y) * w + ox + x0 + x) * 4;
    const a = !kept(x0 + x, y0 + y) ? 0 : Math.max(0, Math.min(255, ((px[s + 3] - 20) * 255) / 215));
    const d = (y * bw + x) * 4;
    for (let c = 0; c < 3; c++) cut[d + c] = (px[s + c] * a) / 255;
    cut[d + 3] = a;
  }
  it.px = run(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${bw}x${bh}`, '-i', '-', '-vf', `scale=${it.w}:${it.h}:flags=lanczos,unsharp=3:3:0.35:3:3:0`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], cut);
}

// Raflara dizilir: en uzunlar önce
items.sort((a, b) => b.h - a.h);
const sheet = Buffer.alloc(W * H * 4);
let [x, y, row] = [GAP, GAP, 0];
const map = {};
for (const it of items) {
  if (x + it.w + GAP > W) { x = GAP; y += row + GAP; row = 0; }
  if (y + it.h + GAP > H) throw new Error(`sığmadı: ${it.name}`);
  for (let r = 0; r < it.h; r++) for (let c = 0; c < it.w; c++) {
    const s = (r * it.w + c) * 4;
    const d = ((y + r) * W + x + c) * 4;
    const a = it.px[s + 3];
    if (!a) continue;
    for (let i = 0; i < 3; i++) sheet[d + i] = Math.min(255, (it.px[s + i] * 255) / a);
    sheet[d + 3] = a;
  }
  map[it.name] = [x, y, it.w, it.h, it.foot];
  x += it.w + GAP;
  row = Math.max(row, it.h);
}
run(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-c:v', 'libwebp', '-quality', '88', '-compression_level', '6', 'public/map/resimler.webp'], sheet);
fs.writeFileSync('src/map3d/atlas.json', JSON.stringify({ w: W, h: H, at: map }));
console.log(`${items.length} resim, ${y + row}/${H} dolu, ${(fs.statSync('public/map/resimler.webp').size / 1024).toFixed(0)} KB`);
