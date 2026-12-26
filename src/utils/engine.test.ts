import { beforeEach, describe, expect, it } from 'vitest';
import type { DuelState, GameState } from '../types';
import { REALMS, GREAT_CITIES } from '../data/realms';
import { REALM_REGIONS, REGIONS, REGION_MAP } from '../data/regions';
import { chooseBotAction, chooseBotCapital, botAnswer } from './botAI';
import {
  advance, applyResult, attackableRegions, build, canBuild, computeResult, duelSeconds, fireCatapult, fortressCost,
  heldRealms, incomeOf, newGameState, setCapital,
} from './engine';
import { DUEL_SECONDS, FORTRESS_COST, INCOME_PER_REGION } from './rules';

const right = { correct: true, timeMs: 1000, choice: 0 };
const wrong = { correct: false, timeMs: 1000, choice: 1 };
const question = { id: 'x', difficulty: 'medium', correctIndex: 0 } as unknown as DuelState['question'];
const duelOn = (g: GameState, regionId: string, extra: Partial<DuelState> = {}): DuelState => ({
  attackerId: 'p0', defenderId: g.regions[regionId].owner, regionId, fromId: 'istanbul', stage: 1,
  siege: g.regions[regionId].hasFortress, seconds: 12, removed: [], used: [], question,
  botResult: null, botId: null, result: null, ...extra,
});
const fight = (g: GameState, regionId: string, a: typeof right, d: typeof right | null = wrong) => {
  const duel = duelOn(g, regionId);
  const res = computeResult(g, duel, a, d);
  return { res, ...applyResult(g, duel, res, 'tr') };
};

const over = (s: GameState) => s.phase === 'ended';

let g: GameState;
beforeEach(() => {
  g = newGameState('1v1', 'sun', 'medium', 'normal');
  setCapital(g, 'p0', 'istanbul', 'tr');
  setCapital(g, 'p1', 'paris', 'tr');
  g.phase = 'play';
});

describe('harita', () => {
  it('her bölge tanımlı bir diyarda ve haritanın tamamı birbirine bağlı', () => {
    expect(Object.values(REALM_REGIONS).flat().length).toBe(REGIONS.length);
    const seen = new Set(['istanbul']);
    for (const id of seen) for (const n of REGION_MAP[id].neighbors) seen.add(n);
    expect(seen.size).toBe(REGIONS.length);
  });
  it('komşuluk karşılıklı, büyük şehirler gerçek', () => {
    for (const r of REGIONS) for (const n of r.neighbors) expect(REGION_MAP[n].neighbors).toContain(r.id);
    for (const c of GREAT_CITIES) expect(REGION_MAP[c]).toBeDefined();
  });
});

describe('kuşatma', () => {
  beforeEach(() => { g.regions.aegean = { owner: 'p1', shields: 1, hasFortress: true, isCapital: false }; });

  it('ilk doğru cevap yalnızca kaleyi yıkar, ikincisi bölgeyi alır', () => {
    const first = fight(g, 'aegean', right);
    expect(first.res.outcome).toBe('fortressBroken');
    expect(first.continues).toBe(true);
    expect(g.regions.aegean).toMatchObject({ owner: 'p1', hasFortress: false });
    const second = fight(g, 'aegean', right);
    expect(second.continues).toBe(false);
    expect(g.regions.aegean.owner).toBe('p0');
  });
  it('ikinci soru kaçarsa kale yıkık kalır, bölge el değiştirmez', () => {
    fight(g, 'aegean', right);
    expect(fight(g, 'aegean', wrong, right).continues).toBe(false);
    expect(g.regions.aegean).toMatchObject({ owner: 'p1', hasFortress: false });
  });
  it('ilk soru kaçarsa kale ayakta kalır', () => {
    fight(g, 'aegean', wrong, right);
    expect(g.regions.aegean).toMatchObject({ owner: 'p1', hasFortress: true });
  });
  it('mancınık kaleyi yıkar ve jokeri harcar; kalesiz bölgede harcanmaz', () => {
    g.players[0].jokers.catapult = 1;
    expect(fireCatapult(g, 'p0', 'central')).toBe(false);
    expect(fireCatapult(g, 'p0', 'aegean')).toBe(true);
    expect(g.players[0].jokers.catapult).toBe(0);
    expect(fight(g, 'aegean', right).res.outcome).toBe('captured');
  });
});

describe('başkent', () => {
  it('kalkandan sonra düşer; sahibi elenir, toprakları tarafsız kalır', () => {

    g.regions.rome.owner = 'p1';
    expect(fight(g, 'paris', right).res.outcome).toBe('shieldDown');
    expect(g.regions.paris.owner).toBe('p1');
    expect(fight(g, 'paris', right).res.outcome).toBe('capitalFell');
    expect(g.regions.paris.owner).toBe('p0');
    expect(g.players[1].alive).toBe(false);
    expect(g.regions.rome.owner).toBeNull();
    advance(g);
    expect(g).toMatchObject({ phase: 'ended', winnerId: 'p0' });
  });
});

describe('diyar bonusu', () => {
  const take = (realm: string) => REALM_REGIONS[realm].forEach((id) => { g.regions[id].owner = 'p0'; });

  it('diyar yalnızca tamamı alınınca altın verir', () => {
    for (const realm of REALMS) {
      const fresh = newGameState('1v1', 'sun', 'medium', 'normal');
      const ids = REALM_REGIONS[realm.id];
      ids.slice(1).forEach((id) => { fresh.regions[id].owner = 'p0'; });
      expect(heldRealms(fresh, 'p0')).toEqual([]);
      const before = incomeOf(fresh, 'p0');
      fresh.regions[ids[0]].owner = 'p0';
      expect(heldRealms(fresh, 'p0')[0].id).toBe(realm.id);
      expect(incomeOf(fresh, 'p0') - before).toBeGreaterThanOrEqual(realm.gold + INCOME_PER_REGION);
    }
  });
  it('son bölge alınınca haber verir', () => {
    take('anatolia');
    const last = REALM_REGIONS.anatolia.find((id) => id !== 'istanbul')!;
    g.regions[last].owner = null;
    expect(fight(g, last, right, null).gained).toBe('anatolia');
  });
  it('kale indirimi ve ek süre işler', () => {
    take('anatolia');
    take('arabia');
    expect(fortressCost(g, 'p0')).toBeLessThan(FORTRESS_COST);
    expect(duelSeconds(g, 'p0')).toBeGreaterThan(DUEL_SECONDS);
  });
  it('joker hediyesi üç turda bir gelir', () => {
    take('rumelia');
    g.currentPlayer = 1;
    g.round = 2;
    advance(g);
    expect(g.players[0].jokers.catapult).toBe(1);
  });
});

it('çift altın jokeri ödülü ikiye katlar', () => {
  const gold = (used: DuelState['used']) => computeResult(g, duelOn(g, 'aegean', { used }), right, null).gold.p0;
  expect(gold(['double'])).toBe(gold([]) * 2);
});

it('kale altın harcar ve aynı yere ikinci kez dikilemez', () => {
  g.players[0].gold = 1000;
  build(g, 'istanbul', 'tr');
  expect(g.players[0].gold).toBe(1000 - FORTRESS_COST);
  g.currentPlayer = 0;
  expect(canBuild(g, 'istanbul')).toBe(false);
});

it('tüm oyuncular bot gibi oynarsa 40 maç da kurallara uygun biter', () => {
  for (let i = 0; i < 40; i++) {
    const s = newGameState('1v3', 'sun', 'hard', 'normal');
    for (const p of s.players) setCapital(s, p.id, p.id === 'p0' ? 'istanbul' : chooseBotCapital(s), 'tr');
    s.phase = 'play';
    for (let turn = 0; !over(s); turn++) {
      expect(turn).toBeLessThan(500);
      const p = s.players[s.currentPlayer];
      const act = chooseBotAction(s, { ...p, botLevel: 'medium' });
      if (act.type === 'build') {
        expect(canBuild(s, act.regionId)).toBe(true);
        build(s, act.regionId, 'tr');
      } else if (act.type === 'attack') {
        expect(attackableRegions(s, p.id)).toContain(act.regionId);
        for (let go = true; go;) {
          const duel = duelOn(s, act.regionId, { attackerId: p.id });
          const d = duel.defenderId ? botAnswer('medium', question) : null;
          go = applyResult(s, duel, computeResult(s, duel, botAnswer('medium', question), d), 'tr').continues;
        }
        advance(s);
      } else advance(s);
      for (const q of s.players) expect(q.gold).toBeGreaterThanOrEqual(0);
    }
    expect(s.winnerId).not.toBeNull();
  }

});
