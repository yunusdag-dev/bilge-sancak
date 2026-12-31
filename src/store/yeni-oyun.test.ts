/** Testçilerin bildirdiği sorun: "her yeni oyun aynı sorularla başlıyor". Oyunlar, oyuncunun yaptığı gibi mağaza üzerinden kurulur ve yarıda bırakılır. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from '../types';

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) });
vi.stubGlobal('window', globalThis);
vi.stubGlobal('document', { documentElement: {}, title: '', hidden: false });

const { useGame } = await import('./useGame');
const { newJourney } = await import('../utils/journey');
const { attackableRegions } = await import('../utils/engine');
const { examQuestions } = await import('../data/questions/exam');
const { createMatch, applyMove } = await import('../multiplayer/match');
const { mayAct, randomMove } = await import('../multiplayer/testkit');
const { bankVersion } = await import('../data/questions');
const { duelOf } = await import('../utils/round');
const S = () => useGame.getState();
const REPORT = !!process.env.SORU_RAPORU;

beforeEach(() => useGame.setState({ game: null, duel: null, scenes: [], parked: null, journey: newJourney(), seenQuestions: [] }));

/** Süren maçta oyuncunun önüne gelen ilk n soru. */
function play(n: number): Question[] {
  const out: Question[] = [];
  for (let i = 0; out.length < n && i < 4000 && S().game!.phase === 'play'; i++) {
    const d = S().duel;
    if (d?.pick) S().pickField(null);
    else if (d?.result) S().closeDuel('assault');
    else if (d) {
      if (out[out.length - 1]?.id !== d.question.id) out.push(d.question);
      if (out.length < n) S().answerDuel(Math.random() < 0.7 ? d.question.correctIndex : null, 3000);
    } else {
      const [to] = attackableRegions(S().game!, 'p0');
      S().order(to ? { type: 'attack', regionId: to } : { type: 'pass' });
    }
    while (S().scenes.length) S().nextScene();
  }
  return out;
}
const fresh: Record<string, () => void> = {
  'düello': () => S().startGame({ mode: '1v2', bannerId: 'ottoman', botLevel: 'medium', length: 'normal' }),
  'yolculuk (yarıda bırakılan 1. bölüm)': () => { S().startChapter('ortadogu'); },
  'KPSS': () => S().startGame({ mode: '1v2', bannerId: 'ottoman', botLevel: 'medium', length: 'normal', exam: 'kpss' }),
};
const three = (start: () => void, n = 10) => Array.from({ length: 3 }, () => { start(); S().settleOthers(); return play(n); });

/** Bir odanın oyuncu 0'a sorduğu ilk n soru; her hamle ikinci telefonda da oynatılır. */
function room(n: number): Question[] {
  const cfg = { seed: Math.floor(Math.random() * 2 ** 32), banners: ['ottoman', 'france'], bots: 1, length: 'normal' as const, qv: bankVersion() };
  const [a, b] = [createMatch(cfg), createMatch(cfg)];
  const out: Question[] = [];
  for (let i = 0; out.length < n && i < 4000 && a.game.phase !== 'ended'; i++) {
    const seat = [0, 1].find((s) => mayAct(a, s))!;
    const mv = randomMove(a, seat);
    if (!applyMove(a, seat, mv, 'tr')) continue;
    applyMove(b, seat, mv, 'tr');
    const [x, y] = [a, b].map((m) => duelOf(m, 'p0'));
    expect(y?.question).toEqual(x?.question); // iki telefonda aynı soru, aynı şık sırası
    if (x && !x.pick && out[out.length - 1]?.id !== x.question.id) out.push(x.question);
  }
  return out;
}
const print = (name: string, games: Question[][]) => {
  if (!REPORT) return;
  console.log([`\n=== ${name} ===`, ...games.map((g, i) => `${i + 1}. oyun: ${g.map((q) => `${q.id}(${'ABCD'[q.correctIndex]})`).join('  ')}`)].join('\n'));
};

describe('yeni oyunların ilk soruları', () => {
  it.each(Object.keys(fresh))('%s: art arda 3 yeni oyunun ilk 10 sorusunda hiç tekrar yok', (name) => {
    for (let run = 0; run < 5; run++) {
      useGame.setState({ game: null, duel: null, parked: null, seenQuestions: [] });
      const games = three(fresh[name]);
      if (!run) print(name, games);
      expect(games.map((g) => g.length)).toEqual([10, 10, 10]);
      expect(new Set(games.flat().map((q) => q.id)).size).toBe(30);
    }
  });
  it('modlar arasında da tekrar yok: düelloda sorulan, yolculukta gelmez', () => {
    fresh['düello'](); S().settleOthers();
    const duel = play(10);
    S().startChapter('ortadogu'); S().settleOthers();
    const chapter = play(10);
    S().resumeGame('duel'); // yarım düelloya dönünce de yolculukta sorulan gelmez
    const again = play(8);
    const ids = [...duel, ...chapter, ...again.filter((q) => q.id !== duel[9].id)].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('kayıt kapanıp açılınca ve eski sürümden gelince sorulanlar unutulmaz', async () => {
    fresh['düello'](); S().settleOthers();
    const asked = play(5).map((q) => q.id);
    const saved = JSON.parse(memory.get('bilge-sancak-save')!);
    expect(saved.state.seenQuestions).toEqual(expect.arrayContaining(asked));
    Object.assign(saved.state, { seenExam: ['sinav-1'], journey: { ...saved.state.journey, seen: ['yol-1', asked[0]] } });
    memory.set('bilge-sancak-save', JSON.stringify(saved));
    await useGame.persist.rehydrate();
    expect(S().seenQuestions).toEqual(expect.arrayContaining(['yol-1', 'sinav-1', ...asked])); // botların izlenen soruları da listededir
    expect(new Set(S().seenQuestions).size).toBe(S().seenQuestions.length);
    expect(S()).not.toHaveProperty('seenExam');
  });
  it('havuz tamamen sorulunca en eskiler yeniden karışır, az önce sorulan gelmez', () => {
    const all = examQuestions('kpss').map((q) => q.id);
    useGame.setState({ seenQuestions: all });
    fresh['KPSS'](); S().settleOthers();
    const asked = play(10).map((q) => q.id);
    expect(new Set(asked).size).toBe(10);
    expect(S().seenQuestions.length).toBeLessThan(all.length);
    expect(asked.every((id) => S().seenQuestions.filter((x) => x === id).length === 1)).toBe(true);
  });
  it('çevrimiçi: her oda başka sorularla başlar, odadaki herkes aynı sırayı görür', () => {
    const games = [room(10), room(10), room(10)];
    print('çevrimiçi (3 ayrı oda)', games);
    expect(new Set(games.map((g) => g.map((q) => q.id).join())).size).toBe(3);
    expect(new Set(games.flat().map((q) => q.id)).size).toBeGreaterThan(24);
  });
  it('doğru cevap A, B, C ve D arasında dengeli dağılır', () => {
    const n = [0, 0, 0, 0];
    for (let i = 0; i < 40; i++) { fresh['düello'](); S().settleOthers(); for (const q of play(10)) n[q.correctIndex]++; }
    if (REPORT) console.log(`\nDoğru şık (400 soru): A ${n[0]}, B ${n[1]}, C ${n[2]}, D ${n[3]}`);
    for (const x of n) expect(x).toBeGreaterThan(60);
  });
});

describe('ödüllü teklifler', () => {
  const start = () => S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
  const sum = () => { const j = S().game!.players[0].jokers; return j.fifty + j.time + j.swap + j.double; };
  it('hediye joker yalnız sonraki maça işler ve bir kez kullanılır', () => {
    start();
    const plain = sum();
    Object.assign(S().game!.players[0].jokers, { fifty: 3, time: 0, swap: 2, double: 2 });
    S().earnGift();
    expect(S().gift).toBe('time');
    S().earnGift(); // ikinci kez birikmez
    start();
    expect(sum()).toBe(plain + 1);
    expect(S().gift).toBeNull();
    expect(S().game!.adJokers ?? 0).toBe(0); // yeni maçın kendi joker hakkı eksilmez
    start();
    expect(sum()).toBe(plain);
  });
  it('yardımla yeniden deneme üç ek joker verir, yıldız vermez', () => {
    S().startChapter('ortadogu');
    const plain = sum();
    S().startChapter('ortadogu', true);
    expect(sum()).toBe(plain + 3);
    expect(S().journey.stars).toEqual({});
  });
});
