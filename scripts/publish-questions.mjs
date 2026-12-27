/**
 * Gömülü soruları internetten güncellenebilir paket olarak docs/sorular/ altına yazar.
 *   node scripts/publish-questions.mjs      (yeni soruları ekledikten sonra)
 * Yeni eklenen sorulara bir sonraki sürüm numarası damgalanır. GitHub'a gönderilince
 * GitHub Pages (docs klasörü) paketi yayınlar; telefonlar en geç bir gün içinde alır.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const DIR = new URL('../src/data/questions/', import.meta.url);
const OUT = new URL('../docs/sorular/', import.meta.url);
const files = ['tarih', 'cografya', 'genel-kultur', 'bilim-teknoloji', 'futbol-spor', 'kultur-sanat'];
const banks = files.map((f) => JSON.parse(fs.readFileSync(new URL(`${f}.json`, DIR), 'utf8')));
const all = () => banks.flat();

const infoFile = new URL('version.json', OUT);
const info = fs.existsSync(infoFile) ? JSON.parse(fs.readFileSync(infoFile, 'utf8')) : null;
const known = info ? new Set(JSON.parse(fs.readFileSync(new URL(info.file, OUT), 'utf8')).questions.map((q) => q.id)) : null;
const fresh = known ? all().filter((q) => !known.has(q.id)) : [];
if (info && !fresh.length) { console.log(`Yeni soru yok (sürüm ${info.v}).`); process.exit(0); }

const v = info ? info.v + 1 : 1;
if (info) {
  for (const q of fresh) q.v = v;
  files.forEach((f, i) => fs.writeFileSync(new URL(`${f}.json`, DIR), JSON.stringify(banks[i], null, 2) + '\n'));
}
fs.mkdirSync(OUT, { recursive: true });
const file = `sorular-${v}.json`;
const body = JSON.stringify({ questions: all() });
fs.writeFileSync(new URL(file, OUT), body);
fs.writeFileSync(infoFile, JSON.stringify({ v, file, sha256: createHash('sha256').update(body).digest('hex') }) + '\n');
// Eski paket dosyası silinmez: version.json'ı az önce okumuş bir telefon onu hâlâ indiriyor olabilir
console.log(`Sürüm ${v}: ${all().length} soru (${fresh.length} yeni) -> docs/sorular/${file}`);
