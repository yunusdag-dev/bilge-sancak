/** Gerçek telefon koşullarında maç hiç kilitlenmez: bekleyen oyuncu makul sürede yoluna devam eder. */
import fs from 'node:fs';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { as, cut, digestOf, hide, install, mend, phone, play, reset, show, world, type Phone } from './dayanma';

install();
beforeEach(reset);
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const STEP = 250;
/** Bekleyebileceği en uzun iş 60 saniyelik emirdir; üstüne bota geçiş payı ve gecikme. */
const LIMIT_MS = 115_000;

async function begin(n: number, length: 'short' | 'normal' = 'short') {
  const all: Phone[] = [];
  for (let i = 0; i < n; i++) all.push(await phone(['Ali', 'Can', 'Ece'][i]));
  const go = async (p: Phone, f: () => Promise<void>) => { const w = as(p, f); await wait(3000); await w; };
  await go(all[0], () => all[0].net.getState().create({ name: 'Ali', banner: 'ottoman' }, false));
  for (const p of all.slice(1)) await go(p, () => p.net.getState().join({ name: p.name, banner: 'mamluk' }, all[0].net.getState().room!.code));
  as(all[0], () => all[0].net.setState({ setup: { length, bots: 0, exam: null } }));
  await wait(1500);
  await go(all[0], () => all[0].net.getState().start());
  await wait(6000);
  for (const p of all) expect(p.net.getState().match).not.toBeNull();
  return all;
}
type Fault = 'none' | 'loss' | 'hide' | 'cut' | 'mix' | 'quit';
async function run(all: Phone[], fault: Fault, seconds: number) {
  const until = new Map<Phone, number>();
  const start = Date.now();
  let quit = false;
  const dumped = new Set<Phone>();
  const moved = new Map<Phone, [number, number]>();
  const trail: [number, string][] = [];
  const forks = new Map<Phone, [number, number, string][]>(); // tanı: her telefonda bota geçişlerin anı
  const stuck = new Map<Phone, { sum: number; at: number }>();
  let longest = 0;
  world.loss = fault === 'loss' || fault === 'mix' ? 0.04 : 0;
  while (Date.now() - start < seconds * 1000 && all.some((p) => p.net.getState().match?.game.phase !== 'ended' && p.net.getState().match)) {
    const now = Date.now();
    for (const p of all) {
      const end = until.get(p);
      if (end && now >= end) { until.delete(p); trail.push([now, `${p.name} döndü`]); if (p.hidden) show(p, Math.random() < 0.6); if (p.cut) mend(p); }
      if (!end && !until.size && fault !== 'none' && Math.random() < Number(process.env.RATE ?? 0.004)) {
        const kind = fault === 'mix' ? (Math.random() < 0.5 ? 'hide' : 'cut') : fault;
        if (kind === 'hide') { hide(p); until.set(p, now + 3000 + Math.random() * 100_000); }
        trail.push([now, `${p.name} ${kind}`]);
        if (kind === 'cut') { cut(p); until.set(p, now + 2000 + Math.random() * 45_000); }
        if (kind === 'quit' && !quit && p !== all[0] && now - start > 60_000) { quit = true; as(p, () => p.net.getState().suspend()); }
      }
      play(p, STEP);
      const sm = p.net.getState().match; const dg = sm ? digestOf(p, sm) : 0;
      if (moved.get(p)?.[0] !== dg) moved.set(p, [dg, now]);
      if (sm && process.env.BOL) { const bots = sm.game.players.map((x) => (x.isBot ? 1 : 0)).join(''); const f = forks.get(p) ?? forks.set(p, []).get(p)!; if (f[f.length - 1]?.[2] !== bots) f.push([Math.round((now - start) / 1000), sm.log.length, bots]); }
      if (process.env.TANI && sm && sm.game.phase !== 'ended' && now - moved.get(p)![1] > 150_000 && !dumped.has(p)) {
        dumped.add(p);
        const at = (q: Phone) => { const st = q.net.getState(); return { ad: q.name, koltuk: st.seat, hat: st.link, dinlen: st.resting, sessiz: Math.round((now - (moved.get(q)?.[1] ?? now)) / 1000), ui: [q.ui.key, now - q.ui.at], kesik: q.cut, bot: st.match?.game.players.map((x) => x.isBot), tur: st.match?.game.round, asama: st.match?.game.phase, emir: Object.keys(st.match?.game.orders ?? {}), kuyruk: st.scenes.length, son: st.match?.log.slice(-8), boy: st.match?.log.length, bek: as(q, () => st.awaited()) }; };
        fs.appendFileSync(process.env.TANI, JSON.stringify({ kim: p.name, ne: p.worstOn, iz: trail.slice(-14).map((x) => [Math.round((now - x[0]) / 1000), x[1]]), hepsi: all.map(at) }) + '\n');
      }
      const m = p.net.getState().match;
      if (!m || p.hidden || p.cut) { stuck.delete(p); continue; }
      const sum = digestOf(p, m);
      const old = stuck.get(p);
      if (!old || old.sum !== sum) stuck.set(p, { sum, at: now });
      else longest = Math.max(longest, now - old.at);
    }
    await wait(STEP);
  }
  world.loss = 0;
  // Herkes bağlanınca sonuç da herkeste aynı olur
  for (const p of all) { if (p.hidden) show(p, true); if (p.cut) mend(p); }
  for (let i = 0; i < 480; i++) { for (const p of all) play(p, STEP); await wait(STEP); }
  const ends = new Set(all.filter((p) => p.net.getState().match).map((p) => digestOf(p, p.net.getState().match!)));
  if (ends.size > 1 && process.env.BOL) {
    const logs = all.map((p) => p.net.getState().match?.log ?? []);
    const at = logs[0].findIndex((e, i) => logs.some((l) => l.length && JSON.stringify(l[i]) !== JSON.stringify(e)));
    fs.appendFileSync(process.env.BOL, JSON.stringify({ at, faz: all.map((p) => { const st = p.net.getState(); return [st.match?.game.phase, st.match?.game.round, st.link, st.scenes.length, st.match && digestOf(p, st.match), st.match?.rng.s, JSON.stringify(st.match?.known).length, p.ui.key, as(p, () => st.awaited())]; }), boy: logs.map((l) => l.length), ayri: logs.map((l) => l.slice(Math.max(0, at - 3), at + 12)), iz: trail.map((x) => [Math.round((x[0] - start) / 1000), x[1]]), an: all.map((p) => forks.get(p)), sure: (Date.now() - start) / 1000 }) + '\n');
  }
  return { split: ends.size > 1, longest: Math.round(longest / 1000), waits: all.map((p) => `${p.name}:${Math.round(p.worst / 1000)}s ${p.worstOn}`), minutes: Math.round((Date.now() - start) / 60_000), rounds: all.map((p) => p.net.getState().match?.game.round), phase: all.map((p) => p.net.getState().match?.game.phase), errors: all.map((p) => p.net.getState().error) };
}

it.each((process.env.F ?? 'none,loss,hide,cut,mix,quit').split(',').flatMap((f) => [[2, f], [3, f]] as [number, Fault][]))('%i telefon, %s', async (n, fault) => {
  for (let g = 0; g < Number(process.env.G ?? 1); g++) {
    reset();
    const all = await begin(n);
    const r = await run(all, fault, 60 * 60);
    if (process.env.OUT) fs.appendFileSync(process.env.OUT, `${n} ${fault} ${JSON.stringify(r)}\n`);
    expect(r.split).toBe(false);
    for (const p of all) {
      const { match, error } = p.net.getState();
      expect(error).toBeNull();
      if (match) expect(match.game.phase).toBe('ended'); // maçtan çıkanın maçı yoktur
      expect(p.worst).toBeLessThan(LIMIT_MS);
    }
    for (const p of all) as(p, () => p.net.getState().leave());
  }
}, 110_000);

/** İki telefonu aynı soruda buluşturur. */
async function atQuestion() {
  const all = await begin(2);
  const open = (p: Phone) => { const { match, seat, opened, scenes } = p.net.getState(); const d = p.mods.round.duelOf(match!, `p${seat}`); return !scenes.length && !!d && !d.result && !d.pick && !d.sides![`p${seat}`].answer && opened === p.mods.match.askedKey(match!); };
  for (let i = 0; i < 12_000 && !all.every(open); i++) { for (const p of all) if (!open(p)) play(p, STEP, 0); await wait(STEP); }
  expect(all.every(open)).toBe(true);
  return all;
}
const answered = (on: Phone, seat: number) => { const d = p0(on, seat); return !d || !!d.result || !!d.sides![`p${seat}`].answer; };
const p0 = (on: Phone, seat: number) => on.mods.round.duelOf(on.net.getState().match!, `p${seat}`);

it('testçinin yaşadığı: cevap verdim, rakip uygulamadan çıktı; sorunun süresi dolunca yol açılır ve bu sırada ne olduğu yazar', async () => {
  const [a, b] = await atQuestion();
  as(a, () => a.net.getState().answer(0, 3000));
  hide(b);
  await wait(1000);
  expect(as(a, () => a.net.getState().awaited())).toMatchObject([{ seat: 1, absent: true }]);
  await wait(36_000);
  expect(answered(a, 1)).toBe(true);
}, 60_000);

it('rakip ses vermeden kopsa da sorusu 45 saniyede kapanır', async () => {
  const [a, b] = await atQuestion();
  as(a, () => a.net.getState().answer(0, 3000));
  b.cut = true;
  await wait(45_000);
  expect(answered(a, 1)).toBe(true);
}, 60_000);

it('rakip menüye dönerse yerine hemen bot geçer', async () => {
  const [a, b] = await atQuestion();
  as(b, () => b.net.getState().suspend());
  await wait(1500);
  expect(a.net.getState().match!.game.players[1].isBot).toBe(true);
}, 60_000);

it('bağlantı yokken verilen cevap saklanır, bağlantı gelince gider', async () => {
  const [a, b] = await atQuestion();
  cut(a);
  as(a, () => { a.status?.('lost'); a.net.getState().answer(p0(a, 0)!.question.correctIndex, 4000); });
  expect(a.net.getState().queued).not.toBeNull();
  expect(answered(a, 0)).toBe(false);
  await wait(4000);
  mend(a);
  await wait(8000);
  expect(a.net.getState().queued).toBeNull();
  expect(answered(b, 0)).toBe(true);
}, 60_000);
