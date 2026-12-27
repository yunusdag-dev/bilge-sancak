/** Başkente giden yol: çevreyi sarma, kuşatma parası, ordunun dinlenmesi ve başkentlerin arası. Bir de soruların karışması. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameState } from '../types';
import { BANNERS } from '../data/banners';
import { questionsAt, difficultyOf } from '../data/questions';
import { REGIONS, REGION_MAP, SEA_ROUTES } from '../data/regions';
import { CAPITAL_GAP, CAPITAL_SIEGE } from '../config/gameBalance';
import { chooseBotAction, chooseBotCapital } from './botAI';
import { advance, applyResult, attackBlock, attackCost, attackableRegions, canSettle, computeResult, newGameState, setCapital, siegeRing } from './engine';
import { hash32, withRng } from './rng';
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
    expect(REGION_MAP.crimea.neighbors).not.toContain('pontus');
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
    const nextTurn = () => { do advance(g); while (g.currentPlayer !== 0); };
    nextTurn();
    expect(attackableRegions(g, 'p0')).toEqual([]);
    expect(attackBlock(g, 'p0', 'andalusia')).toBe('rest');
    nextTurn();
    expect(attackableRegions(g, 'p0')).toContain('andalusia');
  });
  it('dinlenen bot saldırmaz, parası varsa kale diker', () => {
    Object.assign(g.players[1], { gold: 1000, restUntil: g.round });
    g.currentPlayer = 1;
    expect(chooseBotAction(g, g.players[1]).type).toBe('build');
    g.players[1].gold = 0;
    expect(chooseBotAction(g, g.players[1]).type).toBe('pass');
  });
  it('başkentler arasında en az üç adım kalır; yalnızca tarihî başkentler iki adım olabilir', () => {
    expect(canSettle(g, 'p2', 'provence')).toBe(false); // Paris'e bitişik
    const homes = new Set(BANNERS.map((b) => b.home));
    for (let i = 0; i < 60; i++) withRng({ s: hash32(`yer${i}`) }, () => {
      const s = newGameState('1v5', BANNERS[i % 6].id, 'medium', 'normal');
      setCapital(s, 'p0', REGIONS[(i * 7) % REGIONS.length].id, 'tr'); // insan ilk başkenti istediği yere kurar
      for (const p of s.players.slice(1)) {
        const at = chooseBotCapital(s, p);
        expect(canSettle(s, p.id, at)).toBe(true);
        setCapital(s, p.id, at, 'tr');
      }
      const caps = s.players.map((p) => p.capitalId!);
      for (const a of caps) for (const b of caps) if (a < b) expect(steps(a, b), `${a}-${b}`).toBeGreaterThanOrEqual(homes.has(a) || homes.has(b) ? 2 : CAPITAL_GAP);
    });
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
