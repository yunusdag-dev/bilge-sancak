/**
 * Boyalı haritadan oyunun iki zemin dokusunu kurar: node scripts/harita-zemini/kur.mjs <harita.png>
 *   public/map/arazi.webp  yalnız kara: kıyı çizgisi, deniz ve resimdeki düz nehirler silinir, yerleri çevredeki dokuyla dolar
 *   public/map/deniz.webp  yalnız deniz: karanın yeri çevredeki suyla dolar
 * Kesin kıyıyı ve nehirleri oyun kendi çizer; resimle birkaç birimlik kayma böylece görünmez.
 * Resim, haritanın masadaki kâğıdını kaplar: x -160..1760, y -136.6..1845.6 (Decor.tsx: BOARD). Kenardan 4 birim kırpılır.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const [,, file] = process.argv;
const N = 2880;
const raw = (args, input) => { const r = spawnSync('ffmpeg', ['-v', 'error', ...args], { input, maxBuffer: 2 ** 30 }); if (r.status) throw new Error(String(r.stderr)); return r.stdout; };
const px = raw(['-i', file, '-vf', `scale=${N}:${N}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);

// Karanın yeri renkten değil oyunun kendi çizgisinden bilinir: karın mavi gölgesi su sanılmasın
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
const { MAP_BACKDROP, REGIONS } = await vite.ssrLoadModule('/src/data/regions.ts');
const { parsePath } = await vite.ssrLoadModule('/src/map3d/geometry.ts');
await vite.close();
const land = new Uint8Array(N * N);
const [SX, SY] = [N / 1920, N / 1982.44];
for (const d of [MAP_BACKDROP, ...REGIONS.map((r) => r.d)]) {
  const rings = parsePath(d).map((ring) => ring.map(([x, y]) => [(x + 160) * SX, (y + 136.72) * SY]));
  for (let y = 0; y < N; y++) {
    const cuts = [];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [[xa, ya], [xb, yb]] = [r[i], r[j]];
      if (ya > y + 0.5 !== yb > y + 0.5) cuts.push(xa + ((y + 0.5 - ya) * (xb - xa)) / (yb - ya));
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.max(0, Math.ceil(cuts[k] - 0.5)); x < Math.min(N, cuts[k + 1] - 0.5); x++) land[y * N + x] = 1;
  }
}
/** Boyadaki doygun mavi: deniz ve nehir. */
const water = new Uint8Array(N * N);
for (let i = 0; i < N * N; i++) { const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]; water[i] = b - r > 0.52 * b && b > g * 0.94 && b > 45 ? 1 : 0; }
/** Kare komşulukta büyütme (yatay, sonra dikey). */
const grow = (m, r) => {
  for (const [a, b] of [[1, N], [N, 1]]) {
    const out = new Uint8Array(N * N);
    for (let line = 0; line < N; line++) {
      let last = -1e9;
      for (let k = 0; k < N; k++) { const i = line * b + k * a; if (m[i]) last = k; if (k - last <= r) out[i] = 1; }
      last = 1e9;
      for (let k = N - 1; k >= 0; k--) { const i = line * b + k * a; if (m[i]) last = k; if (last - k <= r) out[i] = 1; }
    }
    m = out;
  }
  return m;
};
/** Eksik yerler: resim küçültüle küçültüle ortalanır, sonra eksikler bir küçüğünden doldurulur. */
function fill(keep) {
  const levels = [];
  let [n, c, a] = [N, new Float32Array(N * N * 3), new Float32Array(N * N)];
  for (let i = 0; i < N * N; i++) if (keep[i]) { a[i] = 1; for (let k = 0; k < 3; k++) c[i * 3 + k] = px[i * 3 + k]; }
  while (n > 1) {
    levels.push([n, c, a]);
    const m = Math.ceil(n / 2);
    const [c2, a2] = [new Float32Array(m * m * 3), new Float32Array(m * m)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [i, j] = [y * n + x, (y >> 1) * m + (x >> 1)];
      if (!a[i]) continue;
      a2[j] += a[i];
      for (let k = 0; k < 3; k++) c2[j * 3 + k] += c[i * 3 + k] * a[i];
    }
    for (let j = 0; j < m * m; j++) if (a2[j]) { for (let k = 0; k < 3; k++) c2[j * 3 + k] /= a2[j]; a2[j] = Math.min(1, a2[j] / 2); }
    [n, c, a] = [m, c2, a2];
  }
  let [sn, sc] = [n, c];
  for (const [ln, lc, la] of levels.reverse()) {
    for (let y = 0; y < ln; y++) for (let x = 0; x < ln; x++) {
      const i = y * ln + x;
      if (la[i] >= 1) continue;
      const [fx, fy] = [Math.max(0, Math.min(sn - 1, x / 2 - 0.25)), Math.max(0, Math.min(sn - 1, y / 2 - 0.25))];
      const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
      const [x1, y1] = [Math.min(sn - 1, x0 + 1), Math.min(sn - 1, y0 + 1)];
      for (let k = 0; k < 3; k++) {
        const at = (u, v) => sc[(v * sn + u) * 3 + k];
        const up = (at(x0, y0) * (1 - fx + x0) + at(x1, y0) * (fx - x0)) * (1 - fy + y0) + (at(x0, y1) * (1 - fx + x0) + at(x1, y1) * (fx - x0)) * (fy - y0);
        lc[i * 3 + k] = lc[i * 3 + k] * la[i] + up * (1 - la[i]);
      }
    }
    [sn, sc] = [ln, lc];
  }
  return Buffer.from(Uint8Array.from(sc, (v) => Math.max(0, Math.min(255, Math.round(v)))));
}
const flip = (m) => m.map((v) => 1 - v);
const [K, KY] = [N / 1920, N / 1982.44];
const crop = `crop=${Math.round(1912 * K)}:${Math.round(1974.4 * KY)}:${Math.round(4 * K)}:${Math.round(4 * KY)}`; // resmin kenar çizgisi alınmaz
const save = (data, out, size, q) => { const b = raw(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${N}`, '-i', '-', '-vf', `${crop},scale=${size}:flags=lanczos`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(q), '-compression_level', '6', '-f', 'webp', '-'], data); writeFileSync(out, b); console.log(out, b.length); };
const both = (a, b) => a.map((v, i) => v & b[i]);
const sea = flip(land);
const wet = grow(flip(grow(flip(water), 2)), 2); // ormandaki tek tük mavi noktalar su değildir
save(fill(both(flip(grow(sea, 5)), flip(grow(wet, 6)))), 'public/map/arazi.webp', '2048:2114', 86);
save(fill(both(flip(grow(land, 16)), flip(grow(flip(water), 3)))), 'public/map/deniz.webp', '1024:1057', 82);
