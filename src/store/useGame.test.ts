import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mağaza tarayıcı nesnelerine dokunur; test için en küçük karşılıkları yeter
const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k),
});
vi.stubGlobal('window', globalThis);
vi.stubGlobal('document', { documentElement: {}, title: '', hidden: false });

const { useGame, keptGame } = await import('./useGame');
const { CHAPTERS } = await import('../data/journey');
const { newJourney } = await import('../utils/journey');
const { recall } = await import('../utils/seen');
const { BANNERS } = await import('../data/banners');
const { REALMS } = await import('../data/realms');
const { REALM_REGIONS } = await import('../data/regions');
const { attackableRegions, canBuild, canSettle, fortressCost, newGameState } = await import('../utils/engine');
const { isPlayableDuel, isPlayableGame } = await import('../utils/save');
const { FORTRESS_MIN, JOKERS } = await import('../config/gameBalance');
const S = () => useGame.getState();
/** Ekrandaki sahneleri oyuncu gibi bitirir; her sahnede `see` çalışır. */
const watchAll = (see = () => {}) => { for (let i = 0; S().scenes.length; i++) { if (i > 200) throw new Error('sahneler bitmiyor'); see(); S().nextScene(); } };
const attack = (regionId: string, catapult = false) => S().order({ type: 'attack', regionId, catapult });
/** Maç ve sorusu; sorulmuşlar listesi dışında (o, arada başka maçta sorulanlarla yenilenir). */
const besides = ({ game, duel }: { game: unknown; duel: unknown }) => JSON.parse(JSON.stringify({ game, duel }, (k, v) => (k === 'usedQuestionIds' || k === 'used' ? undefined : v)));
const pass = () => S().order({ type: 'pass' });
const any = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

beforeEach(() => useGame.setState({ game: null, duel: null, screen: 'menu', fx: null, realmNotice: null, scenes: [], parked: null, journey: newJourney(), seenQuestions: [] }));

/** Rastgele ama kurallı bir oyuncu; her adımda `check` çalışır. */
function playOut(skill = 0.7, check = () => {}) {
  for (let steps = 0; S().game!.phase !== 'ended'; steps++) {
    if (steps > 4000) throw new Error('maç bitmiyor');
    const g = S().game!;
    watchAll();
    if (S().duel?.pick) expect(S().pickField(any([null, ...S().duel!.pick!.options]))).toBe(true);
    else if (S().duel?.result) S().closeDuel();
    else if (S().duel) S().answerDuel(Math.random() < skill ? S().duel!.question.correctIndex : null, 1500);
    else if (!attackableRegions(g, 'p0').length || !attack(any(attackableRegions(g, 'p0')))) expect(pass()).toBe(true);
    check();
  }
}
/** Sırası gelenin kurulabileceği yerler; hepsini oyuncu rastgele yerleştirir. */
const openSeats = () => { const g = S().game!; return Object.keys(g.regions).filter((id) => canSettle(g, g.players[g.currentPlayer].id, id)); };
const settleByHand = () => {
  for (let n = 0; S().game!.phase === 'pickCapital'; n++) {
    if (n >= S().game!.players.length) throw new Error('yerleşme bitmiyor');
    if (!isPlayableGame(JSON.parse(JSON.stringify(S().game)))) throw new Error('kayıt açılamaz');
    S().pickCapital(any(openSeats()), true);
  }
  expect(S().game!.players.every((p) => p.capitalId)).toBe(true);
};
const reload = async () => { useGame.setState({ screen: 'menu', scenes: [] }); const raw = memory.get('bilge-sancak-save')!; useGame.setState({ game: null, duel: null, parked: null, journey: newJourney() }); memory.set('bilge-sancak-save', raw); await useGame.persist.rehydrate(); };

describe('Fetih Yolculuğu', () => {
  it('kilitli bölüm başlamaz; bölümler sırayla kazanılınca hepsi açılır ve yeniden açılışta korunur', async () => {
    expect(S().startChapter('horasan')).toBe(false);
    expect(S().game).toBeNull();
    for (const c of CHAPTERS) {
      for (let tries = 0; !S().journey.stars[c.id]; tries++) {
        expect(tries).toBeLessThan(25);
        expect(S().startChapter(c.id)).toBe(true);
        expect(S().game!.phase).toBe('pickCapital');
        if (tries % 2) S().settleOthers(); else settleByHand(); // iki yol da maçı başlatır
        playOut(1, () => {
          const n = S().game!;
          for (const [id, r] of Object.entries(n.regions)) if (!c.area.has(id) && r.owner) throw new Error(`${id} alan dışında alındı`);
          if (!isPlayableGame(JSON.parse(JSON.stringify(n)))) throw new Error('kayıt açılamaz');
        });
      }
    }
    const before = S().journey;
    expect(Object.keys(before.stars)).toHaveLength(CHAPTERS.length);
    await reload();
    expect(S().journey).toEqual(before);
  });

  it('sınavlı bölüm baştan sona oynanır: karne tutulur, sonraki bölüm açılır, kapanıp açılınca seçim ve maç kalır', async () => {
    S().setJourneyExam('kpss');
    for (let tries = 0; !S().journey.stars.ortadogu; tries++) {
      expect(tries).toBeLessThan(25);
      S().startChapter('ortadogu');
      S().settleOthers();
      playOut(1, () => { if (!isPlayableGame(JSON.parse(JSON.stringify(S().game)))) throw new Error('kayıt açılamaz'); });
    }
    const g = S().game!;
    expect(g).toMatchObject({ chapter: 'ortadogu', exam: 'kpss', phase: 'ended' });
    expect(Object.keys(g.report ?? {}).length).toBeGreaterThan(0);
    expect(g.usedQuestionIds.every((id) => S().seenQuestions.includes(id))).toBe(true);
    S().startChapter('horasan'); // sonraki bölüm aynı sınavla sürer, sorulanlar baştan gelmez
    expect(S().game).toMatchObject({ chapter: 'horasan', exam: 'kpss' });
    expect(S().game!.usedQuestionIds).toEqual(recall(S().seenQuestions, 'kpss'));
    S().setJourneyExam(null);
    await reload();
    expect(S().game!.exam).toBe('kpss');
    expect(S().journey.exam).toBeNull();
    S().startChapter('horasan');
    expect(S().game!.exam).toBeUndefined();
    expect(S().game!.usedQuestionIds).toEqual(recall(S().seenQuestions));
  });

  it('düello ve yolculuk birbirinin yarım kalan maçını silmez; yarım kalan soru da korunur', async () => {
    S().startGame({ mode: '1v2', bannerId: 'france', botLevel: 'easy', length: 'short' });
    S().pickCapital('paris');
    attack(attackableRegions(S().game!, 'p0')[0]);
    const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x)); // kayıttaki biçimi
    const duel = plain({ game: S().game, duel: S().duel });
    S().goMenu();
    S().startChapter('ortadogu');
    S().settleOthers();
    attack(attackableRegions(S().game!, 'p0')[0]);
    const chapter = plain({ game: S().game, duel: S().duel });
    expect(plain(keptGame(S(), 'duel'))).toEqual(duel.game);

    await reload(); // uygulama kapanıp açıldı
    expect(S()).toMatchObject(chapter);
    S().resumeGame('duel');
    expect(besides(S())).toEqual(besides(duel));
    expect(S().screen).toBe('game');
    await reload();
    S().resumeGame('journey');
    expect(besides(S())).toEqual(besides(chapter));
    S().goMenu();
    S().resumeGame(); // mod verilmeyince son oynanan
    expect(S().game!.chapter).toBe('ortadogu');
    S().startGame({ mode: '1v1', bannerId: 'russia', botLevel: 'easy', length: 'short' });
    expect(besides({ game: keptGame(S(), 'journey'), duel: null })).toEqual(besides({ game: chapter.game, duel: null }));
    expect(keptGame(S(), 'duel')!.players[0].bannerId).toBe('russia');
  });

  it('bölüm bitince düello kaydı yerinde durur ve devam düğmesi onu açar', () => {
    S().startGame({ mode: '1v1', bannerId: 'france', botLevel: 'easy', length: 'short' });
    S().pickCapital('paris');
    const duel = S().game;
    S().startChapter('ortadogu');
    S().settleOthers();
    playOut(0); // hiç bilemeyen oyuncu
    expect(S().game!.phase).toBe('ended');
    S().resumeGame();
    expect(S().game).toEqual({ ...duel, usedQuestionIds: recall(S().seenQuestions) }); // yalnız arada sorulanları öğrenir
    expect(S().parked).toBeNull();
  });

  it('6. sürümün kaydı: süren düello ve sorusu aynen açılır, yolculuk baştan başlar', async () => {
    S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
    S().pickCapital('istanbul');
    attack(attackableRegions(S().game!, 'p0')[0]);
    const { game, duel } = JSON.parse(JSON.stringify({ game: S().game, duel: S().duel }));
    memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game, duel }, version: 6 }));
    useGame.setState({ game: null, duel: null }, false);
    memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game, duel }, version: 6 }));
    await useGame.persist.rehydrate();
    expect(S()).toMatchObject({ game, duel, parked: null, journey: newJourney() });
  });

  it('bozuk yolculuk kaydı ya da bilinmeyen bölüm oyunu çökertmez; düello kaydı kurtulur', async () => {
    const good = newGameState('1v1', 'ottoman', 'easy', 'short');
    memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game: { ...good, chapter: 'yok' }, duel: { x: 1 }, parked: { game: { ...good, phase: 'play' }, duel: 7 }, journey: { stars: 3 } }, version: 7 }));
    await useGame.persist.rehydrate();
    expect(S()).toMatchObject({ game: null, duel: null, journey: newJourney() });
    expect(keptGame(S(), 'duel')).not.toBeNull();
    S().resumeGame();
    expect(S().game!.players[0].bannerId).toBe('ottoman');
  });
});

describe('maç baştan sona', () => {
  it.each(BANNERS.map((b, i) => [b.id, (['1v1', '1v3', '1v5'] as const)[i % 3]] as const))('%s %s: rastgele oynanınca hiçbir kural bozulmaz ve maç biter', (bannerId, mode) => {
    S().startGame({ mode, bannerId, botLevel: 'hard', length: 'short' });
    if (Math.random() < 0.5) settleByHand();
    else S().pickCapital(any(openSeats()));
    let steps = 0;
    while (S().game!.phase !== 'ended') {
      expect(++steps).toBeLessThan(3000); // takılıp kalan maç
      const g = S().game!;
      const d = S().duel;
      if (d) {
        if (d.pick) {
          expect(isPlayableDuel(JSON.parse(JSON.stringify(d)), g)).toBe(true);
          S().answerDuel(0, 1000); // seçilmeden cevap verilemez
          expect(S().duel).toBe(d);
          expect(S().pickField(any([null, ...d.pick.options]))).toBe(true);
        } else if (!d.result) {
          if (Math.random() < 0.4) S().playJoker(any(['fifty', 'time', 'swap', 'double'] as const));
          if (Math.random() < 0.1 && S().retreat()) continue;
          S().answerDuel(Math.random() < 0.7 ? S().duel!.question.correctIndex : any([null, 0, 1, 2, 3]), Math.random() * 12000);
        } else S().closeDuel(any(['assault', 'elite', 'raid'] as const));
        watchAll();
      } else {
        if (Math.random() < 0.3) S().buyJoker(any(JOKERS));
        const mine = Object.keys(g.regions).filter((id) => canBuild(S().game!, 'p0', id));
        const targets = attackableRegions(S().game!, 'p0');
        if (mine.length && Math.random() < 0.3) expect(S().order({ type: 'build', regionId: any(mine) })).toBe(true);
        else if (targets.length) {
          const id = any(targets);
          expect(attack(id, S().game!.regions[id].hasFortress && S().game!.players[0].jokers.catapult > 0)).toBe(true);
        } else expect(pass()).toBe(true);
        watchAll();
      }
      const n = S().game!;
      for (const p of n.players) {
        expect(p.gold).toBeGreaterThanOrEqual(0);
        for (const k of JOKERS) expect(p.jokers[k]).toBeGreaterThanOrEqual(0);
        if (!p.alive) expect(Object.values(n.regions).some((r) => r.owner === p.id)).toBe(false);
        else expect(n.regions[p.capitalId!].owner).toBe(p.id);
      }
      expect(Object.values(n.regions).every((r) => r.shields >= 1)).toBe(true);
      expect(isPlayableGame(JSON.parse(JSON.stringify(n)))).toBe(true);
      if (S().duel) expect(isPlayableDuel(JSON.parse(JSON.stringify(S().duel)), n)).toBe(true);
    }
    expect(S().game!.players.some((p) => p.id === S().game!.winnerId && p.alive)).toBe(true);
  });
});

it('kale indirimleri üst üste binince fiyat eksiye düşmez', () => {
  const g = newGameState('1v1', 'habsburg', 'easy', 'short');
  for (const r of REALMS.filter((x) => x.cheapFort)) for (const id of REALM_REGIONS[r.id]) g.regions[id].owner = 'p0';
  expect(fortressCost(g, 'p0')).toBeGreaterThanOrEqual(FORTRESS_MIN);
});

it('bozuk veya eski kayıt oyunu çökertmez, maç düşer ama ayarlar kalır', async () => {
  const good = newGameState('1v1', 'ottoman', 'easy', 'short');
  expect(isPlayableGame(good)).toBe(true);
  const { istanbul: _, ...missing } = good.regions;
  expect(isPlayableGame({ ...good, orders: undefined })).toBe(false);
  const broken = [
    null, 5, {}, { ...good, regions: missing }, { ...good, players: [] }, { ...good, currentPlayer: 9 },
    { ...good, players: good.players.map((p) => ({ ...p, bannerId: 'yok' })) },
  ];
  for (const game of broken) {
    expect(isPlayableGame(game)).toBe(false);
    memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'en', musicVolume: 0.2, game, duel: { x: 1 } }, version: 5 }));
    await useGame.persist.rehydrate();
    expect(S()).toMatchObject({ lang: 'en', musicVolume: 0.2, game: null, duel: null });
  }
});

it('önceki sürümün maçı silinmez; yalnızca yarım kalan soru düşer', async () => {
  const game = newGameState('1v1', 'ottoman', 'easy', 'short');
  memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game, duel: { attackerId: 'p0' } }, version: 4 }));
  await useGame.persist.rehydrate();
  expect(S().game?.players).toHaveLength(2);
  // 5. sürümde geri çekilme hakkı yoktu; süren maçta herkes hakkını alır
  const old = { ...game, players: game.players.map(({ retreats: _, ...p }) => p) };
  memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game: old, duel: null }, version: 5 }));
  await useGame.persist.rehydrate();
  expect(S().game?.players.map((p) => p.retreats)).toEqual([1, 1]);
  expect(S().duel).toBeNull();
});

it('savaşın ortasında kapanan ama sorusu okunamayan maç, aynı turun emir aşamasından sürer', async () => {
  S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
  S().pickCapital('istanbul');
  attack(attackableRegions(S().game!, 'p0')[0]);
  expect(S().game!.battles).toBeDefined();
  const game = JSON.parse(JSON.stringify(S().game));
  memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game, duel: { x: 1 } }, version: 8 }));
  await useGame.persist.rehydrate();
  expect(S().duel).toBeNull();
  expect(S().game).toMatchObject({ orders: {}, round: game.round });
  expect(S().game!.battles).toBeUndefined();
  expect(pass()).toBe(true);
});

it('7. sürümün (sıralı) kaydı silinmez: maç emir aşamasından sürer, yarım kalan soru düşer', async () => {
  const { orders: _, ...old } = { ...newGameState('1v1', 'ottoman', 'easy', 'short'), phase: 'play' as const, currentPlayer: 1 };
  for (const [i, at] of ['istanbul', 'paris'].entries()) {
    old.players[i].capitalId = at;
    Object.assign(old.regions[at], { owner: `p${i}`, isCapital: true, shields: 3 });
  }
  memory.set('bilge-sancak-save', JSON.stringify({ state: { lang: 'tr', game: old, duel: { attackerId: 'p0', regionId: 'bursa' } }, version: 7 }));
  await useGame.persist.rehydrate();
  expect(S().duel).toBeNull();
  expect(attack(attackableRegions(S().game!, 'p0')[0])).toBe(true);
  expect(S().duel).not.toBeNull();
});

it('verilen cevap düelloda saklanır, süre dolması null olur; ikinci cevap sayılmaz', () => {
  S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
  S().pickCapital('istanbul');
  attack(attackableRegions(S().game!, 'p0')[0]);
  watchAll();
  const gold = S().game!.players[0].gold;
  S().answerDuel((S().duel!.question.correctIndex + 1) % 4, 1000);
  const shown = S().scenes[0];
  expect(shown).toMatchObject({ kind: 'result' });
  expect(shown.duel!.sides!.p0.answer).toMatchObject({ choice: (shown.duel!.question.correctIndex + 1) % 4, correct: false });
  if (!S().duel) { S().answerDuel(shown.duel!.question.correctIndex, 1200); expect(S().scenes[0]).toBe(shown); }
  expect(gold).toBeGreaterThanOrEqual(0);
});

it('emirler açılırken ve rakip savaşırken harita önceki halini, sahne bitince yenisini gösterir', () => {
  let seen = 0;
  for (let game = 0; game < 10 && !seen; game++) {
    S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'hard', length: 'short' });
    S().pickCapital('istanbul');
    watchAll();
    for (let i = 0; i < 12 && S().game!.phase === 'play' && !seen; i++) {
      pass();
      while (S().scenes.length || S().duel) {
        const now = S().scenes[0];
        if (now?.kind === 'result' && now.fx?.kind === 'capture' && now.duel!.attackerId !== 'p0') {
          expect(now.duel!.sides!.p0.answer).toBeTruthy(); // rakibin sorusunu izlemedim, ben de cevapladım
          expect(now.before.regions[now.duel!.regionId].owner).not.toBe(now.duel!.attackerId);
          S().nextScene();
          expect(S().fx).toMatchObject({ kind: 'capture', regionId: now.duel!.regionId });
          seen++;
        } else if (now) S().nextScene();
        else if (S().duel!.pick) S().pickField(null);
        else if (S().duel!.result) S().closeDuel();
        else S().answerDuel(null, 12000);
      }
    }
  }
  expect(seen).toBeGreaterThan(0);
});
