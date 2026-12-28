// Denge raporu: npm run denge -- [maç sayısı] [insan|devlet]. insan: yalnızca oyuncunun botlara karşı kazanma oranı, devlet: yalnızca devletlerin kendi aralarındaki dengesi.
// İşi birkaç sürece böler; her maçın zarı sabittir, sonuç tekrarlanabilir.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
if (process.send) {
  const { createServer } = await import('vite');
  const vite = await createServer({ configFile: false, root: fileURLToPath(new URL('..', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
  const { run, runHuman, fortTest } = await vite.ssrLoadModule('/scripts/denge-maclari.ts');
  process.on('message', (job) => process.send(job.kaleDeneyi ? fortTest(job.kaleDeneyi, job.level) : job.player ? runHuman(job) : run(job)));
  process.send('hazir');
} else {
  const N = Number(process.argv[2]) || 600;
  const ONLY_HUMAN = process.argv.includes('insan');
  const ONLY_STATES = process.argv.includes('devlet');
  const SETS = [
    ['1v1 orta, 30 tur', { mode: '1v1', length: 'normal', level: 'medium' }],
    ['1v2 orta, 30 tur', { mode: '1v2', length: 'normal', level: 'medium' }],
    ['1v5 orta, 15 tur', { mode: '1v5', length: 'short', level: 'medium' }],
    ['1v5 orta, 30 tur', { mode: '1v5', length: 'normal', level: 'medium' }],
    ['1v5 orta, 50 tur', { mode: '1v5', length: 'long', level: 'medium' }],
    ['1v5 kolay, 30 tur', { mode: '1v5', length: 'normal', level: 'easy' }],
    ['1v5 zor, 30 tur', { mode: '1v5', length: 'normal', level: 'hard' }],
    ['1v5: biri hep kale diker', { mode: '1v5', length: 'normal', level: 'medium', style: 'kaleci' }],
    ['1v5: biri hiç çekilmez', { mode: '1v5', length: 'normal', level: 'medium', style: 'cekilmez' }],
  ];
  const CHAPTERS = ['ortadogu', 'horasan', 'anadolu', 'kuzey', 'avrupa', 'cihan'];
  const HEROES = ['easy', 'medium', 'hard'];
  const PLAYERS = ['acemi', 'ortalama', 'usta'];
  const DUELS = SETS.length;
  for (const chapter of CHAPTERS) for (const level of HEROES) SETS.push([`${chapter} / ${level}`, { mode: '1v1', length: 'normal', level, chapter }]);
  const CHUNK = 50;
  const HUMAN = [
    ...['easy', 'medium', 'hard'].flatMap((level) => ['1v1', '1v3', '1v5'].map((mode) => [`düello ${mode} ${level}`, { mode, level, length: 'normal' }])),
    ...CHAPTERS.map((chapter) => [chapter, { mode: '1v1', level: 'medium', length: 'normal', chapter }]),
  ];
  const humanJobs = HUMAN.flatMap(([, s], h) => PLAYERS.flatMap((player, p) => Array.from({ length: Math.ceil(N / CHUNK) }, (_, c) => ({ k: 1000 + h * 3 + p, job: { ...s, player, n: Math.min(CHUNK, N - c * CHUNK), from: c * CHUNK } }))));
  const jobs = ONLY_HUMAN ? [] : SETS.flatMap(([, s], k) => ONLY_STATES && (s.chapter || s.style) ? [] : Array.from({ length: Math.ceil(N / CHUNK) }, (_, c) => ({ k, job: { ...s, n: Math.min(CHUNK, N - c * CHUNK), from: c * CHUNK } })));
  const LEVELS = ['easy', 'medium', 'hard'];
  if (!ONLY_HUMAN && !ONLY_STATES) jobs.push(...LEVELS.map((level, i) => ({ k: SETS.length + i, job: { kaleDeneyi: 4000, level } })));
  if (!ONLY_STATES) jobs.push(...humanJobs);
  const sums = Object.fromEntries([...[...SETS, ...LEVELS].keys(), ...HUMAN.flatMap((_, h) => [0, 1, 2].map((p) => 1000 + h * 3 + p))].map((k) => [k, {}]));
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 2)) }, () => new Promise((ok, no) => {
    const w = fork(self);
    let cur = null;
    w.on('error', no);
    w.on('exit', (code) => (code ? no(new Error(`ölçüm süreci durdu (${code})`)) : ok()));
    w.on('message', (m) => {
      if (cur) for (const [key, v] of Object.entries(m)) sums[cur.k][key] = key === 'enCokKale' ? Math.max(sums[cur.k][key] ?? 0, v) : (sums[cur.k][key] ?? 0) + v;
      cur = jobs.shift();
      if (cur) w.send(cur.job); else w.kill();
    });
    w.on('close', () => ok());
  })));
  const pct = (a, b) => (b ? `%${((100 * (a ?? 0)) / b).toFixed(1)}` : '-');
  if (ONLY_STATES) {
    console.table(Object.fromEntries(SETS.map(([name], k) => [name, k]).filter(([, k]) => sums[k].mac).map(([name, k]) => [name, Object.fromEntries(Object.keys(sums[k]).filter((x) => x.startsWith('katilan:')).sort().map((x) => [x.slice(8), pct(sums[k][`devlet:${x.slice(8)}`], sums[k][x])]))])));
    process.exit(0);
  }
  console.log('\nOyuncu botlara karşı: kazanma oranı (elenme oranı, puanın en iyi rakibe oranı)');
  console.table(Object.fromEntries(HUMAN.map(([name], h) => [name, Object.fromEntries(PLAYERS.map((p, j) => {
    const o = sums[1000 + h * 3 + j];
    return [p, `${pct(o.kazanan, o.mac)} (${pct(o.elenen, o.mac)}, ${(o.oran / o.mac).toFixed(2)})`];
  }))])));
  if (ONLY_HUMAN) process.exit(0);
  console.table(Object.fromEntries(SETS.map(([name], k) => {
    const o = sums[k];
    return [name, {
      'maç': o.mac, 'ort. tur': (o.tur / o.mac).toFixed(1), 'erken biten': pct(o.erkenBiten, o.mac), 'elenen/maç': (o.elenen / o.mac).toFixed(2),
      'kale/oyuncu': (o.kale / o.oyuncu).toFixed(2), 'en çok kale': o.enCokKale, 'kota dolu': pct(o.kotaDolu, o.hamle), 'stratejik': pct(o.stratejikKale, o.kale),
      'çekilme/soru': pct(o.cekilme, o.soru), 'çekilme/oyuncu': ((o.cekilme ?? 0) / o.oyuncu).toFixed(2), 'mancınık/saldırı': pct(o.mancinik, o.saldiri), 'boş pas': pct(o.bosPas, o.hamle), 'yarış/maç': ((o.yaris ?? 0) / o.mac).toFixed(2), 'savunan yarışı alır': pct(o.yarisSavunan, o.yaris),
      '1./2. puan': (o.fark / o.mac).toFixed(2), 'incelenen kazanır': pct(o.kahraman, o.mac),
    }];
  })));
  console.log('\nKale deneyi: denk iki bot, aynı bölge, 4000 saldırı. Tek hamlede bölge düşüyor mu?');
  console.table(Object.fromEntries(LEVELS.map((l, i) => [l, { 'kalesiz düşer': pct(sums[SETS.length + i].kalesiz, 4000), 'kaleli düşer': pct(sums[SETS.length + i].kaleli, 4000) }])));
  console.log('\nMaçlarda bir hamlede fetih oranı (gediksiz, tek kalkan):');
  console.table(Object.fromEntries(SETS.map(([name], k) => [name, Object.fromEntries(['tarafsiz', 'kalesiz', 'kaleli'].map((x) => [x, `${pct(sums[k][`${x}Alinan`], sums[k][`${x}Deneme`])} (${sums[k][`${x}Deneme`] ?? 0})`]))])));
  console.log('\nFetih Yolculuğu: oyuncunun yerine kolay/orta/zor bot oynarsa kazanma oranı (1, 2, 3 yıldız)');
  console.table(Object.fromEntries(CHAPTERS.map((c, i) => [c, Object.fromEntries(HEROES.map((h, j) => {
    const o = sums[DUELS + i * 3 + j];
    return [h, `${pct(o.kahraman, o.mac)} (${[1, 2, 3].map((n) => pct(o[`yildiz${n}`], o.mac)).join(' ')})`];
  }))])));
  console.log('\nDevletlerin kazanma oranı:');
  console.table(Object.fromEntries(SETS.map(([name], k) => [name, Object.fromEntries(Object.keys(sums[k]).filter((x) => x.startsWith('katilan:')).sort().map((x) => [x.slice(8), pct(sums[k][`devlet:${x.slice(8)}`], sums[k][x])]))])));
  console.log('\nBir rakip hamlesinin ekranda ortalama süresi (sn):', SETS.map(([name], k) => `${name}: ${((sums[k].izlemeMs + sums[k].kararMs) / sums[k].hamle / 1000).toFixed(1)}`).join(' · '));
}
