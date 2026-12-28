/** Eş zamanlı turun kuralları: açılış sırası, aynı yere saldırı ve karşılıklı saldırılar. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contest, Field, GameState, Order } from '../types';
import { BANNERS } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import { BOT_CONTEST_SECONDS, CAPITAL_SIEGE, CONTEST, FORTRESS_COST, PICK_SECONDS } from '../config/gameBalance';
import { botReply, chooseBotCapital } from './botAI';
import { attackableRegions, incomeOf, newGameState, newMatchState, setCapital } from './engine';
import { CATEGORIES, questionsAt } from '../data/questions';
import { hash32, withRng } from './rng';
import { canOrder, decide, duelOf, forViewer, giveAnswer, giveOrder, liveWatch, botTakesOver, giveUp, nextScene, pickField, raceWinner, run, useJoker, viewDuel, type Ctx, type Table } from './round';

const QUESTIONS = questionsAt();
let tb: Table;
let c: Ctx;
const g = () => tb.game;
const fresh = () => { c = { lang: 'tr', scenes: [] }; };
/** İnsanlar arasında maç: p0 İstanbul, p1 Paris (isteğe göre p2 Kahire). Ortadaki yerler boş. */
function table(n = 2) {
  const game = newMatchState(['ottoman', 'france', 'mamluk'].slice(0, n), 0, 'medium', 'normal');
  tb = { game, duels: [] };
  ['istanbul', 'paris', 'cairo'].slice(0, n).forEach((at, i) => setCapital(game, `p${i}`, at, 'tr'));
  game.phase = 'play';
  fresh();
}
/** İki oyuncunun da komşu olduğu boş bölge yaratır. */
const MIDDLE = 'aegean';
const meet = (owner: string | null = null) => {
  Object.assign(g().regions[MIDDLE], { owner });
  const near = REGION_MAP[MIDDLE].neighbors.filter((id) => !g().regions[id].isCapital);
  Object.assign(g().regions[near[0]], { owner: 'p1' });
};
/** Alan seçimini konu etmeyen testlerde alanı hep oyun belirler. */
let autoPick = true;
const choose = (id: string, field: Field | null) => { const ok = pickField(tb, id, field, c); run(tb, c); return ok; };
const skipPicks = () => { if (autoPick) for (let d; (d = tb.duels.find((x) => x.pick)); ) choose(d.pick!.by, null); };
const orders = (...list: Order[]) => { list.forEach((o, i) => expect(giveOrder(tb, `p${i}`, o), `p${i}`).toBe(true)); run(tb, c); skipPicks(); };
const attack = (regionId: string): Order => ({ type: 'attack', regionId });
const pass: Order = { type: 'pass' };
const answer = (id: string, correct: boolean, timeMs = 3000) => { const ok = giveAnswer(tb, id, { correct, timeMs, choice: null }, c); run(tb, c); skipPicks(); return ok; };
/** Üç soruluk yarış: her satır [doğru mu, süre]. */
const race = (a: [number, number][], b: [number, number][]) => a.forEach(([ok, ms], i) => { answer('p0', !!ok, ms); answer('p1', !!b[i][0], b[i][1]); });

beforeEach(() => { autoPick = true; table(); });

describe('aynı boş yere saldırı', () => {
  beforeEach(() => { meet(); orders(attack(MIDDLE), attack(MIDDLE)); });

  it('ikisine de aynı üç soru sorulur; soru ikisi de cevaplayınca değişir', () => {
    expect(tb.duels).toHaveLength(1);
    const asked = new Set<string>();
    for (let q = 1; q <= CONTEST.questions; q++) {
      const d = duelOf(tb, 'p0')!;
      expect(d).toBe(duelOf(tb, 'p1'));
      expect(d).toMatchObject({ phase: 'contest', stage: q, regionId: MIDDLE, contest: { ids: ['p0', 'p1'] } });
      asked.add(d.question.id);
      answer('p0', true);
      expect(duelOf(tb, 'p0')!.question.id).toBe(d.question.id);
      expect(answer('p0', true)).toBe(false); // ikinci kez cevaplanmaz
      answer('p1', false);
    }
    expect(asked.size).toBe(CONTEST.questions);
    expect(tb.duels).toEqual([]);
    expect(g()).toMatchObject({ round: 2 });
  });
  it('doğru sayısı çok olan kazanır, daha yavaş olsa bile', () => {
    race([[1, 9000], [1, 9000], [0, 9000]], [[1, 1000], [0, 1000], [0, 1000]]);
    expect(g().regions[MIDDLE]).toMatchObject({ owner: 'p0', shields: 1 });
  });
  it('doğru sayısı eşitse toplam süresi kısa olan kazanır', () => {
    race([[1, 4000], [1, 4000], [0, 4000]], [[0, 3000], [1, 3000], [1, 5900]]);
    expect(g().regions[MIDDLE].owner).toBe('p1');
  });
  it('tek doğru da yeter; kimse bilemezse yer boş kalır', () => {
    race([[0, 1], [0, 1], [1, 9000]], [[0, 1], [0, 1], [0, 1]]);
    expect(g().regions[MIDDLE].owner).toBe('p0');
    table(); meet(); orders(attack(MIDDLE), attack(MIDDLE));
    race([[0, 1], [0, 1], [0, 1]], [[0, 1], [0, 1], [0, 1]]);
    expect(g().regions[MIDDLE].owner).toBeNull();
    expect(g().round).toBe(2);
  });
  it('yarışta geri çekilinmez, soru değiştirilmez; öteki jokerler işler', () => {
    expect(giveUp(tb, 'p0', c)).toBe(false);
    expect(useJoker(tb, 'p0', 'swap', c)).toBe(false);
    expect(useJoker(tb, 'p0', 'fifty', c)).toBe(true);
    expect(duelOf(tb, 'p0')!.sides!.p0.removed).toHaveLength(2);
    expect(duelOf(tb, 'p0')!.sides!.p1.removed).toEqual([]);
  });
  it('her doğru altın kazandırır, kaybeden de alır', () => {
    const gold = g().players.map((p) => p.gold);
    race([[1, 2000], [1, 2000], [1, 2000]], [[1, 5000], [0, 5000], [0, 5000]]);
    for (const [i, p] of g().players.entries()) expect(p.gold - incomeOf(g(), p.id)).toBeGreaterThan(gold[i]);
  });
  it('son sorunun sonucunda kazanan yazar, ortadakilerde yazmaz; katılmayana soru gösterilmez', () => {
    race([[1, 2000], [1, 2000], [1, 2000]], [[0, 1], [0, 1], [0, 1]]);
    const results = c.scenes.filter((s) => s.kind === 'result');
    expect(results.map((s) => s.duel!.contest!.winnerId)).toEqual([undefined, undefined, 'p0']);
    const other = forViewer(results, 'p2', g());
    expect(other).toHaveLength(1);
    expect(other[0]).toMatchObject({ kind: 'watch', watch: { steps: [], contest: { winnerId: 'p0', outcome: 'captured' } } });
  });
});

describe('soru alanı seçimi', () => {
  beforeEach(() => { autoPick = false; });
  const now = () => tb.duels[0];
  const both = () => { for (const id of Object.keys(now().sides!)) answer(id, id === 'p0'); };

  it('iki kişilik yarışta herkes bir alan seçer, son soruyu oyun belirler', () => {
    meet(); orders(attack(MIDDLE), attack(MIDDLE));
    const first = now().pick!.by, second = first === 'p0' ? 'p1' : 'p0';
    expect(now().pick!.options).toEqual(CATEGORIES);
    expect(answer('p0', true)).toBe(false); // soru henüz yok
    expect(viewDuel(now(), 'p0')!.seconds).toBe(PICK_SECONDS);
    expect(useJoker(tb, 'p0', 'fifty', c)).toBe(false);
    expect(giveUp(tb, 'p0', c)).toBe(false);
    expect(choose(second, 'art')).toBe(false); // sırası değil
    expect(choose(first, 'tarih')).toBe(false); // genel modda ders olmaz
    expect(choose(first, 'art')).toBe(true);
    expect(now()).toMatchObject({ stage: 1, pickedBy: first, question: { category: 'art' } });
    expect(now().pick).toBeUndefined();
    expect(choose(first, 'sports')).toBe(false); // soru geldikten sonra değişmez
    both();
    expect(now()).toMatchObject({ stage: 2, pick: { by: second } });
    expect(now().pick!.options).toEqual(CATEGORIES.filter((x) => x !== 'art'));
    expect(choose(second, 'art')).toBe(false); // aynı alan iki kez seçilmez
    expect(choose(second, 'science')).toBe(true);
    expect(now()).toMatchObject({ pickedBy: second, question: { category: 'science' } });
    both();
    expect(now()).toMatchObject({ stage: 3 });
    expect(now().pick ?? now().pickedBy).toBeUndefined();
    both();
    expect(g().regions[MIDDLE].owner).toBe('p0');
  });
  it('ilk seçme sırası her tur el değiştirir', () => {
    const at = (round: number) => { table(); g().round = round; meet(); orders(attack(MIDDLE), attack(MIDDLE)); return now().pick!.by; };
    expect(at(1)).not.toBe(at(2));
  });
  it('üç kişilik yarışta her soruyu başkası seçer', () => {
    table(3); meet('p2'); orders(attack(MIDDLE), attack(MIDDLE), pass);
    const who: string[] = [];
    for (let q = 0; q < 3; q++) { who.push(now().pick!.by); expect(choose(who[q], now().pick!.options[0])).toBe(true); both(); }
    expect(who.sort()).toEqual(['p0', 'p1', 'p2']);
    expect(tb.duels).toEqual([]);
  });
  it('süresi dolanın alanını oyun belirler, maç sürer', () => {
    meet(); orders(attack(MIDDLE), attack(MIDDLE));
    expect(choose(now().pick!.by, null)).toBe(true);
    expect(now().question.id).not.toBe('pick');
    expect(now().pickedBy).toBeUndefined();
  });
  it('kaleyi savunan yalnızca ilk sorunun alanını seçer', () => {
    meet('p1'); g().regions[MIDDLE].hasFortress = true;
    orders(attack(MIDDLE), pass);
    expect(now()).toMatchObject({ phase: 'fort', pick: { by: 'p1' } });
    expect(choose('p0', 'art')).toBe(false);
    expect(choose('p1', 'sports')).toBe(true);
    expect(now()).toMatchObject({ phase: 'fort', pickedBy: 'p1', question: { category: 'sports' } });
    answer('p0', true); answer('p1', false);
    expect(now()).toMatchObject({ phase: 'breach', stage: 2 });
    expect(now().pick ?? now().pickedBy).toBeUndefined();
  });
  it('sıradan bölgede seçim yoktur; başkentte savunan seçer', () => {
    meet('p1'); orders(attack(MIDDLE), pass);
    expect(now().pick).toBeUndefined();
    table();
    for (const id of REGION_MAP.paris.neighbors) g().regions[id].owner = 'p0';
    g().players[0].gold = 1000;
    orders(attack('paris'), pass);
    expect(now()).toMatchObject({ regionId: 'paris', pick: { by: 'p1' } });
  });
  it('bot beklemeden seçer; seçme sırasındaki oyuncunun yerine bot geçerse savaş kilitlenmez', () => {
    meet('p1'); g().regions[MIDDLE].hasFortress = true;
    orders(attack(MIDDLE), pass);
    Object.assign(g().players[1], { isBot: true, botLevel: 'medium' });
    botTakesOver(tb, 'p1', c);
    expect(now()).toMatchObject({ pickedBy: 'p1', botId: 'p1' });
    expect(now().pick).toBeUndefined();
    table(); meet('p1'); g().regions[MIDDLE].hasFortress = true;
    Object.assign(g().players[1], { isBot: true, botLevel: 'medium' });
    expect(giveOrder(tb, 'p0', attack(MIDDLE))).toBe(true); run(tb, c);
    expect(duelOf(tb, 'p0')).toMatchObject({ regionId: MIDDLE, pickedBy: 'p1' });
  });
  it('seçim beklenirken saldıranın yerine bot geçerse savunan yine seçer', () => {
    meet('p1'); g().regions[MIDDLE].hasFortress = true;
    orders(attack(MIDDLE), pass);
    Object.assign(g().players[0], { isBot: true, botLevel: 'medium' });
    botTakesOver(tb, 'p0', c);
    expect(choose('p1', 'history')).toBe(true);
    expect(now()).toMatchObject({ question: { category: 'history' }, botId: 'p0' });
    answer('p1', true);
    expect(tb.duels.every((d) => d.regionId !== MIDDLE || d.stage === 2)).toBe(true);
  });
  it('sınav modunda dersler seçilir', () => {
    g().exam = 'kpss';
    meet(); orders(attack(MIDDLE), attack(MIDDLE));
    expect(now().pick!.options.sort()).toEqual(['cografya', 'guncel', 'tarih', 'vatandaslik']);
    expect(choose(now().pick!.by, 'guncel')).toBe(true);
    expect(now().question.subject).toBe('guncel');
  });
  it('izleyen kişi yalnızca kimin seçtiğini görür', () => {
    table(3); meet('p1'); g().regions[MIDDLE].hasFortress = true;
    orders(attack(MIDDLE), pass, pass);
    expect(liveWatch(now())).toMatchObject({ picking: 'p1', steps: [] });
  });
  it('biten alanın soruları tazelenirken öteki alanların sorulmuşları unutulmaz', () => {
    const other = QUESTIONS.filter((q) => q.category !== 'sports').map((q) => q.id);
    g().usedQuestionIds = QUESTIONS.map((q) => q.id);
    meet(); orders(attack(MIDDLE), attack(MIDDLE));
    expect(choose(now().pick!.by, 'sports')).toBe(true);
    expect(now().question.category).toBe('sports');
    const kept = new Set(now().battle!.used);
    expect(other.every((id) => kept.has(id))).toBe(true);
    expect(kept.size).toBeLessThan(QUESTIONS.length);
  });
});

describe('yarışın kazananı', () => {
  beforeEach(() => { g().regions[MIDDLE].owner = null; });
  const win = (a: [number, number], b: [number, number]) => raceWinner(g(), MIDDLE, ['p0', 'p1'], { p0: { correct: a[0], ms: a[1] }, p1: { correct: b[0], ms: b[1] } } satisfies Contest['score']);
  it('önce doğru sayısı, sonra süre', () => {
    expect(win([3, 30000], [2, 100])).toBe('p0');
    expect(win([2, 30000], [2, 29999])).toBe('p1');
    expect(win([0, 1], [0, 2])).toBeNull();
  });
  it('süre de aynıysa üstünlük her tur el değiştirir', () => {
    const at = (round: number) => { g().round = round; return win([1, 5000], [1, 5000]); };
    expect(at(1)).not.toBe(at(2));
  });
  it('Rus savunması kendi toprağındaki yarışta da önde sayılır', () => {
    g().players[1].bannerId = 'russia';
    g().regions[MIDDLE].owner = 'p1';
    expect(win([2, 10000], [2, 10050])).toBe('p1');
    expect(win([2, 1000], [2, 12000])).toBe('p0');
  });
});

describe('sahibi olan yere iki kişi saldırırsa', () => {
  const three = (fort = false) => {
    table(3);
    meet('p2');
    Object.assign(g().regions[MIDDLE], { hasFortress: fort });
    orders(attack(MIDDLE), attack(MIDDLE), pass);
    expect(duelOf(tb, 'p2')!.contest!.ids.sort()).toEqual(['p0', 'p1', 'p2']);
  };
  const go = (a: number, b: number, d: number) => { for (let q = 0; q < 3; q++) { answer('p0', q < a, 2000); answer('p1', q < b, 3000); answer('p2', q < d, 4000); } };
  it('sahibi de yarışır ve kazanırsa yeri korur', () => {
    three();
    go(1, 0, 2);
    expect(g().regions[MIDDLE].owner).toBe('p2');
  });
  it('kazanan saldıranın her doğrusu bir kuşatma adımıdır', () => {
    three(); go(2, 1, 0);
    expect(g().regions[MIDDLE].owner).toBe('p0');
    three(); go(1, 0, 0);
    expect(g().regions[MIDDLE]).toMatchObject({ owner: 'p2', breach: 'p0' });
    three(true); go(2, 0, 0);
    expect(g().regions[MIDDLE]).toMatchObject({ owner: 'p2', hasFortress: false, breach: 'p0' });
    three(true); go(3, 0, 0);
    expect(g().regions[MIDDLE].owner).toBe('p0');
  });
});

describe('emirler birlikte açılır', () => {
  it('biri emrini vermeden hiçbir şey olmaz; emir iki kez verilmez', () => {
    meet();
    expect(giveOrder(tb, 'p0', attack(MIDDLE))).toBe(true);
    run(tb, c);
    expect(c.scenes).toEqual([]);
    expect(g().regions[MIDDLE].owner).toBeNull();
    expect(giveOrder(tb, 'p0', pass)).toBe(false);
    expect(canOrder(g(), 'p1')).toBe(true);
  });
  it('geçersiz emir kabul edilmez ve hiçbir şey harcanmaz', () => {
    const before = structuredClone(g());
    for (const o of [attack('moscow'), attack('istanbul'), attack('yok'), { type: 'attack', regionId: 'aegean', catapult: true }, { type: 'build', regionId: 'paris' }] as Order[]) expect(giveOrder(tb, 'p0', o), JSON.stringify(o)).toBe(false);
    expect(g()).toEqual(before);
  });
  it('sürpriz: saldırılan yere aynı tur kale dikilirse saldıran kaleyle karşılaşır', () => {
    meet('p1');
    orders(attack(MIDDLE), { type: 'build', regionId: MIDDLE });
    expect(g().players[1].gold).toBe(200 - FORTRESS_COST);
    expect(duelOf(tb, 'p0')).toMatchObject({ phase: 'fort', defenderId: 'p1' });
  });
  it('birbirine saldıranların iki savaşı da sırayla oynanır', () => {
    meet('p1');
    const mine = REGION_MAP[MIDDLE].neighbors.find((id) => id !== 'istanbul' && g().regions[id].owner !== 'p1')!;
    g().regions[mine].owner = 'p0';
    orders(attack(MIDDLE), attack(mine));
    const seen: string[] = [];
    while (tb.duels.length) {
      const d = tb.duels[0];
      expect(tb.duels).toHaveLength(1);
      seen.push(d.regionId);
      const def = d.defenderId!;
      answer(d.attackerId, true); answer(def, false);
      if (duelOf(tb, d.attackerId)?.result) { decide(tb, d.attackerId, 'assault', c); run(tb, c); }
    }
    expect(new Set(seen)).toEqual(new Set([MIDDLE, mine]));
    expect(g().regions[MIDDLE].owner).toBe('p0'); // iki ordu da hedefini aldı: topraklar yer değiştirdi
    expect(g().regions[mine].owner).toBe('p1');
  });
  it('farklı boş yerlere saldıranlar aynı anda oynar; biri beklerken ötekinin sorusu görünür', () => {
    const [a, b] = [attackableRegions(g(), 'p0')[0], attackableRegions(g(), 'p1')[0]];
    orders(attack(a), attack(b));
    expect(tb.duels.map((d) => d.regionId).sort()).toEqual([a, b].sort());
    answer('p0', false);
    expect(duelOf(tb, 'p0')).toBeNull();
    expect(duelOf(tb, 'p1')).not.toBeNull();
    expect(g().round).toBe(1);
    answer('p1', false);
    expect(g().round).toBe(2);
  });
  it('gelir herkese aynı anda, tur sonunda gelir', () => {
    const gold = g().players.map((p) => p.gold);
    orders(pass, pass);
    expect(g().players.map((p) => p.gold)).toEqual(gold.map((x, i) => x + incomeOf(g(), `p${i}`)));
  });
  it('kuşatma parası emirler açılınca bir kez alınır; başkent savaşı en sona kalır', () => {
    for (const id of REGION_MAP.paris.neighbors) g().regions[id].owner = 'p0';
    const safe = REGION_MAP.paris.neighbors[0];
    g().players[0].gold = 1000;
    expect(giveOrder(tb, 'p1', attack(safe))).toBe(true);
    expect(giveOrder(tb, 'p0', attack('paris'))).toBe(true);
    expect(g().players[0].gold).toBe(1000); // emir gizliyken para da değişmez
    run(tb, c);
    expect(g().players[0].gold).toBe(1000 - CAPITAL_SIEGE.cost);
    expect(tb.duels[0].regionId).toBe(safe);
    answer('p1', false); answer('p0', false);
    expect(tb.duels[0].regionId).toBe('paris');
  });
  it('başkenti düşen devletin bekleyen saldırısı iptal olur ve maç biter', () => {
    for (const id of REGION_MAP.paris.neighbors) g().regions[id].owner = 'p0';
    Object.assign(g().regions.paris, { shields: 1, breach: 'p0' });
    g().players[0].gold = 1000;
    orders(attack('paris'), pass);
    answer('p0', true, 1000); answer('p1', false);
    expect(g()).toMatchObject({ phase: 'ended', winnerId: 'p0' });
    expect(tb.duels).toEqual([]);
  });
});

it('sahneler sırayla oynar; harita sahne bitene dek eski halindedir', () => {
  meet();
  orders(attack(MIDDLE), attack(MIDDLE));
  race([[1, 2000], [1, 2000], [1, 2000]], [[0, 1], [0, 1], [0, 1]]);
  let s = { scenes: forViewer(c.scenes, 'p0', g()), fx: null, realmNotice: null } as Parameters<typeof nextScene>[0];
  expect(s.scenes.slice(0, 5).map((x) => x.kind)).toEqual(['reveal', 'open', 'result', 'result', 'result']);
  s = { ...s, scenes: s.scenes.slice(0, 5) }; // ardından gönüllü katılan bölge gelebilir
  const last = s.scenes[4];
  expect(last.before.regions[MIDDLE].owner).toBeNull();
  expect(viewDuel(last.duel!, 'p1')!.contest!.winnerId).toBe('p0');
  while (s.scenes.length) s = nextScene(s);
  expect(s.fx).toMatchObject({ kind: 'capture', regionId: MIDDLE });
});

it('yarışta botun süresi insanınki gibidir', () => {
  const s = newGameState('1v1', 'ottoman', 'hard', 'normal');
  const q = { id: 'x', difficulty: 'easy', correctIndex: 0 } as Parameters<typeof botReply>[2];
  const [lo, hi] = BOT_CONTEST_SECONDS.hard;
  for (let i = 0; i < 200; i++) {
    const { timeMs, passed } = botReply(s, s.players[1], q, 'contest');
    expect(timeMs).toBeGreaterThanOrEqual(lo * 1000);
    expect(timeMs).toBeLessThanOrEqual(hi * 1000);
    expect(passed).toBeUndefined();
  }
});

it('yalnızca botların oynadığı 60 maç kurallara uygun biter', () => {
  let races = 0;
  for (let i = 0; i < 60; i++) withRng({ s: hash32(`tur:${i}`) }, () => {
    const game: GameState = { ...newGameState((['1v1', '1v3', '1v5'] as const)[i % 3], BANNERS[i % 6].id, 'hard', 'normal'), simulated: true };
    for (const p of game.players) { Object.assign(p, { isBot: true, botLevel: 'medium' }); setCapital(game, p.id, chooseBotCapital(game, p), 'tr'); }
    game.phase = 'play';
    const t: Table = { game, duels: [] };
    for (let r = 1; game.phase === 'play'; r++) {
      expect(game.round).toBe(r);
      const ctx: Ctx = { lang: 'tr', scenes: [], quiet: true };
      run(t, ctx);
      races += ctx.scenes.filter((s) => s.watch?.contest).length;
      expect(t.duels).toEqual([]);
      expect(game.battles).toBeUndefined();
      for (const p of game.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        expect(p.retreats).toBeGreaterThanOrEqual(0);
        for (const n of Object.values(p.jokers)) expect(n).toBeGreaterThanOrEqual(0);
        if (p.alive) expect(game.regions[p.capitalId!]).toMatchObject({ owner: p.id, isCapital: true });
        else expect(Object.values(game.regions).some((x) => x.owner === p.id)).toBe(false);
      }
      for (const x of Object.values(game.regions)) expect(x.shields).toBeGreaterThanOrEqual(1);
    }
    expect(game.winnerId).not.toBeNull();
  });
  expect(races).toBeGreaterThan(20);
}, 30_000);
