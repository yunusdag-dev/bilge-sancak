/** Bot-bot maçları: oyunun gerçek kural ve bot kodunu oynatır, denge sayılarını toplar. scripts/denge.mjs çalıştırır. */
import { BANNERS } from '../src/data/banners';
import type { Difficulty, GameLength, GameMode, GameState } from '../src/types';
import { botField, botReply, chooseBotAction, settleRest, watchDelay } from '../src/utils/botAI';
import { applyResult, canBuild, computeResult, fortCount, fortQuota, isStrategic, newGameState, regionCount, scoreOf, setCapital } from '../src/utils/engine';
import { BOT_DECIDE_MS, WATCH } from '../src/config/gameBalance';
import { newChapterGame, starsOf } from '../src/utils/journey';
import { hash32, random, withRng } from '../src/utils/rng';
import { decide, duelOf, giveAnswer, giveOrder, giveUp, pickField, run as playRound, useJoker, type Ctx, type Table } from '../src/utils/round';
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
    const g: GameState = { ...(chapter ? newChapterGame(chapter, banner, []) : newGameState(mode, banner, level, length)), simulated: true };
    // Bölümde `level` oyuncunun yerine oynayan botun seviyesidir; rakipler bölümün kendi seviyesinde kalır
    for (const p of g.players) if (!chapter || p.id === 'p0') Object.assign(p, { isBot: true, botLevel: level });
    const hero = g.players[chapter ? 0 : i % g.players.length]; // incelenen oyuncu; sıra üstünlüğü eşit dağılsın
    if (style === 'cekilmez') hero.retreats = 0;
    settleRest(g, 'tr');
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

/** Gerçek oyuncunun ölçümdeki taklidi: bot kurallarından ayrı durur ki bot güçlenince oyuncu da güçlenmiş sayılmasın. */
const PLAYERS = {
  acemi: { easy: 0.7, medium: 0.5, hard: 0.3 },
  ortalama: { easy: 0.85, medium: 0.66, hard: 0.45 },
  usta: { easy: 0.96, medium: 0.86, hard: 0.7 },
};
export interface HumanSetup { n: number; mode: GameMode; length: GameLength; level: Difficulty; from?: number; player: keyof typeof PLAYERS; chapter?: string }

/** Oyuncu botlara karşı: hamleler ve cevaplar oyundaki yolun aynısından geçer (emir, soru, joker, geri çekilme, gedik kararı). */
export function runHuman({ n, mode, length, level, from = 0, player, chapter }: HumanSetup) {
  const o: Record<string, number> = {};
  const add = (k: string, v = 1) => { o[k] = (o[k] ?? 0) + v; };
  for (let i = from; i < from + n; i++) withRng({ s: hash32(`insan:${i}`) }, () => {
    const banner = BANNERS[i % BANNERS.length].id;
    const g = chapter ? newChapterGame(chapter, banner, []) : newGameState(mode, banner, level, length);
    settleRest(g, 'tr');
    const me = g.players[0];
    const tb: Table = { game: g, duels: [] };
    const c: Ctx = { lang: 'tr', scenes: [], quiet: true };
    for (let guard = 0; g.phase === 'play'; guard++) {
      if (guard > 3000) throw new Error('maç bitmiyor');
      c.scenes.length = 0;
      const duel = duelOf(tb, 'p0');
      if (duel?.result) decide(tb, 'p0', 'assault', c);
      else if (duel?.pick) pickField(tb, 'p0', botField(g, { ...me, botLevel: 'hard' }, duel.pick.options), c);
      else if (duel) {
        const knows = () => random() < PLAYERS[player][duel.question.difficulty];
        let correct = knows();
        if (!correct && useJoker(tb, 'p0', 'fifty', c)) correct = random() < 0.6;
        const risky = duel.attackerId === 'p0' && (duel.phase === 'storm' || duel.phase === 'keep' || me.streak >= 2);
        if (!correct && risky && random() < 0.5 && giveUp(tb, 'p0', c)) add('cekilme');
        else giveAnswer(tb, 'p0', { correct, timeMs: 3500 + random() * 5000, choice: null }, c);
      } else if (!giveOrder(tb, 'p0', chooseBotAction(g, { ...me, botLevel: 'medium' }))) giveOrder(tb, 'p0', { type: 'pass' });
      playRound(tb, c);
    }
    add('mac');
    if (g.winnerId === 'p0') add('kazanan');
    if (!me.alive) add('elenen');
    add(`yildiz${starsOf(g)}`);
    const best = Math.max(...g.players.slice(1).map((p) => scoreOf(g, p)));
    add('oran', scoreOf(g, me) / Math.max(1, best));
  });
  return o;
}
