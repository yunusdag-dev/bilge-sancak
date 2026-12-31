import { beforeEach, describe, expect, it } from 'vitest';
import type { AnswerResult, DuelState, GameState } from '../types';
import { REGIONS, REGION_MAP } from '../data/regions';
import { applyMove, createMatch, digest, replay, type Match, type Move } from '../multiplayer/match';
import { botReply, duelWait, watchDelay } from '../utils/botAI';
import { applyResult, attackableRegions, build, canAttack, canBuild, computeResult, fortCount, fortQuota, newGameState, setCapital } from '../utils/engine';
import { fortLimit } from '../utils/rules';
import { openStage, startAttack } from '../utils/turn';
import { forViewer, giveAnswer, giveOrder, pickField, run, viewDuel, type Ctx, type Table } from '../utils/round';
import { DUEL_WAIT, FORT_QUOTA, RETREATS, WATCH } from './gameBalance';

const right: AnswerResult = { correct: true, timeMs: 1000, choice: null };
const wrong: AnswerResult = { correct: false, timeMs: 1000, choice: null };
const passed: AnswerResult = { ...wrong, passed: true };

let g: GameState;
beforeEach(() => {
  g = newGameState('1v1', 'ottoman', 'medium', 'normal');
  setCapital(g, 'p0', 'istanbul', 'tr');
  setCapital(g, 'p1', 'paris', 'tr');
  g.phase = 'play';
});

describe('komşuluk', () => {
  it('yalnızca toprağına komşu olan ve kendine ait olmayan bölgeye saldırılır', () => {
    for (const p of ['p0', 'p1']) for (const { id } of REGIONS) {
      const legal = g.regions[id].owner !== p && REGION_MAP[id].neighbors.some((n) => g.regions[n].owner === p);
      expect(canAttack(g, p, id), id).toBe(legal);
      expect(!!startAttack(structuredClone(g), p, id, false), id).toBe(legal);
      expect(attackableRegions(g, p).includes(id)).toBe(legal);
    }
    expect(canAttack(g, 'p0', 'yok')).toBe(false);
  });
  it('uzağa saldırı denenince mancınık da harcanmaz', () => {
    g.players[0].jokers.catapult = 1;
    g.regions.yemen.hasFortress = true;
    expect(startAttack(g, 'p0', 'yemen', true)).toBeNull();
    expect(g.players[0].jokers.catapult).toBe(1);
  });
  it('arkadaşın telefonundan gelen komşu olmayan saldırı reddedilir', () => {
    const m = start(3);
    const far = REGIONS.find((r) => m.game.regions[r.id].owner !== 'p0' && !canAttack(m.game, 'p0', r.id))!;
    const before = digest(m);
    expect(applyMove(m, 0, ['a', far.id, 0], 'tr')).toBeNull();
    expect(digest(m)).toBe(before);
  });
});

describe('kale kotası', () => {
  it('taban, artış ve tavan ayar dosyasındaki gibi', () => {
    expect(fortLimit(0)).toBe(FORT_QUOTA.base);
    expect(fortLimit(FORT_QUOTA.perRegions)).toBe(FORT_QUOTA.base + 1);
    expect(fortLimit(REGIONS.length)).toBe(FORT_QUOTA.max);
  });
  it('kota dolunca yenisi dikilmez; kale yıkılınca hak geri gelir', () => {
    g.players[0].gold = 9999;
    const mine = Object.keys(g.regions).filter((id) => g.regions[id].owner === 'p0');
    for (let i = 0; canBuild(g, 'p0', mine[i]); i++) build(g, 'p0', mine[i], 'tr');
    expect(fortCount(g, 'p0')).toBe(fortQuota(g, 'p0'));
    const free = mine.find((id) => !g.regions[id].hasFortress)!;
    expect(canBuild(g, 'p0', free)).toBe(false);
    g.regions[mine[0]].hasFortress = false;
    expect(canBuild(g, 'p0', free)).toBe(true);
  });
});

describe('geri çekilme', () => {
  const attack = (a: AnswerResult, extra: Partial<DuelState> = {}) => {
    const duel = { ...openStage(g, startAttack(g, 'p0', 'bursa', false) ?? { attackerId: 'p0', regionId: 'bursa', fromId: 'istanbul', stage: 1, siege: false }), ...extra };
    const res = computeResult(g, duel, a, duel.defenderId ? right : null);
    return { res, ...applyResult(g, duel, res, 'tr') };
  };
  beforeEach(() => { Object.assign(g.regions.bursa, { owner: 'p1', breach: 'p0' }); g.players[0].streak = 3; });

  it('hak maç uzunluğuna göre verilir', () => {
    for (const len of ['short', 'normal', 'long'] as const) expect(newGameState('1v1', 'ottoman', 'easy', len).players.every((p) => p.retreats === RETREATS[len])).toBe(true);
  });
  it('seri ve gedik kalır, hak eksilir, altın gelmez; savunan bildiyse ödülünü alır', () => {
    const gold = g.players.map((p) => p.gold);
    const { res, continues } = attack(passed);
    expect(res.outcome).toBe('retreated');
    expect(continues).toBe(false);
    expect(g.players[0]).toMatchObject({ streak: 3, retreats: RETREATS.normal - 1, gold: gold[0] });
    expect(g.regions.bursa).toMatchObject({ owner: 'p1', breach: 'p0' });
    expect(g.players[1].gold).toBeGreaterThan(gold[1]);
  });
  it('yanlış cevapta ise ikisi de gider', () => {
    attack(wrong);
    expect(g.players[0].streak).toBe(0);
    expect(g.regions.bursa.breach).toBeNull();
  });
  it('bot hakkı bitince geri çekilmez ve savunurken hiç çekilmez', () => {
    const bot = g.players[1];
    const q = { ...openStage(g, startAttack(g, 'p0', 'thessaloniki', false) ?? { attackerId: 'p0', regionId: 'bursa', fromId: 'istanbul', stage: 1, siege: false }).question, difficulty: 'hard' as const };
    const runs = (attacking: 'storm' | null) => Array.from({ length: 300 }, () => botReply(g, bot, q, attacking)).filter((a) => a.passed).length;
    expect(runs('storm')).toBeGreaterThan(0);
    expect(runs(null)).toBe(0);
    bot.retreats = 0;
    expect(runs('storm')).toBe(0);
  });
});

describe('rakibin sırası', () => {
  it('elenen oyuncunun izlediği soruda doğru şık, açıklama ve seçilen şık yoktur', () => {
    const c: Ctx = { lang: 'tr', scenes: [] };
    const tb = { game: g, duels: [] };
    const tb0 = tb as Table;
    for (let i = 0; i < 40 && !c.scenes.some((s) => s.kind === 'result'); i++) {
      if (!tb0.duels.length) giveOrder(tb0, 'p0', { type: 'pass' });
      else if (tb0.duels[0].pick) pickField(tb0, 'p0', null, c);
      else giveAnswer(tb0, 'p0', { correct: false, choice: null, timeMs: 3000 }, c);
      run(tb0, c);
    }
    const steps = forViewer(c.scenes, 'yok', g).flatMap((s) => s.watch?.steps ?? []);
    expect(steps.length).toBeGreaterThan(0);
    for (const s of steps) {
      expect(Object.keys(s).sort()).toEqual(['phase', 'question', 'timeMs', 'verdict']);
      expect(Object.keys(s.question).sort()).toEqual(['category', 'difficulty', 'options', 'question']);
      expect(s.question.options).toHaveLength(4);
      expect(['right', 'late', 'wrong', 'retreat']).toContain(s.verdict);
    }
  });
  it('bekleme süreleri değişken, sınırların içinde ve hiç sıfır değil', () => {
    for (const rivals of [1, 2, 5]) for (const ms of [100, 3000, 6000, 12000]) {
      expect(watchDelay(ms, rivals)).toBeGreaterThanOrEqual(WATCH.minMs);
      expect(watchDelay(ms, rivals)).toBeLessThanOrEqual(WATCH.maxMs);
    }
    expect(watchDelay(8000, 1)).toBeGreaterThan(watchDelay(4000, 1));
    expect(duelWait(9000, 3000)).toBe(DUEL_WAIT.minMs);
    expect(duelWait(1000, 11000)).toBe(DUEL_WAIT.maxMs);
  });
});

/** İki insan, bot yok; başkentler seçilmiş. */
function start(seed: number): Match {
  const m = createMatch({ seed, banners: ['ottoman', 'france'], bots: 0, length: 'normal', qv: 1 });
  applyMove(m, 0, ['c', 'istanbul'], 'tr');
  applyMove(m, 1, ['c', 'paris'], 'tr');
  return m;
}

describe('arkadaş maçı', () => {
  /** p0, p1'e ait komşu bir bölgeye saldırır: iki insan aynı soruda. */
  const clash = (seed: number) => {
    const m = start(seed);
    m.game.regions.bursa.owner = 'p1';
    expect(applyMove(m, 0, ['a', 'bursa', 0], 'tr')).not.toBeNull();
    expect(applyMove(m, 1, ['p'], 'tr')).not.toBeNull();
    return m;
  };

  it('rakibin seçtiği şık ne hamlede ne maç durumunda bulunur', () => {
    const m = clash(21);
    const finished = (applyMove(m, 1, ['q', 0, 4000], 'tr'), applyMove(m, 0, ['q', 1, 5000], 'tr')!)[0].duel!;
    expect(Object.values(finished.sides!).map((s) => s.answer!.choice)).toEqual([null, null]);
    expect(m.log.filter((e) => e[1] === 'q').map((e) => e[2])).toEqual([0, 1]); // yalnızca yanlış / doğru
    const seen = viewDuel(finished, 'p0', 2)!;
    expect(seen.choice).toBe(seen.question.correctIndex);
    expect(seen.botResult).toMatchObject({ correct: false, choice: null });
  });
  it('savaşı olmayan oyuncu da soruyu aynı anda görür; elenen yalnızca izler ve doğru şıkkı öğrenemez', () => {
    const m = start(22);
    const to = attackableRegions(m.game, 'p0').find((id) => !m.game.regions[id].owner)!;
    applyMove(m, 0, ['a', to, 0], 'tr');
    applyMove(m, 1, ['p'], 'tr');
    // Pas geçen de soruyu aynı anda görür; cevaplayana dek rakibin bilip bilmediği hiçbir ekrana çıkmaz
    expect(applyMove(m, 0, ['q', 0, 900], 'tr')).toEqual([]);
    const live = viewDuel(m.duels[0], 'p1', null, m.duels)!;
    expect(live).toMatchObject({ idle: true, waiting: false, result: null, botResult: null, peers: [{ id: 'p0', said: true }] });
    expect(live.peers![0].knew).toBeUndefined();
    const scenes = applyMove(m, 1, ['q', 1, 900], 'tr')!;
    expect(viewDuel(forViewer(scenes, 'p1', m.game)[0].duel!, 'p1')).toMatchObject({ idle: true, peers: [{ id: 'p0', knew: false }] });
    const [seen] = forViewer(scenes, 'yok', m.game); // soruyu hiç görmeyen (elenen) oyuncu
    expect(seen).toMatchObject({ kind: 'watch', watch: { steps: [{ verdict: 'wrong' }] } });
    expect(seen.duel).toBeUndefined();
    expect(JSON.stringify(seen.watch)).not.toMatch(/correctIndex|explanation|choice/);
  });
  it('geri çekilme ile savunanın cevabı hangi sırada gelirse gelsin sonuç aynı', () => {
    const [a, b] = [clash(23), clash(23)];
    const mv: [number, Move][] = [[0, ['r']], [1, ['q', 1, 3000]]];
    for (const [s, x] of mv) expect(applyMove(a, s, x, 'tr')).not.toBeNull();
    for (const [s, x] of [...mv].reverse()) expect(applyMove(b, s, x, 'en')).not.toBeNull();
    expect(digest(a)).toBe(digest(b));
    expect(a.game.players[0].retreats).toBe(RETREATS.normal - 1);
    expect(a.game.round).toBe(2);
  });
  it('savunan geri çekilemez; hakkı biten de çekilemez', () => {
    const m = clash(24);
    expect(applyMove(m, 1, ['r'], 'tr')).toBeNull();
    m.game.players[0].retreats = 0;
    expect(applyMove(m, 0, ['r'], 'tr')).toBeNull();
    expect(replay({ ...m.cfg, seed: 24 }, [[0, 'c', 'istanbul'], [1, 'r']], 'tr')).toBeNull();
  });
});
