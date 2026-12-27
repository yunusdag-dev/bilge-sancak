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
const { BANNERS } = await import('../data/banners');
const { REALMS } = await import('../data/realms');
const { REALM_REGIONS } = await import('../data/regions');
const { attackableRegions, canBuild, fortressCost, newGameState } = await import('../utils/engine');
const { isPlayableDuel, isPlayableGame } = await import('../utils/save');
const { FORTRESS_MIN, JOKERS } = await import('../config/gameBalance');
const S = () => useGame.getState();
const any = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

beforeEach(() => useGame.setState({ game: null, duel: null, screen: 'menu', fx: null, realmNotice: null, watch: null, parked: null, journey: newJourney() }));

/** Rastgele ama kurallı bir oyuncu; her adımda `check` çalışır. */
function playOut(skill = 0.7, check = () => {}) {
  for (let steps = 0; S().game!.phase !== 'ended'; steps++) {
    if (steps > 4000) throw new Error('maç bitmiyor');
    const g = S().game!;
    if (S().duel) {
      if (S().duel!.result) S().closeDuel();
      else S().answerDuel(Math.random() < skill ? S().duel!.question.correctIndex : null, 1500);
    } else if (S().watch) S().endWatch();
    else if (g.players[g.currentPlayer].isBot) S().botAct();
    else if (!attackableRegions(g, 'p0').length || !S().beginAttack(any(attackableRegions(g, 'p0')))) S().passTurn();
    check();
  }
}
const reload = async () => { useGame.setState({ screen: 'menu', watch: null }); const raw = memory.get('bilge-sancak-save')!; useGame.setState({ game: null, duel: null, parked: null, journey: newJourney() }); memory.set('bilge-sancak-save', raw); await useGame.persist.rehydrate(); };

describe('Fetih Yolculuğu', () => {
  it('kilitli bölüm başlamaz; bölümler sırayla kazanılınca hepsi açılır ve yeniden açılışta korunur', async () => {
    expect(S().startChapter('horasan')).toBe(false);
    expect(S().game).toBeNull();
    for (const c of CHAPTERS) {
      for (let tries = 0; !S().journey.stars[c.id]; tries++) {
        expect(tries).toBeLessThan(25);
        expect(S().startChapter(c.id)).toBe(true);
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

  it('düello ve yolculuk birbirinin yarım kalan maçını silmez; yarım kalan soru da korunur', async () => {
    S().startGame({ mode: '1v2', bannerId: 'france', botLevel: 'easy', length: 'short' });
    S().pickCapital('paris');
    S().beginAttack(attackableRegions(S().game!, 'p0')[0]);
    const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x)); // kayıttaki biçimi
    const duel = plain({ game: S().game, duel: S().duel });
    S().goMenu();
    S().startChapter('ortadogu');
    S().beginAttack(attackableRegions(S().game!, 'p0')[0]);
    const chapter = plain({ game: S().game, duel: S().duel });
    expect(plain(keptGame(S(), 'duel'))).toEqual(duel.game);

    await reload(); // uygulama kapanıp açıldı
    expect(S()).toMatchObject(chapter);
    S().resumeGame('duel');
    expect(S()).toMatchObject({ ...duel, screen: 'game' });
    await reload();
    S().resumeGame('journey');
    expect(S()).toMatchObject({ ...chapter, screen: 'game' });
    S().goMenu();
    S().resumeGame(); // mod verilmeyince son oynanan
    expect(S().game!.chapter).toBe('ortadogu');
    S().startGame({ mode: '1v1', bannerId: 'russia', botLevel: 'easy', length: 'short' });
    expect(keptGame(S(), 'journey')).toEqual(chapter.game);
    expect(keptGame(S(), 'duel')!.players[0].bannerId).toBe('russia');
  });

  it('bölüm bitince düello kaydı yerinde durur ve devam düğmesi onu açar', () => {
    S().startGame({ mode: '1v1', bannerId: 'france', botLevel: 'easy', length: 'short' });
    S().pickCapital('paris');
    const duel = S().game;
    S().startChapter('ortadogu');
    playOut(0); // hiç bilemeyen oyuncu
    expect(S().game!.phase).toBe('ended');
    S().resumeGame();
    expect(S().game).toBe(duel);
    expect(S().parked).toBeNull();
  });

  it('6. sürümün kaydı: süren düello ve sorusu aynen açılır, yolculuk baştan başlar', async () => {
    S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
    S().pickCapital('istanbul');
    S().beginAttack(attackableRegions(S().game!, 'p0')[0]);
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
    S().pickCapital(any(Object.keys(S().game!.regions)));
    let steps = 0;
    while (S().game!.phase !== 'ended') {
      expect(++steps).toBeLessThan(3000); // takılıp kalan maç
      const g = S().game!;
      const d = S().duel;
      if (d) {
        if (!d.result) {
          if (Math.random() < 0.4) S().playJoker(any(['fifty', 'time', 'swap', 'double'] as const));
          if (Math.random() < 0.1 && S().retreat()) continue;
          S().answerDuel(Math.random() < 0.7 ? S().duel!.question.correctIndex : any([null, 0, 1, 2, 3]), Math.random() * 12000);
        } else S().closeDuel(any(['assault', 'elite', 'raid'] as const));
      } else if (S().watch) S().endWatch();
      else if (g.players[g.currentPlayer].isBot) S().botAct();
      else {
        if (Math.random() < 0.3) S().buyJoker(any(JOKERS));
        const mine = Object.keys(g.regions).filter((id) => canBuild(S().game!, id));
        const targets = attackableRegions(S().game!, 'p0');
        if (mine.length && Math.random() < 0.3) S().buildFortress(any(mine));
        else if (targets.length) {
          const id = any(targets);
          S().beginAttack(id, S().game!.regions[id].hasFortress && S().game!.players[0].jokers.catapult > 0);
        } else S().passTurn();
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

it('verilen cevap düelloda saklanır, süre dolması null olur', () => {
  S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'easy', length: 'short' });
  S().pickCapital('istanbul');
  S().beginAttack(attackableRegions(S().game!, 'p0')[0]);
  S().answerDuel(2, 1000);
  expect(S().duel!.choice).toBe(2);
  S().answerDuel(1, 1200); // ikinci cevap sayılmaz
  expect(S().duel!.choice).toBe(2);
});

it('rakibin savaşı ekranda oynarken harita önceki halini, bitince yenisini gösterir', () => {
  S().startGame({ mode: '1v1', bannerId: 'ottoman', botLevel: 'hard', length: 'short' });
  S().pickCapital('istanbul');
  for (let i = 0; i < 60 && !S().watch; i++) {
    S().passTurn();
    S().botAct();
    if (S().duel) { S().answerDuel(null, 12000); while (S().duel) { S().closeDuel(); if (S().duel && !S().duel!.result) S().answerDuel(null, 12000); } }
  }
  const w = S().watch!;
  expect(w.before.players[w.before.currentPlayer].id).toBe(w.attackerId); // sıra hâlâ rakipte görünür
  expect(S().fx).toBeNull();
  const frozen = S().game;
  S().botAct(); // izlerken ikinci hamle yapılmaz
  expect(S().game).toBe(frozen);
  S().endWatch();
  expect(S().watch).toBeNull();
  expect(S().fx?.regionId).toBe(w.regionId);
});
