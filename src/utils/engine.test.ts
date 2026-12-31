import { beforeEach, describe, expect, it } from 'vitest';
import type { DuelState, GameState } from '../types';
import { BANNERS, getBanner } from '../data/banners';
import { REALMS, GREAT_CITIES } from '../data/realms';
import { REALM_REGIONS, REGIONS, REGION_MAP } from '../data/regions';
import { chooseBotCapital, settleRest } from './botAI';
import { vassalCount,
  applyResult, build, canBuild, computeResult, headStart, endRound, fireCatapult, joinVassal, fortressCost, frontRunner,
  answersNeeded, heldRealms, incomeOf, newGameState, pickDifficulty, raid, regionCount, setCapital, siegePhase,
} from './engine';
import { TRACKS } from './music';
import { CAPITAL_LOOT, FORTRESS_COST, FRONT_RUNNER, GARRISON_SHIELDS, INCOME_PER_REGION, RAID_GOLD } from '../config/gameBalance';

const right = { correct: true, timeMs: 1000, choice: 0 };
const wrong = { correct: false, timeMs: 1000, choice: 1 };
const question = { id: 'x', difficulty: 'medium', correctIndex: 0 } as unknown as DuelState['question'];
const duelOn = (g: GameState, regionId: string, extra: Partial<DuelState> = {}): DuelState => ({
  attackerId: 'p0', defenderId: g.regions[regionId].owner, regionId, fromId: 'istanbul', stage: 1, phase: siegePhase(g, extra.attackerId ?? 'p0', regionId),
  siege: g.regions[regionId].hasFortress, seconds: 12, removed: [], used: [], question,
  botResult: null, botId: null, result: null, ...extra,
});
const fight = (g: GameState, regionId: string, a: typeof right, d: typeof right | null = wrong, extra: Partial<DuelState> = {}) => {
  const duel = duelOn(g, regionId, extra);
  const res = computeResult(g, duel, a, d);
  return { res, ...applyResult(g, duel, res, 'tr') };
};

let g: GameState;
beforeEach(() => {
  g = newGameState('1v1', 'france', 'medium', 'normal');
  setCapital(g, 'p0', 'istanbul', 'tr');
  setCapital(g, 'p1', 'paris', 'tr');
  for (const r of Object.values(g.regions)) if (!r.isCapital) r.owner = null; // sınamalar tek bölgeyle başlar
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
  beforeEach(() => { g.regions.bursa = { owner: 'p1', shields: 1, hasFortress: true, isCapital: false }; });

  it('kaleli bölge üç doğru ister: kale, gedik, fetih', () => {
    expect(answersNeeded(g, 'p0', 'bursa')).toBe(3);
    const first = fight(g, 'bursa', right);
    expect(first.res.outcome).toBe('fortressBroken');
    expect(first.continues).toBe(true);
    expect(g.regions.bursa).toMatchObject({ owner: 'p1', hasFortress: false });
    const second = fight(g, 'bursa', right, wrong, { stage: 2 });
    expect(second.res.outcome).toBe('breached');
    expect(second.continues).toBe(true);
    expect(g.regions.bursa.owner).toBe('p1');
    expect(fight(g, 'bursa', right, wrong, { stage: 3 }).continues).toBe(false);
    expect(g.regions.bursa.owner).toBe('p0');
  });
  it('ikinci soru kaçarsa kale yıkık kalır, bölge el değiştirmez', () => {
    fight(g, 'bursa', right);
    expect(fight(g, 'bursa', wrong, right).continues).toBe(false);
    expect(g.regions.bursa).toMatchObject({ owner: 'p1', hasFortress: false });
  });
  it('ilk soru kaçarsa kale ayakta kalır', () => {
    fight(g, 'bursa', wrong, right);
    expect(g.regions.bursa).toMatchObject({ owner: 'p1', hasFortress: true });
  });
  it('mancınık kaleyi yıkar ve jokeri harcar; kalesiz bölgede harcanmaz', () => {
    g.players[0].jokers.catapult = 1;
    expect(fireCatapult(g, 'p0', 'ankara')).toBe(false);
    expect(fireCatapult(g, 'p0', 'bursa')).toBe(true);
    expect(g.players[0].jokers.catapult).toBe(0);
    expect(fight(g, 'bursa', right).res.outcome).toBe('breached');
    expect(fight(g, 'bursa', right).res.outcome).toBe('captured');
  });
});

describe('gedik', () => {
  it('tarafsız bölge de tek doğruyla alınmaz', () => {
    expect(fight(g, 'bursa', right, null).res.outcome).toBe('breached');
    expect(g.regions.bursa.owner).toBeNull();
    expect(fight(g, 'bursa', right, null, { stage: 2 }).res.outcome).toBe('captured');
    expect(g.regions.bursa).toMatchObject({ owner: 'p0', shields: 1, breach: null });
  });
  it('ikinci soru kaçarsa gedik kalır ve sonraki saldırıda tek doğru yeter; o da kaçarsa kapanır', () => {
    fight(g, 'bursa', right, null);
    fight(g, 'bursa', wrong, null, { stage: 2 });
    expect(answersNeeded(g, 'p0', 'bursa')).toBe(1);
    expect(answersNeeded(g, 'p1', 'bursa')).toBe(2); // gedik yalnızca açana yarar
    fight(g, 'bursa', wrong, null);
    expect(answersNeeded(g, 'p0', 'bursa')).toBe(2);
  });
  it('seçkin birlik zor soru getirir, alınan bölge korunaklı olur', () => {
    fight(g, 'bursa', right, null);
    expect(pickDifficulty(g, 'p0', 'bursa', 'storm', 'elite')).toBe('hard');
    fight(g, 'bursa', right, null, { stage: 2, tactic: 'elite' });
    expect(g.regions.bursa).toMatchObject({ owner: 'p0', shields: GARRISON_SHIELDS });
  });
  it('gedik sorusu yarım, fetih sorusu tam altın verir', () => {
    const pay = (phase: DuelState['phase']) => computeResult(g, duelOn(g, 'bursa', { phase }), right, null).gold.p0;
    expect(Math.abs(pay('storm') - pay('breach') * 2)).toBeLessThanOrEqual(5);
  });
  it('yağma altını sahibinden alır, bölge kalır, gedik kapanır; altın eksiye düşmez', () => {
    g.regions.bursa.owner = 'p1';
    fight(g, 'bursa', right);
    g.players[1].gold = 40;
    const before = g.players[0].gold;
    raid(g, duelOn(g, 'bursa'), 'tr');
    expect(g.players[0].gold).toBe(before + RAID_GOLD);
    expect(g.players[1].gold).toBe(0);
    expect(g.regions.bursa).toMatchObject({ owner: 'p1', breach: null });
  });
  it('kale dikmek gediği kapatır', () => {
    Object.assign(g.regions.istanbul, { breach: 'p1' });
    g.players[0].gold = 1000;
    build(g, 'p0', 'istanbul', 'tr');
    expect(siegePhase(g, 'p1', 'istanbul')).toBe('fort');
    expect(g.regions.istanbul.breach).toBeNull();
  });
});

describe('başkent', () => {
  it('tek hamlede üç doğru ister: gedik, iç kale, taht', () => {
    expect(answersNeeded(g, 'p0', 'paris')).toBe(3);
    for (const [k, outcome] of (['breached', 'shieldDown', 'capitalFell'] as const).entries()) {
      const step = fight(g, 'paris', right, wrong, { stage: k + 1 });
      expect(step.res.outcome).toBe(outcome);
      expect(step.continues).toBe(k < 2);
    }
    expect(g.players[1].alive).toBe(false);
  });
  it('kırılan iç kale onarılmaz: yarım kalan kuşatma kaldığı yerden sürer', () => {
    fight(g, 'paris', right);
    fight(g, 'paris', right, wrong, { stage: 2 });
    expect(fight(g, 'paris', wrong, right, { stage: 3 }).continues).toBe(false);
    expect(answersNeeded(g, 'p0', 'paris')).toBe(1);
    fight(g, 'paris', wrong, right); // eski gedikten gelen hücum da püskürtülür: gedik kapanır
    expect(answersNeeded(g, 'p0', 'paris')).toBe(2);
  });
  it('taht sorusu asla kolay çıkmaz; adımlar giderek zorlaşır', () => {
    const roll = (phase: 'breach' | 'keep' | 'storm') => Array.from({ length: 2000 }, () => pickDifficulty(g, 'p0', 'paris', phase));
    const hard = (phase: 'breach' | 'keep' | 'storm') => roll(phase).filter((d) => d === 'hard').length;
    expect(roll('storm')).not.toContain('easy');
    expect(hard('keep')).toBeGreaterThan(hard('breach'));
    expect(hard('storm')).toBeGreaterThan(hard('keep'));
  });
  it('bota karşı doğru cevap hiç boşa gitmez; iki insan yarışınca hızlı olan kazanır', () => {
    const slow = { ...right, timeMs: 11000 };
    const wins = () => computeResult(g, duelOn(g, 'paris'), slow, right).attackerWins;
    expect(wins()).toBe(true);
    g.players[1].isBot = false;
    expect(wins()).toBe(false);
    Object.assign(g.players[0], { isBot: true }); // bot saldırıyor, insan biliyor: savunma tutar
    expect(computeResult(g, duelOn(g, 'paris'), right, slow).attackerWins).toBe(false);
  });
  it('arayı açan oyuncuya saldırı soruları zorlaşır; yolculukta bölümün zorluğu geçerlidir', () => {
    const hard = () => Array.from({ length: 2000 }, () => pickDifficulty(g, 'p0', 'bursa', 'breach')).filter((d) => d === 'hard').length;
    expect(frontRunner(g)).toBeNull();
    const even = hard();
    for (const id of REALM_REGIONS.anatolia) if (id !== 'bursa') g.regions[id].owner = 'p0';
    expect(frontRunner(g)).toBeNull(); // ilk turlarda sayılmaz
    g.round = FRONT_RUNNER.fromRound;
    expect(frontRunner(g)?.id).toBe('p0');
    expect(hard()).toBeGreaterThan(even * 1.8);
    g.chapter = 'anadolu';
    expect(hard()).toBeLessThan(even * 1.8);
  });
  it('düşen başkentin hazinesinden pay gelir, üst sınırı aşmaz', () => {
    Object.assign(g.regions.paris, { shields: 1, breach: 'p0' });
    g.players[1].gold = 10000;
    const before = g.players[0].gold;
    const { res } = fight(g, 'paris', right);
    expect(g.players[0].gold).toBe(before + res.gold.p0 + CAPITAL_LOOT.max);
  });
  it('düşünce sahibi elenir, toprakları tarafsız kalır', () => {
    g.regions.rome.owner = 'p1';
    expect(fight(g, 'paris', right).res.outcome).toBe('breached');
    expect(fight(g, 'paris', right).res.outcome).toBe('shieldDown');
    expect(g.regions.paris.owner).toBe('p1');
    expect(fight(g, 'paris', right).res.outcome).toBe('capitalFell');
    expect(g.regions.paris.owner).toBe('p0');
    expect(g.players[1].alive).toBe(false);
    expect(g.regions.rome.owner).toBeNull();
    endRound(g);
    expect(g).toMatchObject({ phase: 'ended', winnerId: 'p0' });
  });
});

describe('diyar bonusu', () => {
  const take = (realm: string) => REALM_REGIONS[realm].forEach((id) => { g.regions[id].owner = 'p0'; });

  it('diyar yalnızca tamamı alınınca altın verir', () => {
    for (const realm of REALMS) {
      const fresh = newGameState('1v1', 'france', 'medium', 'normal');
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
    fight(g, last, right, null);
    expect(fight(g, last, right, null, { stage: 2 }).gained).toBe('anatolia');
  });
  it('kale indirimi ve ek süre işler', () => {
    take('anatolia');
    take('arabia');
    expect(fortressCost(g, 'p0')).toBeLessThan(FORTRESS_COST);
    expect(headStart(g, 'p0')).toBeGreaterThan(0);
  });
  it('joker hediyesi üç turda bir gelir', () => {
    take('rumelia');
    g.round = 2;
    endRound(g);
    expect(g.players[0].jokers.catapult).toBe(1);
  });
});

it('çift altın jokeri ödülü ikiye katlar', () => {
  const gold = (used: DuelState['used']) => computeResult(g, duelOn(g, 'bursa', { used }), right, null).gold.p0;
  expect(gold(['double'])).toBe(gold([]) * 2);
});

it('kale altın harcar ve aynı yere ikinci kez dikilemez', () => {
  g.players[0].gold = 1000;
  build(g, 'p0', 'istanbul', 'tr');
  expect(g.players[0].gold).toBe(1000 - FORTRESS_COST);
  expect(canBuild(g, 'p0', 'istanbul')).toBe(false);
});

describe('devletler', () => {
  const as = (bannerId: string, rival = 'france') => {
    const s = newGameState('1v1', bannerId, 'medium', 'normal');
    s.players[1].bannerId = rival;
    return s;
  };
  it('altı devletin verisi tutarlıdır', () => {
    expect(BANNERS).toHaveLength(6);
    expect(new Set(BANNERS.map((b) => b.perk.category)).size).toBe(6);
    expect(new Set(BANNERS.map((b) => b.home)).size).toBe(6);
    expect(BANNERS.map((b) => TRACKS[b.track].id)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const b of BANNERS) for (const id of [b.home, ...b.lands]) expect(REGION_MAP[id], id).toBeDefined();
    const lands = BANNERS.flatMap((b) => [b.home, ...b.lands]);
    expect(new Set(lands).size).toBe(lands.length);
  });
  it('altı kişilik maçta herkes ayrı devletle, kendi başkentinde başlar', () => {
    const s = newGameState('1v5', 'ottoman', 'medium', 'normal');
    settleRest(s, 'tr');
    // Viyana, Paris'e iki adım: Habsburg kendi başka toprağından başlar, ötekiler tarihî başkentinden
    for (const p of s.players) expect(p.bannerId === 'habsburg' ? getBanner('habsburg').lands : [getBanner(p.bannerId).home]).toContain(p.capitalId);
  });
  it('tarihî başkent başkasındaysa bot başka yere geçer ama toprak sayısı eksilmez', () => {
    const s = as('france', 'ottoman');
    setCapital(s, 'p0', 'istanbul', 'tr');
    const cap = chooseBotCapital(s, s.players[1]);
    expect(cap).not.toBe('istanbul');
    setCapital(s, 'p1', cap, 'tr');
    expect(regionCount(s, 'p1')).toBe(getBanner('ottoman').lands.length + 1);
  });
  it('uzmanlık kategorisi altını artırır', () => {
    const s = as('france');
    setCapital(s, 'p0', 'paris', 'tr');
    const gold = (category: string) => computeResult(s, duelOn(s, 'aquitaine', { question: { ...question, category } as DuelState['question'] }), right, null).gold.p0;
    const { categoryBonus } = getBanner('france').perk;
    expect(Math.abs(gold('sports') - gold('art') * (1 + categoryBonus))).toBeLessThanOrEqual(5); // ödüller 5'e yuvarlanır
  });
  it('gelir, süre, kale ve joker üstünlükleri işler', () => {
    const plain = as('russia');
    expect(incomeOf(as('mamluk'), 'p0')).toBeGreaterThan(incomeOf(plain, 'p0'));
    expect(headStart(as('safavid'), 'p0')).toBeGreaterThan(headStart(plain, 'p0'));
    expect(fortressCost(as('habsburg'), 'p0')).toBeLessThan(FORTRESS_COST);
    const s = as('ottoman');
    expect(s.players[0].jokers.catapult).toBe(1);
    Object.assign(s, { phase: 'play', round: 3 });
    endRound(s);
    expect(s.players[0].jokers.catapult).toBe(2);
  });
  it('Rus savunması az farkla geç kalsa da kazanır', () => {
    const s = as('france', 'russia');
    s.regions.moscow.owner = 'p1';
    s.players[1].isBot = false; // hız yalnızca iki insan (ya da iki bot) arasında sayılır
    const late = (timeMs: number) => computeResult(s, duelOn(s, 'moscow'), right, { ...right, timeMs }).attackerWins;
    const head = getBanner('russia').perk.defenceSeconds! * 1000;
    expect(late(right.timeMs + head - 100)).toBe(false);
    expect(late(right.timeMs + head + 100)).toBe(true);
  });
  it('1v1 maçta hiçbir devlete bölge katılmaz', () => {
    for (const b of BANNERS) expect(vassalCount(b.perk, 2)).toBe(0);
  });
  it('ilk fetihlerde komşu boş bölge de katılır; sahipli bölge asla, hak bitince hiçbiri', () => {
    const s = newGameState('1v2', 'russia', 'medium', 'normal');
    s.players[1].bannerId = 'mamluk';
    setCapital(s, 'p0', 'moscow', 'tr');
    s.phase = 'play';
    const [target, ...others] = REGION_MAP.moscow.neighbors;
    for (const n of REGION_MAP[target].neighbors) if (n !== 'moscow') s.regions[n].owner = 'p1';
    const free = REGION_MAP[target].neighbors.find((n) => n !== 'moscow')!;
    s.regions[free].owner = null;
    Object.assign(s.regions[target], { shields: 1, breach: 'p0' });
    const first = fight(s, target, right);
    expect(first.res.outcome).toBe('captured');
    joinVassal(s, s.players[0], target, 'tr'); // tur sonunda işlenir
    expect(s.regions[free].owner).toBe('p0');
    expect(regionCount(s, 'p0')).toBe(3); // başkent + fethedilen + katılan; rakibin toprağı durur
    s.players[0].conquests = 99;
    const next = others.find((n) => s.regions[n].owner !== 'p0')!;
    Object.assign(s.regions[next], { shields: 1, breach: 'p0' });
    const before = regionCount(s, 'p0');
    fight(s, next, right);
    expect(joinVassal(s, s.players[0], next, 'tr')).toBeNull();
    expect(regionCount(s, 'p0')).toBe(before + 1);
  });
});
