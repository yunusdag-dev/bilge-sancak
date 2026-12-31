/** Başkente giden yol: çevreyi sarma, kuşatma parası, ordunun dinlenmesi ve başkentlerin arası. Bir de soruların karışması. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameMode, GameState } from '../types';
import { BANNERS, getBanner, landsFor } from '../data/banners';
import { questionsAt, difficultyOf } from '../data/questions';
import { REGIONS, REGION_MAP, SEA_ROUTES } from '../data/regions';
import { CAPITAL_GAP, CAPITAL_ROOM, CAPITAL_SIEGE } from '../config/gameBalance';
import { chooseBotAction, chooseBotCapital, settleRest, toSettle } from './botAI';
import { applyResult, attackBlock, attackCost, attackableRegions, canSettle, computeResult, endRound, newGameState, setCapital, settleBlocks, siegeRing } from './engine';
import { hash32, random, withRng } from './rng';
import { openStage, startAttack } from './turn';

const right = { correct: true, timeMs: 1000, choice: 0 };
const wrong = { correct: false, timeMs: 1000, choice: 1 };
let g: GameState;
beforeEach(() => {
  g = newGameState('1v2', 'ottoman', 'medium', 'normal');
  g.players[1].bannerId = 'france';
  g.players[2].bannerId = 'mamluk';
  setCapital(g, 'p0', 'castile', 'tr');
  setCapital(g, 'p1', 'paris', 'tr');
  setCapital(g, 'p2', 'cairo', 'tr');
  for (const r of Object.values(g.regions)) if (!r.isCapital) r.owner = null; // sınamalar tek bölgeyle başlar
  g.phase = 'play';
  g.players[0].gold = 1000;
  g.regions.aquitaine.owner = 'p0';
});
const steps = (from: string, to: string) => {
  const d = new Map([[from, 0]]);
  for (const [id, k] of d) for (const n of REGION_MAP[id].neighbors) if (!d.has(n)) d.set(n, k + 1);
  return d.get(to)!;
};

/** Paris'in çevresinden kuşatmaya yetecek kadar bölgeyi p0'a verir. */
const surround = (n = CAPITAL_SIEGE.neighbors) => REGION_MAP.paris.neighbors.filter((id) => id !== 'aquitaine').slice(0, n - 1).forEach((id) => { g.regions[id].owner = 'p0'; });

describe('komşuluk', () => {
  it('uzun açık deniz yolu yoktur; kalan geçişler kısadır ve haritada çizilir', () => {
    expect(REGION_MAP.rome.neighbors).not.toContain('algiers');
    expect(REGION_MAP.crimea.neighbors).not.toContain('trabzon');
    for (const s of SEA_ROUTES) {
      expect(REGION_MAP[s.a].neighbors).toContain(s.b);
      expect(Math.hypot(s.from[0] - s.to[0], s.from[1] - s.to[1]), `${s.a}-${s.b}`).toBeLessThan(35);
    }
  });
  it('uzak bölgeye saldırı başlamaz ve hiçbir şey harcanmaz', () => {
    const before = structuredClone(g);
    expect(attackBlock(g, 'p0', 'moscow')).toBe('far');
    expect(startAttack(g, 'p0', 'moscow', false)).toBeNull();
    expect(g).toEqual(before);
  });
});

describe('başkente giden yol', () => {
  it('çevresinde yeterli bölge yokken başkente saldırılamaz', () => {
    expect(siegeRing(g, 'p0', 'paris')).toEqual({ have: 1, need: CAPITAL_SIEGE.neighbors });
    expect(attackBlock(g, 'p0', 'paris')).toBe('ring');
    expect(attackableRegions(g, 'p0')).not.toContain('paris');
    surround(CAPITAL_SIEGE.neighbors - 1);
    expect(attackBlock(g, 'p0', 'paris')).toBe('ring');
    surround();
    expect(attackBlock(g, 'p0', 'paris')).toBeNull();
  });
  it('kuşatma parası bir kez alınır; gedik açıkken yeniden ödenmez, kapanınca ödenir', () => {
    surround();
    const gold = () => g.players[0].gold;
    const before = gold();
    expect(startAttack(g, 'p0', 'paris', false)).not.toBeNull();
    expect(gold()).toBe(before - CAPITAL_SIEGE.cost);
    g.regions.paris.breach = 'p0';
    expect(attackCost(g, 'p0', 'paris')).toBe(0);
    startAttack(g, 'p0', 'paris', false);
    expect(gold()).toBe(before - CAPITAL_SIEGE.cost);
    g.regions.paris.breach = null;
    g.players[0].gold = CAPITAL_SIEGE.cost - 1;
    expect(attackBlock(g, 'p0', 'paris')).toBe('gold');
    expect(startAttack(g, 'p0', 'paris', false)).toBeNull();
    expect(attackCost(g, 'p0', 'andalusia')).toBe(0); // başkent olmayan bölge ücretsizdir
  });
  it('başkenti alan ordu sonraki turunda saldıramaz, bir tur sonra yeniden saldırır', () => {
    surround();
    Object.assign(g.regions.paris, { shields: 1, breach: 'p0' });
    const duel = openStage(g, startAttack(g, 'p0', 'paris', false)!);
    expect(applyResult(g, duel, computeResult(g, duel, right, wrong), 'tr').continues).toBe(false);
    expect(g.players[1].alive).toBe(false);
    endRound(g);
    expect(attackableRegions(g, 'p0')).toEqual([]);
    expect(attackBlock(g, 'p0', 'andalusia')).toBe('rest');
    endRound(g);
    expect(attackableRegions(g, 'p0')).toContain('andalusia');
  });
  it('dinlenen bot saldırmaz, parası varsa kale diker', () => {
    Object.assign(g.players[1], { gold: 1000, restUntil: g.round });
    expect(chooseBotAction(g, g.players[1]).type).toBe('build');
    g.players[1].gold = 0;
    expect(chooseBotAction(g, g.players[1]).type).toBe('pass');
  });
  it('başkent nereye kurulursa kurulsun devletler uzak, topraklar ayrık, başkentler köşede değil ve toprak sayısı tam', () => {
    for (let i = 0; i < 180; i++) withRng({ s: hash32(`yer${i}`) }, () => {
      const s = newGameState(`1v${(i % 5) + 1}` as GameMode, BANNERS[i % 6].id, 'medium', 'normal');
      // Üç maçtan birinde herkesi "oyuncu" rastgele yerleştirir, birinde yalnızca kendini, birinde hiç kimseyi
      for (let p = toSettle(s)[0]; p && (i % 3 === 0 || (i % 3 === 1 && p.id === 'p0')); [p] = toSettle(s)) {
        const open = Object.keys(s.regions).filter((id) => canSettle(s, p.id, id));
        expect(open.length).toBeGreaterThan(0);
        setCapital(s, p.id, open[Math.floor(random() * open.length)], 'tr');
      }
      settleRest(s, 'tr');
      for (const p of s.players) {
        const label = `${i} ${p.bannerId} ${p.capitalId}`;
        const mine = Object.keys(s.regions).filter((id) => s.regions[id].owner === p.id);
        expect(mine.length, label).toBe(landsFor(getBanner(p.bannerId), s.players.length).length + 1);
        expect(REGION_MAP[p.capitalId!].neighbors.length, label).toBeGreaterThanOrEqual(CAPITAL_ROOM);
        for (const id of mine) for (const n of REGION_MAP[id].neighbors) expect([null, p.id], `${label} ${id}-${n}`).toContain(s.regions[n].owner);
        for (const q of s.players) if (p.id < q.id) expect(steps(p.capitalId!, q.capitalId!), `${label} ${q.capitalId}`).toBeGreaterThanOrEqual(CAPITAL_GAP.historic);
      }
    });
  }, 30_000);
  it('köşeye, dolu yere ve başka devletin dibine başkent kurulamaz', () => {
    const s = newGameState('1v1', 'ottoman', 'medium', 'normal');
    setCapital(s, 'p0', 'istanbul', 'tr');
    const blocks = settleBlocks(s, 'p1');
    expect(blocks).toMatchObject({ istanbul: 'taken', bursa: 'taken', ankara: 'close' });
    const corner = REGIONS.find((r) => r.neighbors.length < CAPITAL_ROOM && !s.regions[r.id].owner)!;
    expect(blocks[corner.id]).toBe('room');
  });
  it('tarihî başlangıçta kimse ilk turda rakip başkente saldıramaz', () => {
    const s = newGameState('1v5', 'ottoman', 'medium', 'normal');
    for (const p of s.players) { setCapital(s, p.id, chooseBotCapital(s, p), 'tr'); p.gold = 5000; }
    s.phase = 'play';
    for (const p of s.players) for (const q of s.players) if (p !== q) expect(attackBlock(s, p.id, q.capitalId!)).not.toBeNull();
  });
});

describe('soruların karışması', () => {
  const base = { attackerId: 'p0', regionId: 'andalusia', fromId: 'castile', stage: 1, siege: false };
  it('sorular tükenene dek tekrarlanmaz; bitince az önce sorulan hemen dönmez, aynı kategori art arda gelmez', () => {
    const asked: string[] = [];
    let twice = 0;
    let last = '';
    for (let i = 0; i < 400; i++) {
      const { question } = openStage(g, base);
      const same = asked.filter((id) => difficultyOf(id) === question.difficulty);
      const pool = questionsAt().filter((q) => q.difficulty === question.difficulty).length;
      expect(same.slice(-Math.floor(pool / 2) + 1)).not.toContain(question.id);
      if (same.length < pool) expect(same).not.toContain(question.id);
      if (question.category === last) twice++;
      last = question.category;
      asked.push(question.id);
    }
    expect(twice).toBe(0);
  });
  it('her maç farklı sırayla başlar', () => {
    const first = (seed: number) => withRng({ s: seed }, () => {
      const s = structuredClone(g);
      return Array.from({ length: 8 }, () => openStage(s, base).question.id).join();
    });
    expect(new Set([1, 2, 3, 4, 5, 6].map(first)).size).toBe(6);
    expect(first(9)).toBe(first(9)); // aynı seed: iki telefon aynı soruları görür
  });
  it('şıkların yeri değişir, doğru cevap aynı kalır', () => {
    const bank = new Map(questionsAt().map((q) => [q.id, q]));
    const at = [0, 0, 0, 0];
    for (let i = 0; i < 400; i++) {
      const { question: q } = openStage(g, base);
      const src = bank.get(q.id)!;
      expect(q.options[q.correctIndex]).toBe(src.options[src.correctIndex]);
      expect([...q.options].sort()).toEqual([...src.options].sort());
      at[q.correctIndex]++;
    }
    for (const n of at) expect(n).toBeGreaterThan(60);
  });
});
