/**
 * Hazır bir müzik dosyasını oyunun dilimlerine çevirir (mehter2-1.mp3 ...); oyunun müzikleri ElevenLabs Music ile üretildi (ASSETS_LICENSES.md).
 * Baştaki ve sondaki sessizliği atar, kısık bölümleri yavaşça yükseltir (telefon hoparlöründe kaybolmasın), bütün parçaları eşit güce getirir.
 * Kullanım: node album.mjs <kaynak.mp3> <çıktı klasörü> <ad> [başlangıç sn]   Gerekenler: ffmpeg, wasm-media-encoders (oyunun bağımlılığı değildir).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createMp3Encoder } from 'wasm-media-encoders';

const [, , source, outDir, name, start = '0'] = process.argv;
/** src/utils/music.ts ile aynı olmalı. */
const SR = 44100, SEG = 6, PAD = 0.25;
const LUFS = -15, KBPS = 192;
const FORMAT = ['-f', 'f32le', '-ac', '2', '-ar', String(SR)];
const big = { maxBuffer: 2 ** 29 };
const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const bytes = (x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength);

let x = floats(execFileSync('ffmpeg', ['-v', 'error', '-ss', start, '-i', source, ...FORMAT, '-'], big));
const loud = (i) => Math.max(Math.abs(x[2 * i]), Math.abs(x[2 * i + 1])) > 0.004;
let a = 0, b = x.length / 2 - 1;
while (!loud(a)) a++;
while (!loud(b)) b--;
x = x.slice(2 * Math.max(0, a - 400), 2 * Math.min(x.length / 2, b + SR * 0.3));

// Yavaş seviye: yarım saniyelik güçler, ~6 saniyelik yumuşatma; farkın yarısı kapatılır
const n = x.length / 2, hop = SR / 2, count = Math.ceil(n / hop), db = [];
for (let k = 0; k < count; k++) {
  let q = 0, m = 0;
  for (let i = 2 * k * hop; i < Math.min(x.length, 2 * (k + 1) * hop); i++) { q += x[i] ** 2; m++; }
  db.push(10 * Math.log10(q / m + 1e-7));
}
const smooth = db.map((_, k) => { let s = 0, w = 0; for (let j = -10; j <= 10; j++) { const v = db[Math.min(count - 1, Math.max(0, k + j))], g = Math.exp(-(j * j) / 36); s += g * v; w += g; } return s / w; });
const ref = [...smooth].sort((p, q) => p - q)[Math.floor(count * 0.7)];
const gain = smooth.map((v) => Math.min(9, Math.max(-3, (ref - v) * 0.55)));
for (let i = 0; i < n; i++) {
  const t = i / hop - 0.5, k = Math.max(0, Math.min(count - 1, Math.floor(t))), f = Math.min(1, Math.max(0, t - k));
  const g = 10 ** ((gain[k] + (gain[Math.min(count - 1, k + 1)] - gain[k]) * f) / 20);
  x[2 * i] *= g; x[2 * i + 1] *= g;
}
const pass = (af, input, out) => execFileSync('ffmpeg', ['-hide_banner', '-nostats', ...FORMAT, '-i', '-', '-af', af, ...out], { ...big, input, stdio: ['pipe', 'pipe', 'pipe'] });
const measured = () => { const f = path.join(outDir, `${name}.olcum`); execFileSync('ffmpeg', ['-v', 'error', '-y', ...FORMAT, '-i', '-', '-af', `ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file='${f.replace(/\\/g, '/').replace(/:/g, '\\:')}'`, '-f', 'null', '-'], { ...big, input: bytes(x) }); const v = +fs.readFileSync(f, 'utf8').trim().split('=').pop(); fs.unlinkSync(f); return v; };
x = floats(pass(`volume=${LUFS - measured()}dB,alimiter=limit=0.84:attack=4:release=90:level=0`, bytes(x), [...FORMAT, '-']));

const len = x.length / 2, seg = Math.floor(len / SEG), pad = Math.round(PAD * SR);
for (let k = 0; k < SEG; k++) {
  const cut = (c) => Float32Array.from({ length: seg + 2 * pad }, (_, i) => x[2 * (k * seg - pad + i) + c] ?? 0);
  const enc = await createMp3Encoder();
  enc.configure({ sampleRate: SR, channels: 2, bitrate: KBPS });
  const head = Buffer.from(enc.encode([cut(0), cut(1)]));
  fs.writeFileSync(path.join(outDir, `${name}-${k + 1}.mp3`), Buffer.concat([head, Buffer.from(enc.finalize())]));
}
console.log(`${name}: part ${seg}, ${(seg * SEG / SR).toFixed(1)} sn, ${measured().toFixed(1)} LUFS, kazanç ${Math.min(...gain).toFixed(1)}..${Math.max(...gain).toFixed(1)} dB`);
