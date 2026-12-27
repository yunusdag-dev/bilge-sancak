/** Bot-bot maçları: oyunun gerçek kural ve bot kodunu oynatır, denge sayılarını toplar. scripts/denge.mjs çalıştırır. */
import { BANNERS } from '../src/data/banners';
import type { Difficulty, GameLength, GameMode, GameState } from '../src/types';
import { botReply, chooseBotCapital, watchDelay } from '../src/utils/botAI';
import { applyResult, canBuild, computeResult, fortCount, fortQuota, isStrategic, newGameState, regionCount, scoreOf, setCapital } from '../src/utils/engine';
import { BOT_DECIDE_MS, WATCH } from '../src/config/gameBalance';
import { newChapterGame, starsOf } from '../src/utils/journey';
import { hash32, withRng } from '../src/utils/rng';
import { run as playRound, type Ctx } from '../src/utils/round';
import { openStage, startAttack } from '../src/utils/turn';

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
    const table = { game: g, duels: [] };
    while (g.phase === 'play') {
      if (++guard > 200) throw new Error('maç bitmiyor');
      const c: Ctx = { lang: 'tr', scenes: [], quiet: true };
      const spot = style === 'kaleci' && hero.alive && Object.keys(g.regions).filter((id) => canBuild(g, hero.id, id)).sort((a, b) => +isStrategic(g, hero.id, b) - +isStrategic(g, hero.id, a))[0];
      if (spot) g.orders[hero.id] = { type: 'build', regionId: spot };
      for (const p of g.players) if (p.alive && fortCount(g, p.id) >= fortQuota(g, p.id)) add('kotaDolu');
      const had = g.players.reduce((n, p) => n + p.retreats, 0);
      const was = structuredClone(g.regions);
      playRound(table, c);
      add('cekilme', had - g.players.reduce((n, p) => n + p.retreats, 0));
      const [open, ...rest] = c.scenes;
      const targets = open.orders!.flatMap((o) => (o.order.type === 'attack' ? [o.order.regionId] : []));
      for (const { id, order } of open.orders!) {
        add('hamle');
        if (order.type === 'build') { add('kale'); if (isStrategic(g, id, order.regionId)) add('stratejikKale'); }
        if (order.type === 'pass') add('bosPas');
        if (order.type !== 'attack') continue;
        add('saldiri');
        if (order.catapult) add('mancinik');
        const r = was[order.regionId];
        if (targets.filter((x) => x === order.regionId).length > 1) { add('yarisan'); continue; }
        if (r.breach === id || order.catapult || r.shields > 1) continue; // aynı koşulda karşılaştırmak için
        const kind = r.owner === null ? 'tarafsiz' : r.isCapital ? 'baskent' : r.hasFortress ? 'kaleli' : 'kalesiz';
        add(`${kind}Deneme`);
        if (g.regions[order.regionId].owner === id) add(`${kind}Alinan`);
      }
      for (const { watch } of rest) if (watch) {
        if (watch.contest) { add('yaris'); if (watch.contest.winnerId) add('yarisKazanan'); if (watch.contest.winnerId === was[watch.regionId].owner) add('yarisSavunan'); add('izlemeMs', WATCH.minMs + WATCH.verdictMs * 2); }
        add('soru', watch.steps.length);
        add('izlemeMs', watch.steps.reduce((sum, x) => sum + watchDelay(x.timeMs, g.players.length - 1) + WATCH.verdictMs, 0));
      }
      add('kararMs', (BOT_DECIDE_MS[level][0] + BOT_DECIDE_MS[level][1]) / 2);
      o.enCokKale = Math.max(o.enCokKale ?? 0, ...g.players.map((x) => fortCount(g, x.id)));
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
