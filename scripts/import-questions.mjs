/**
 * Soru paketini denetler ve src/data/questions altına dağıtır.
 *   node scripts/import-questions.mjs sorular.json            -> yalnızca rapor
 *   node scripts/import-questions.mjs sorular.json --yaz      -> dosyalara ekler
 *   ... --surum=3   -> soruların paket sürümü; arkadaş maçında eski sürümlü telefonla ortak küme bozulmasın diye her yeni pakette artar
 * Dizi, { questions: [...] } / { sorular: [...] } veya { kategori: [...] } biçimlerini,
 * Türkçe ve İngilizce alan adlarını tanır. Hatalı soruyu atlar ve nedenini yazar.
 */
import fs from 'node:fs';

const FILES = { history: 'tarih', geography: 'cografya', general: 'genel-kultur', science: 'bilim-teknoloji', sports: 'futbol-spor', art: 'kultur-sanat' };
const DIR = new URL('../src/data/questions/', import.meta.url);
const [file, ...flags] = process.argv.slice(2);
const v = Number(flags.find((f) => f.startsWith('--surum='))?.slice(8) ?? 0);
if (!file) { console.error('Kullanım: node scripts/import-questions.mjs <dosya.json> [--yaz]'); process.exit(1); }

const REGIONS = ['ortadogu', 'horasan', 'anadolu', 'kuzey', 'avrupa', 'dunya'];
const norm = (s) => String(s ?? '').toLocaleLowerCase('tr').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
const CAT = [['history', /tarih|history/], ['geography', /cograf|geograph|ulke|baskent/], ['science', /bilim|tekno|science|fen/], ['sports', /spor|futbol|sport/], ['art', /sanat|kultur sanat|edebiyat|muzik|sinema|\bart/], ['general', /genel|general|kultur/]];
const DIFF = [['easy', /kolay|easy|^1$/], ['medium', /orta|medium|normal|^2$/], ['hard', /zor|hard|^3$/]];
const match = (table, v) => table.find(([, re]) => re.test(norm(v)))?.[0];
const pick = (o, ...keys) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null);

const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const list = Array.isArray(raw) ? raw
  : pick(raw, 'questions', 'sorular') ?? Object.entries(raw).flatMap(([k, v]) => (Array.isArray(v) ? v.map((q) => ({ kategori: k, ...q })) : []));

function parse(q) {
  const question = String(pick(q, 'question', 'soru', 'text', 'metin') ?? '').trim();
  let options = pick(q, 'options', 'secenekler', 'seçenekler', 'siklar', 'şıklar', 'choices', 'answers');
  const keys = options && !Array.isArray(options) ? Object.keys(options) : null;
  if (keys) options = Object.values(options);
  if (!question) return { why: 'soru metni yok' };
  if (!Array.isArray(options) || options.length !== 4) return { why: `4 şık yok (${options?.length ?? 0})` };
  options = options.map((o) => String(typeof o === 'object' ? o.text ?? o.metin : o).replace(/^[A-D]\s*[).:-]\s+/, '').trim());
  if (options.some((o) => !o) || new Set(options.map((o) => o.toLocaleLowerCase('tr'))).size !== 4) return { why: 'boş veya aynı şık var' };
  // Sayı sıfırdan başlar; harf A-D; metin ise şıkkın kendisidir
  const ans = pick(q, 'correctIndex', 'dogruIndex', 'answerIndex', 'correct', 'correctAnswer', 'correct_answer', 'answer', 'dogru', 'doğru', 'cevap', 'dogruCevap', 'dogru_cevap', 'doğruCevap', 'doğru_cevap');
  let correctIndex = -1;
  if (typeof ans === 'number') correctIndex = ans;
  else if (ans !== undefined) {
    const s = String(ans).trim();
    correctIndex = options.findIndex((o) => o.toLocaleLowerCase('tr') === s.toLocaleLowerCase('tr'));
    if (correctIndex < 0 && keys) correctIndex = keys.indexOf(s);
    if (correctIndex < 0 && /^[A-D]$/i.test(s)) correctIndex = s.toUpperCase().charCodeAt(0) - 65;
  }
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) return { why: `doğru cevap anlaşılamadı (${ans})` };
  const category = match(CAT, pick(q, 'category', 'kategori'));
  if (!category) return { why: `kategori tanınmadı (${pick(q, 'category', 'kategori')})` };
  const difficulty = match(DIFF, pick(q, 'difficulty', 'zorluk', 'seviye', 'level'));
  if (!difficulty) return { why: `zorluk tanınmadı (${pick(q, 'difficulty', 'zorluk', 'seviye', 'level')})` };
  // Her sorunun bölge etiketi ve denetlenebilir kaynağı olmak zorunda
  const region = norm(pick(q, 'region', 'bolge', 'bölge'));
  if (!REGIONS.includes(region)) return { why: `bölge tanınmadı (${region})` };
  const source = String(pick(q, 'source', 'kaynak') ?? '').trim();
  if (!source) return { why: 'kaynak yok' };
  const explanation = pick(q, 'explanation', 'aciklama', 'açıklama');
  return { q: { category, difficulty, lang: 'tr', question, options, correctIndex, ...(explanation ? { explanation: String(explanation) } : {}), region, source } };
}

const store = Object.fromEntries(Object.entries(FILES).map(([c, f]) => [c, JSON.parse(fs.readFileSync(new URL(`${f}.json`, DIR), 'utf8'))]));
const seen = new Set(Object.values(store).flat().map((q) => norm(q.question)));
const skipped = []; let added = 0; const answers = [0, 0, 0, 0];
list.forEach((item, i) => {
  const r = parse(item);
  if (r.q && seen.has(norm(r.q.question))) r.why = 'aynı soru zaten var';
  if (r.why) return void skipped.push(`#${i + 1} ${r.why}: ${String(pick(item, 'question', 'soru') ?? '').slice(0, 60)}`);
  seen.add(norm(r.q.question));
  const target = store[r.q.category], prefix = `${r.q.category}-${r.q.difficulty[0]}-`;
  const n = Math.max(0, ...target.filter((x) => x.id.startsWith(prefix)).map((x) => +x.id.slice(prefix.length))) + 1;
  target.push({ id: prefix + String(n).padStart(3, '0'), ...r.q, ...(v > 1 ? { v } : {}) });
  answers[r.q.correctIndex]++; added++;
});

console.log(`Okunan ${list.length}, eklenecek ${added}, atlanan ${skipped.length}`);
console.table(Object.fromEntries(Object.entries(store).map(([c, qs]) => [c, Object.fromEntries(['easy', 'medium', 'hard'].map((d) => [d, qs.filter((q) => q.difficulty === d).length]))])));
console.log(`Doğru cevap dağılımı A-D: ${answers.join(' / ')}`);
skipped.slice(0, 40).forEach((s) => console.log('  atlandı', s));
if (skipped.length > 40) console.log(`  ... ve ${skipped.length - 40} soru daha`);
if (flags.includes('--yaz')) {
  for (const [c, f] of Object.entries(FILES)) fs.writeFileSync(new URL(`${f}.json`, DIR), JSON.stringify(store[c], null, 2) + '\n');
  console.log('Dosyalar güncellendi.');
} else console.log('Yalnızca rapor. Eklemek için sona --yaz ekle.');
