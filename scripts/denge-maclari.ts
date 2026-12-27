/** Bot-bot maçları: oyunun gerçek kural ve bot kodunu oynatır, denge sayılarını toplar. scripts/denge.mjs çalıştırır. */
import { BANNERS } from '../src/data/banners';
import type { Difficulty, GameLength, GameMode, GameState } from '../src/types';
import { botReply, botShop, chooseBotAction, chooseBotCapital, watchDelay } from '../src/utils/botAI';
import { advance, applyResult, build, canAttack, computeResult, canBuild, fortCount, fortQuota, isStrategic, newGameState, pushLog, regionCount, scoreOf, setCapital } from '../src/utils/engine';
import { BOT_DECIDE_FULL_SPEED, BOT_DECIDE_MS, WATCH } from '../src/config/gameBalance';
import { newChapterGame, starsOf } from '../src/utils/journey';
import { hash32, withRng } from '../src/utils/rng';
import { openStage, resolveBotAttack, startAttack } from '../src/utils/turn';

/** Aynı bölgeye, kaleli ve kalesizken aynı koşulda tek hamlelik saldırılar: kalenin net savunma etkisi. */
export function fortTest(n: number, level: Difficulty) {
  const out = { kaleli: 0, kalesiz: 0 };
  for (const fort of [true, false]) for (let i = 0; i < n; i++) withRng({ s: hash32(`kale:${i}`) }, () => {
    const g: GameState = { ...newGameState('1v1', 'france', level, 'normal'), simulated: true };
    for (const p of g.players) Object.assign(p, { isBot: true, botLevel: level, bannerId: p.id === 'p0' ? 'france' : 'mamluk' });
    setCapital(g, 'p0', 'istanbul', 'tr');
    Object.assign(g.regions.aegean, { owner: 'p1', hasFortress: fort });
    g.phase = 'play';
    let base = startAttack(g, 'p0', 'aegean', false)!;
    for (let go = true; go; base = { ...base, stage: base.stage + 1 }) {
      const d = openStage(g, base);
      go = applyResult(g, d, computeResult(g, d, botReply(g, g.players[0], d.question, d.phase), botReply(g, g.players[1], d.question)), 'tr').continues;
    }
    if (g.regions.aegean.owner === 'p0') out[fort ? 'kaleli' : 'kalesiz']++;
  });
  return out;
}

export interface Setup { n: number; mode: GameMode; length: GameLength; level: Difficulty; from?: number; style?: 'kaleci' | 'cekilmez' | 'normal'; chapter?: string }

export function run({ n, mode, length, level, from = 0, style = 'normal', chapter }: Setup) {
  const o: Record<string, number> = {};
  const add = (k: string, v = 1) => { o[k] = (o[k] ?? 0) + v; };
  for (let i = from; i < from + n; i++) withRng({ s: hash32(`denge:${i}`) }, () => {
    const banner = BANNERS[i % BANNERS.length].id;
    const g: GameState = { ...(chapter ? newChapterGame(chapter, banner, [], 'tr') : newGameState(mode, banner, level, length)), simulated: true };
    // Bölümde `level` oyuncunun yerine oynayan botun seviyesidir; rakipler bölümün kendi seviyesinde kalır
    for (const p of g.players) if (!chapter || p.id === 'p0') Object.assign(p, { isBot: true, botLevel: level });
    const hero = g.players[chapter ? 0 : i % g.players.length]; // incelenen oyuncu; sıra üstünlüğü eşit dağılsın
    if (style === 'cekilmez') hero.retreats = 0;
    if (!chapter) for (const p of g.players) setCapital(g, p.id, chooseBotCapital(g, p), 'tr');
    g.phase = 'play';
    let guard = 0;
    while (g.phase === 'play') {
      if (++guard > 3000) throw new Error('maç bitmiyor');
      const p = g.players[g.currentPlayer];
      botShop(g, p);
      add('hamle');
      let act = chooseBotAction(g, p);
      if (style === 'kaleci' && p === hero) {
        const spot = Object.keys(g.regions).filter((id) => canBuild(g, id)).sort((a, b) => +isStrategic(g, p.id, b) - +isStrategic(g, p.id, a))[0];
        if (spot) act = { type: 'build', regionId: spot };
      }
      if (fortCount(g, p.id) >= fortQuota(g, p.id)) add('kotaDolu');
      if (act.type === 'build') {
        if (!canBuild(g, act.regionId)) throw new Error('kural dışı kale');
        add('kale');
        if (isStrategic(g, p.id, act.regionId)) add('stratejikKale');
        build(g, act.regionId, 'tr');
      } else if (act.type === 'attack') {
        if (!canAttack(g, p.id, act.regionId)) throw new Error('komşu olmayan saldırı');
        const r = g.regions[act.regionId];
        const kind = r.owner === null ? 'tarafsiz' : r.isCapital ? 'baskent' : r.hasFortress ? 'kaleli' : 'kalesiz';
        const fresh = r.breach !== p.id && !act.catapult && r.shields === 1; // aynı koşulda karşılaştırmak için
        const base = startAttack(g, p.id, act.regionId, act.catapult)!;
        const had = p.retreats;
        const { steps } = resolveBotAttack(g, base, 'tr');
        add('saldiri');
        if (act.catapult) add('mancinik');
        add('soru', steps.length);
        add('cekilme', had - p.retreats);
        add('izlemeMs', steps.reduce((sum, s) => sum + watchDelay(s.timeMs, g.players.length - 1) + WATCH.verdictMs, 0));
        if (fresh) { add(`${kind}Deneme`); if (g.regions[act.regionId].owner === p.id) add(`${kind}Alinan`); }
      } else {
        add('bosPas');
        pushLog(g, 'pas');
        advance(g);
      }
      add('kararMs', ((BOT_DECIDE_MS[level][0] + BOT_DECIDE_MS[level][1]) / 2) * Math.min(1, BOT_DECIDE_FULL_SPEED / (g.players.length - 1)));
      const most = Math.max(...g.players.map((x) => fortCount(g, x.id)));
      o.enCokKale = Math.max(o.enCokKale ?? 0, most);
    }
    add('mac');
    add('tur', Math.min(g.round, g.maxRounds));
    if (g.players.filter((p) => p.alive).length === 1) add('erkenBiten');
    add('elenen', g.players.filter((p) => !p.alive).length);
    add('sondaKale', g.players.reduce((sum, p) => sum + fortCount(g, p.id), 0));
    add('oyuncu', g.players.length);
    add('bolge', g.players.reduce((sum, p) => sum + regionCount(g, p.id), 0));
    const top = g.players.map((p) => scoreOf(g, p)).sort((a, b) => b - a);
    add('fark', top[0] / Math.max(1, top[1]));
    if (g.winnerId === hero.id) add('kahraman');
    if (chapter) add(`yildiz${starsOf(g)}`);
    add(`devlet:${g.players.find((p) => p.id === g.winnerId)!.bannerId}`);
    for (const p of g.players) add(`katilan:${p.bannerId}`);
  });
  return o;
}
