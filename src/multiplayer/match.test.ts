import { expect, it } from 'vitest';
import { applyMove, createMatch, digest, replay, uniqueBanners, type Match, type MatchConfig, type Move } from './match';
import { any, mayAct, randomMove } from './testkit';
import { attackableRegions } from '../utils/engine';
import { duelOf } from '../utils/round';
import { BANNERS } from '../data/banners';

const cfg = (seed: number, humans = 2, bots = 2): MatchConfig => ({ seed, banners: BANNERS.slice(0, humans).map((b) => b.id), bots, length: 'short', qv: 1 });
const seats = (m: Match) => m.cfg.banners.map((_, i) => i).filter((i) => mayAct(m, i));
/** Sırası gelen birinin geçerli bir hamlesi. */
function step(m: Match): [number, Move] {
  for (let i = 0; i < 200; i++) {
    const seat = any(seats(m));
    const mv = randomMove(m, seat);
    if (applyMove(m, seat, mv, 'tr')) return [seat, mv];
  }
  throw new Error('kimse hamle yapamıyor');
}

let allRaces = 0;
/**
 * Gerçek telefonlar gibi: herkes yalnızca kendi ekranına bakıp oynar, hamlesi ötekilere gecikmeyle ulaşır.
 * Aynı kişinin hamleleri sırayla gelir; iki ayrı kişininkiler herhangi bir sırada gelebilir.
 */
it.each([[1, 2, 0], [2, 2, 0], [3, 2, 2], [4, 2, 4], [5, 3, 0], [6, 3, 3], [7, 4, 2], [8, 6, 0]])('seed %i (%i insan, %i bot): hamleler karışık sırayla ulaşsa da herkes aynı maçı görür', (seed, humans, bots) => {
  const phones = Array.from({ length: humans }, () => createMatch(cfg(seed, humans, bots)));
  const inbox = phones.map(() => phones.map(() => [] as Move[])); // [alıcı][gönderen]
  let parallel = 0;
  let races = 0;
  for (let i = 0; ; i++) {
    expect(i).toBeLessThan(60_000);
    const letters = inbox.flatMap((from, to) => from.flatMap((q, seat) => (q.length ? [[to, seat]] : [])));
    const actors = phones.flatMap((m, s) => (mayAct(m, s) ? [s] : []));
    if (!letters.length && !actors.length) break;
    if (letters.length && (!actors.length || Math.random() < 0.6)) {
      const [to, seat] = any(letters);
      if (applyMove(phones[to], seat, JSON.parse(JSON.stringify(inbox[to][seat][0])), to % 2 ? 'en' : 'tr')) inbox[to][seat].shift();
      else expect(humans, 'iki kişide hamle hiçbir zaman erken gelmez').toBeGreaterThan(2);
    } else {
      const s = any(actors);
      const mv = randomMove(phones[s], s);
      if (!applyMove(phones[s], s, mv, 'tr')) continue;
      inbox.forEach((from, to) => { if (to !== s) from[s].push(mv); });
      if (phones[s].duels.length > 1) parallel++;
      if (phones[s].duels.some((d) => d.contest)) races++;
    }
    if (!inbox.flat().some((q) => q.length)) for (const m of phones) expect(digest(m)).toBe(digest(phones[0]));
  }
  for (const m of phones) {
    expect(m.game.phase).toBe('ended');
    expect(m.game.winnerId).toBe(phones[0].game.winnerId);
    expect(digest(m)).toBe(digest(phones[0]));
    expect(digest(replay(m.cfg, m.log, 'tr')!)).toBe(digest(m)); // kopup dönen de aynı yere gelir
  }
  expect(parallel).toBeGreaterThan(0); // aynı anda süren savaşlar gerçekten denendi
  allRaces += races;
});

it('yukarıdaki maçlarda aynı yere saldırı da gerçekten yaşandı', () => { expect(allRaces).toBeGreaterThan(0); }); // sayı şansa bağlı; kuralın kendisi round.test.ts'te sınanır

it('emir gizli kalır: son emir gelmeden harita, para ve savaş değişmez', () => {
  const m = createMatch(cfg(31, 2, 0));
  while (m.game.phase === 'pickCapital') step(m);
  const before = structuredClone(m.game);
  const to = attackableRegions(m.game, 'p0')[0];
  expect(applyMove(m, 0, ['a', to, 0], 'tr')).toEqual([]);
  expect({ ...m.game, orders: {} }).toEqual(before);
  expect(m.duels).toEqual([]);
  expect(applyMove(m, 0, ['p'], 'tr')).toBeNull(); // emir verildikten sonra değişmez
  expect(applyMove(m, 0, ['s', 'fifty'], 'tr')).toBeNull();
  const scenes = applyMove(m, 1, ['p'], 'tr')!;
  expect(scenes[0]).toMatchObject({ kind: 'reveal', orders: expect.arrayContaining([expect.objectContaining({ id: 'p0', order: { type: 'attack', regionId: to, catapult: false } })]) });
  expect(duelOf(m, 'p0')?.regionId).toBe(to);
});

it('sırası gelmeyen, bot adına veya geçersiz hamle reddedilir ve maç değişmez', () => {
  const m = createMatch(cfg(7));
  const before = digest(m);
  for (const [seat, mv] of [[1, ['c', 'istanbul']], [2, ['c', 'istanbul']], [0, ['c', 'yok']], [0, ['p']], [0, ['q', 0, 1]], [9, ['p']]] as [number, Move][]) {
    expect(applyMove(m, seat, mv, 'tr')).toBeNull();
  }
  expect(digest(m)).toBe(before);
});

it('kopan oyuncunun yerine bot oynar, dönünce geri alır', () => {
  const m = createMatch(cfg(11));
  applyMove(m, 0, ['c', 'istanbul'], 'tr');
  expect(applyMove(m, 1, ['t'], 'tr')).not.toBeNull(); // başkent seçmeden koptu
  expect(m.game.phase).toBe('play');
  expect(m.game.players[1].isBot).toBe(true);
  expect(applyMove(m, 1, ['u'], 'tr')).not.toBeNull();
  expect(m.game.players[1].isBot).toBe(false);
  expect(digest(replay(m.cfg, m.log, 'tr')!)).toBe(digest(m));
});

it('rakip emrini vermeden koparsa bekleyen oyuncu kilitlenmez: emirler açılır', () => {
  const m = createMatch(cfg(12, 2, 0));
  while (m.game.phase === 'pickCapital') step(m);
  applyMove(m, 0, ['p'], 'tr');
  expect(m.game.round).toBe(1);
  expect(applyMove(m, 1, ['t'], 'tr')![0].kind).toBe('reveal');
  expect(m.game.round > 1 || m.duels.length > 0).toBe(true);
});

it('herhangi bir anda kopan ve dönen oyuncular maçı kilitlemez', () => {
  for (let seed = 500; seed < 540; seed++) {
    const a = createMatch(cfg(seed, 2 + (seed % 2), seed % 3));
    let steps = 0;
    while (a.game.phase !== 'ended') {
      expect(++steps).toBeLessThan(6000);
      const seat = any(a.cfg.banners.map((_, i) => i));
      if (a.game.players[seat].isBot && Math.random() < 0.5) applyMove(a, seat, ['u'], 'tr');
      else if (Math.random() < 0.08 && a.game.players.filter((p) => !p.isBot).length > 1) applyMove(a, seat, ['t'], 'tr');
      if ((a.game.phase as string) === 'ended') break;
      if (seats(a).length) step(a);
      else for (const s of a.cfg.banners.keys()) applyMove(a, s, ['u'], 'tr');
    }
    expect(digest(replay(a.cfg, a.log, 'tr')!)).toBe(digest(a));
  }
}, 30_000);

it('aynı sancağı seçenlere farklı sancak verilir', () => {
  const out = uniqueBanners(['ottoman', 'ottoman', 'yok']);
  expect(new Set(out).size).toBe(3);
  expect(out[0]).toBe('ottoman');
});

it('kopan oyuncu geri dönünce rakibi soruyu değiştirse de düello sonuçlanır', () => {
  const m = createMatch(cfg(21));
  applyMove(m, 0, ['c', 'istanbul'], 'tr');
  applyMove(m, 1, ['c', 'paris'], 'tr');
  const near = attackableRegions(m.game, 'p0')[0];
  m.game.regions[near].owner = 'p1';
  applyMove(m, 1, ['t'], 'tr'); // koptu, yerine bot geçti
  Object.assign(m.game.players[1], { gold: 0, restUntil: m.game.round }); // bot sefere çıkmasın, yerini korusun
  expect(applyMove(m, 0, ['a', near, 0], 'tr')).not.toBeNull();
  const now = () => duelOf(m, 'p0')!;
  if (!now().contest) {
    expect(now().botResult).not.toBeNull();
    applyMove(m, 1, ['u'], 'tr'); // soru açıkken döndü
    expect(applyMove(m, 0, ['j', 'swap'], 'tr')).not.toBeNull();
    expect(now().botResult).not.toBeNull();
  }
  expect(applyMove(m, 0, ['q', 1, 2000], 'tr')).not.toBeNull();
});

it('uydurma joker adıyla altın ya da joker kazanılamaz', () => {
  const m = createMatch(cfg(5, 2, 0));
  while (m.game.phase === 'pickCapital') step(m);
  const before = digest(m);
  for (const bad of ['__proto__', 'constructor', 'yok']) expect(applyMove(m, 0, ['s', bad] as unknown as Move, 'tr')).toBeNull();
  expect(digest(m)).toBe(before);
  expect(Number.isFinite(m.game.players[0].gold)).toBe(true);
});
