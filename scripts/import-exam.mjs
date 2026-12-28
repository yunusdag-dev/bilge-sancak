/**
 * Sınav sorusu partisini denetler ve src/data/questions/sinav.json dosyasına ekler.
 *   node scripts/import-exam.mjs parti.txt          -> yalnızca rapor
 *   node scripts/import-exam.mjs parti.txt --yaz    -> dosyaya ekler
 *
 *   # kpss,tyt tarih
 *   kolay|Soru metni?|Doğru şık|Yanlış 1|Yanlış 2|Yanlış 3|Kısa açıklama|Vikipedi maddesi ya da https://adres
 *
 * Doğru şık hep ilk yazılır; dosyaya girerken yeri dağıtılır.
 */
import fs from 'node:fs';

const DIR = new URL('../src/data/questions/', import.meta.url);
const CATEGORY = { tarih: 'history', cografya: 'geography', vatandaslik: 'general', guncel: 'general', felsefe: 'general', din: 'general', edebiyat: 'art', fizik: 'science', kimya: 'science', biyoloji: 'science' };
const LEVEL = { kolay: 'easy', orta: 'medium', zor: 'hard' };
const EXAMS = ['kpss', 'tyt', 'ayt'];
const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error('Kullanım: node scripts/import-exam.mjs <parti.txt> [--yaz]'); process.exit(1); }

const norm = (s) => s.toLocaleLowerCase('tr').replace(/[^\p{L}\d]+/gu, ' ').trim();
const store = JSON.parse(fs.readFileSync(new URL('sinav.json', DIR), 'utf8'));
const main = ['tarih', 'cografya', 'genel-kultur', 'bilim-teknoloji', 'futbol-spor', 'kultur-sanat'].flatMap((f) => JSON.parse(fs.readFileSync(new URL(`${f}.json`, DIR), 'utf8')));
const seen = new Set([...store, ...main].map((q) => norm(q.question)));
const bad = []; let head = null; let added = 0;

fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
  if (!line.trim()) return;
  const no = (why) => bad.push(`satır ${i + 1} ${why}: ${line.slice(0, 80)}`);
  if (line.startsWith('#')) {
    const [exams, subject] = line.slice(1).trim().split(/\s+/);
    head = { exams: exams.split(','), subject };
    if (!CATEGORY[subject] || !head.exams.every((e) => EXAMS.includes(e))) { no('başlık tanınmadı'); head = null; }
    return;
  }
  const p = line.split('|').map((x) => x.trim());
  if (!head) return no('başlıksız');
  if (p.length !== 8 || p.some((x) => !x)) return no(`8 dolu alan olmalı (${p.length})`);
  const [level, question, ...rest] = p;
  const opts = rest.slice(0, 4);
  const [explanation, source] = rest.slice(4);
  if (!LEVEL[level]) return no('zorluk tanınmadı');
  if (new Set(opts.map(norm)).size !== 4) return no('aynı şık');
  if (question.length > 190 || opts.some((o) => o.length > 60) || explanation.length > 170) return no('çok uzun');
  if (seen.has(norm(question))) return no('aynı soru var');
  seen.add(norm(question));
  const correctIndex = store.length % 4;
  const options = [...opts.slice(1)];
  options.splice(correctIndex, 0, opts[0]);
  const prefix = `sinav-${head.subject}-`;
  const n = Math.max(0, ...store.filter((q) => q.id.startsWith(prefix)).map((q) => +q.id.slice(prefix.length))) + 1;
  store.push({ id: prefix + String(n).padStart(3, '0'), category: CATEGORY[head.subject], subject: head.subject, exams: head.exams, difficulty: LEVEL[level], lang: 'tr', question, options, correctIndex, explanation, source: source.startsWith('https:') ? source : `Vikipedi: ${source}` });
  added++;
});

console.log(`Eklenecek ${added}, atlanan ${bad.length}, toplam ${store.length}`);
bad.forEach((b) => console.log('  atlandı', b));
console.table(Object.fromEntries(EXAMS.map((e) => [e, Object.fromEntries(Object.values(LEVEL).map((d) => [d, store.filter((q) => q.exams.includes(e) && q.difficulty === d).length]))])));
if (flags.includes('--yaz') && !bad.length) { fs.writeFileSync(new URL('sinav.json', DIR), JSON.stringify(store, null, 1) + '\n'); console.log('Yazıldı. Arkadaş maçı için: match.ts içindeki PROTO artırılmalı (exam.test.ts hatırlatır).'); }
else console.log(bad.length ? 'Hata varken yazılmaz.' : 'Yalnızca rapor.');
