/**
 * Eş zamanlı tur: herkes gizlice emir verir, son emir gelince hepsi birden açılır.
 *   1. Kaleler dikilir, kuşatma paraları ödenir, mancınıklar atılır.
 *   2. Savaşlar çözülür: önce sıradan bölgeler, en son başkentler. Ortak katılımcısı olmayan savaşlar aynı anda oynanır.
 *   3. Aynı yere birden çok kişi saldırdıysa üç soruluk yarış yapılır.
 *      Yarışanlar birer sorunun, kale ya da başkent savunan ilk sorunun alanını seçer (pickField).
 *   4. Tur biter, herkes gelirini birlikte alır.
 * Hem bota karşı maç hem arkadaş maçı bunu kullanır. Masayı yerinde değiştirir; kopyayı almak çağıranın işidir.
 *
 * İki telefon cevapları farklı sırayla alabilir. Sonuç aynı kalsın diye aynı anda süren savaşlar birbirinin
 * okuduğu hiçbir şeye dokunmaz: zar ve soru listesi savaşa özeldir, gönüllü katılım tur sonunda işlenir,
 * önde olan oyuncu emirler açılırken sabitlenir.
 */
import type {
  AnswerResult, Battle, Contest, DuelJoker, DuelSide, DuelState, Field, FxEvent, GameState, JokerKind, Lang, Order, Question, Revealed, Scene, Tactic, Watch, WatchStep,
} from '../types';
import { CONTEST, JOKERS, JOKER_PRICES, MIN_ANSWER_MS, PICK_SECONDS, TIME_JOKER_SECONDS } from '../config/gameBalance';
import { botField, botReply, botShop, chooseBotAction } from './botAI';
import {
  applyOutcome, applyResult, attackCost, build, canAttack, canBuild, computeResult, duelSeconds, endIfDecided, endRound, fireCatapult, frontRunner, joinVassal, mkFx,
  nearestOwnedNeighbor, payAnswers, perkOf, pName, pushLog, raid, realmGained, realmIds, rewardFor, rName, siegePhase, spendJoker, stepOutcome,
} from './engine';
import { t } from './i18n';
import { hash32, nextRandom, random, withRng } from './rng';
import { fieldsOf, openContest, openStage, resolveBotAttack, watchStep, type AttackBase } from './turn';

/** Maçın o anki hali. duels: insanların cevap verdiği savaşlar; sonucu yazılı olan, saldıranın gedik kararını bekler. */
export interface Table { game: GameState; duels: DuelState[] }
/** scenes: ekranda oynayacak olaylar buraya eklenir. quiet: yalnızca ölçüm; haritanın kopyası alınmaz. */
export interface Ctx { lang: Lang; qv?: number; scenes: Scene[]; quiet?: boolean }

let sceneId = 1;
const find = (g: GameState, id: string | null | undefined) => g.players.find((p) => p.id === id) ?? null;
const human = (g: GameState, id: string | null | undefined) => { const p = find(g, id); return !!p && !p.isBot; };
const snap = (g: GameState, c: Ctx): GameState => (c.quiet ? g : structuredClone(g));
const show = (c: Ctx, s: Omit<Scene, 'id'>) => { c.scenes.push({ ...s, id: sceneId++ }); };
const realmOf = (playerId: string, realmId: string | null) => (realmId ? { playerId, realmId } : null);
/** Tur başına kayan koltuk sırası: aynı anda olan iki şeyden biri önce işlenmek zorundaysa bu her turda başkasıdır. */
const seatOrder = (g: GameState, id: string) => { const n = g.players.length; return (((Number(id.slice(1)) - g.round + 1) % n) + n) % n; };

// ---------- emirler ----------

/** Bu oyuncudan emir bekleniyor mu? */
export const canOrder = (g: GameState, id: string): boolean => {
  const p = find(g, id);
  return g.phase === 'play' && !g.battles && !!p && p.alive && !p.isBot && !g.orders[id];
};

/** Emri kilitler. Kurala uymuyorsa false döner ve hiçbir şey değişmez. */
export function giveOrder({ game: g }: Table, id: string, o: Order): boolean {
  if (!canOrder(g, id)) return false;
  if (o.type === 'attack') {
    if (!canAttack(g, id, o.regionId)) return false;
    if (o.catapult && (!g.regions[o.regionId].hasFortress || find(g, id)!.jokers.catapult <= 0)) return false;
  } else if (o.type === 'build' && !canBuild(g, id, o.regionId)) return false;
  g.orders[id] = o;
  return true;
}

/** Pazar yalnızca emrini henüz vermemiş oyuncuya açıktır. */
export function buy({ game: g }: Table, id: string, kind: JokerKind): boolean {
  const p = find(g, id);
  if (!canOrder(g, id) || !JOKERS.includes(kind) || p!.gold < JOKER_PRICES[kind]) return false;
  p!.gold -= JOKER_PRICES[kind];
  p!.jokers[kind] += 1;
  return true;
}

/** Bütün emirler verildi: botlar da kararını verir ve hepsi birden açılır. */
function reveal(tb: Table, c: Ctx) {
  const g = tb.game;
  const before = snap(g, c);
  // Botlar insanların emrine bakmaz: kararlarını emirlerden önceki haritaya göre verirler
  for (const p of g.players) if (p.alive && !g.orders[p.id]) { botShop(g, p); g.orders[p.id] = chooseBotAction(g, p); }
  g.front = frontRunner(g)?.id ?? null;
  const orders: Revealed[] = g.players.filter((p) => p.alive).sort((a, b) => seatOrder(g, a.id) - seatOrder(g, b.id)).map(({ id }) => {
    const order = g.orders[id];
    return { id, order, ...(order.type === 'attack' ? { fromId: nearestOwnedNeighbor(g, id, order.regionId) ?? order.regionId } : {}) };
  });
  const costs = orders.map(({ id, order }) => (order.type === 'attack' ? attackCost(g, id, order.regionId) : 0));
  let fx: FxEvent | null = null;
  for (const { id, order } of orders) {
    if (order.type === 'build') { const b = build(g, id, order.regionId, c.lang); if (!fx || !find(g, id)!.isBot) fx = b; }
    if (order.type === 'pass') pushLog(g, t(c.lang, 'log_pass', { a: pName(c.lang, find(g, id)) }));
  }
  const battles = new Map<string, Battle>();
  orders.forEach(({ id, order, fromId }, i) => {
    if (order.type !== 'attack') return;
    const { regionId } = order;
    find(g, id)!.gold -= costs[i];
    if (order.catapult) fireCatapult(g, id, regionId); // kaleyi başkasının mancınığı yıktıysa joker harcanmaz
    const at = battles.get(regionId);
    if (at) return void at.attackers.push({ id, fromId: fromId! });
    const seed = Math.floor(random() * 4294967296);
    battles.set(regionId, { regionId, attackers: [{ id, fromId: fromId! }], capital: g.regions[regionId].isCapital, seed, rng: { s: seed }, used: [] });
  });
  g.orders = {};
  g.battles = [...battles.values()];
  g.taken = [];
  g.done = [];
  show(c, { kind: 'reveal', before, orders, fx, realm: null });
}

// ---------- savaşların sırası ----------

const partiesOf = (g: GameState, b: Battle): string[] => [...new Set([...b.attackers.map((a) => a.id), ...(find(g, g.regions[b.regionId].owner)?.alive ? [g.regions[b.regionId].owner!] : [])])];

/** Aynı anda süren savaşların soruları maçın listesine sabit bir sırayla katılır. */
function mergeAsked(g: GameState) {
  const base = new Set(g.usedQuestionIds);
  const lists = (g.done ?? []).filter((b) => b.used.length).sort((a, b) => (a.regionId < b.regionId ? -1 : 1)).map((b) => b.used);
  g.done = [];
  if (!lists.length) return;
  const kept = g.usedQuestionIds.filter((id) => lists.every((l) => l.includes(id)));
  g.usedQuestionIds = [...new Set([...kept, ...lists.flatMap((l) => l.filter((id) => !base.has(id)))])];
}

/** Sıradaki savaşları açar: aynı türden ve ortak katılımcısı olmayanlar birlikte. */
function openNext(tb: Table, c: Ctx) {
  const g = tb.game;
  const rank = (b: Battle) => (b.capital ? 2 : 0) + (partiesOf(g, b).some((id) => human(g, id)) ? 0 : 1);
  // Bu turda elenen saldıramaz
  g.battles = g.battles!.map((b) => ({ ...b, attackers: b.attackers.filter((a) => find(g, a.id)!.alive && g.regions[b.regionId].owner !== a.id) })).filter((b) => b.attackers.length);
  if (!g.battles.length) return;
  const now = Math.min(...g.battles.map(rank));
  const busy = new Set<string>();
  const wave: Battle[] = [];
  for (const b of g.battles) {
    const parties = partiesOf(g, b);
    if (rank(b) !== now || parties.some((id) => busy.has(id)) || (now % 2 && wave.length)) continue;
    parties.forEach((id) => busy.add(id));
    wave.push(b);
  }
  g.battles = g.battles.filter((b) => !wave.includes(b));
  for (const b of wave) {
    b.used = g.usedQuestionIds;
    if (now % 2 === 0) show(c, { kind: 'open', before: snap(g, c), battle: b, fx: null, realm: null });
    withRng(b.rng, () => (b.attackers.length > 1 ? race(tb, b, { ids: partiesOf(g, b), total: CONTEST.questions, score: {} }, 1, c)
      : siege(tb, b, { attackerId: b.attackers[0].id, regionId: b.regionId, fromId: b.attackers[0].fromId, stage: 1, siege: g.regions[b.regionId].hasFortress }, c)));
  }
}

/** Tur sonu: gönüllü katılan bölgeler, gelirler ve yeni turun başlaması. */
function closeRound(g: GameState, c: Ctx) {
  for (const { id, regionId } of [...(g.taken ?? [])].sort((a, b) => seatOrder(g, a.id) - seatOrder(g, b.id))) {
    const p = find(g, id)!;
    if (!p.alive) continue;
    const before = snap(g, c);
    const held = realmIds(g, id);
    const joined = joinVassal(g, p, regionId, c.lang);
    if (joined) show(c, { kind: 'fx', before, fx: mkFx('capture', joined, p.bannerId), realm: realmOf(id, realmGained(g, p, held, c.lang)) });
  }
  endRound(g);
}

/** Bir insandan emir, cevap ya da karar gerekene dek maçı ilerletir. Denge ölçümünde (hepsi bot) tek tur oynatır. */
export function run(tb: Table, c: Ctx) {
  const g = tb.game;
  while (g.phase === 'play' && !tb.duels.length) {
    if (g.battles) {
      mergeAsked(g);
      if (endIfDecided(g)) return;
      if (g.battles.length) { openNext(tb, c); continue; }
      closeRound(g, c);
      if (g.simulated) return;
      continue;
    }
    if (endIfDecided(g) || g.players.some((p) => canOrder(g, p.id))) return;
    reveal(tb, c);
  }
}

// ---------- savaş ----------

/** openStage soruları maçın değil savaşın listesine yazsın. */
function withAsked<T>(g: GameState, b: Battle, fn: (view: GameState) => T): T {
  const view = { ...g, usedQuestionIds: b.used };
  const out = fn(view);
  b.used = view.usedQuestionIds;
  return out;
}

const sidesFor = (g: GameState, ids: (string | null)[]): Record<string, DuelSide> =>
  Object.fromEntries(ids.filter((id): id is string => human(g, id)).map((id) => [id, { seconds: duelSeconds(g, id), removed: [], used: [], answer: null }]));

const put = (tb: Table, duel: DuelState) => { tb.duels = [...tb.duels.filter((d) => d.regionId !== duel.regionId), duel]; };

function finishBattle(tb: Table, b: Battle) {
  tb.duels = tb.duels.filter((d) => d.regionId !== b.regionId);
  tb.game.done!.push(b);
}

const watchOf = ({ attackerId, regionId, fromId }: Pick<Watch, 'attackerId' | 'regionId' | 'fromId'>, steps: WatchStep[], contest?: Contest): Watch => ({ id: 0, attackerId, regionId, fromId, steps, ...(contest ? { contest } : {}) });

// ---------- soru alanı seçimi ----------

/** by: sorunun alanını seçen; field null ise alanı oyun belirler. */
interface Picked { by: string | null; field: Field | null }
/** Alan seçilene dek savaşın sorusu yoktur; ekran ve kayıt bu boş soruyu taşır. */
const NO_QUESTION: Question = { id: 'pick', category: 'general', difficulty: 'easy', lang: 'tr', question: '', options: ['', '', '', ''], correctIndex: -1 };

/** Savunan yalnızca kalesinin ya da başkentinin ilk sorusunda seçer. */
const siegeChooser = (g: GameState, base: AttackBase) => (base.stage === 1 && (base.siege || g.regions[base.regionId].isCapital) ? g.regions[base.regionId].owner : null);
/** Yarışta herkes birer kez seçer; ilk seçen her tur değişir. Kişi kalmayınca alanı oyun belirler. */
const raceChooser = (g: GameState, ids: string[], stage: number) => [...ids].sort((a, b) => seatOrder(g, a) - seatOrder(g, b))[stage - 1] ?? null;
const freeFields = (g: GameState, b: Battle) => fieldsOf(g).filter((f) => !b.fields?.includes(f));

function picked(b: Battle, by: string, field: Field | null): Picked {
  if (!field) return { by: null, field: null };
  b.fields = [...(b.fields ?? []), field];
  return { by, field };
}

/** Bot hemen seçer; insan seçecekse null döner ve savaş onu bekler. */
function pickNow(g: GameState, b: Battle, by: string | null): Picked | null {
  if (!by) return { by: null, field: null };
  return human(g, by) ? null : picked(b, by, botField(g, find(g, by)!, freeFields(g, b)));
}

/** Savaş kaldığı yerden, seçilen alanın sorusuyla sürer. */
function resume(tb: Table, { battle, contest, attackerId, regionId, fromId, stage, siege: fort, tactic }: DuelState, pick: Picked, c: Ctx) {
  if (contest) race(tb, battle!, { ids: contest.ids, total: contest.total, score: contest.score }, stage, c, pick);
  else siege(tb, battle!, { attackerId, regionId, fromId, stage, siege: fort, tactic }, c, pick);
}

/** Seçme sırası bendeyse sorunun alanını belirler. null: süre doldu, alanı oyun belirler. */
export function pickField(tb: Table, id: string, field: Field | null, c: Ctx): boolean {
  const duel = duelOf(tb, id);
  if (duel?.pick?.by !== id || (field && !duel.pick.options.includes(field))) return false;
  const b = duel.battle!;
  withRng(b.rng, () => resume(tb, duel, picked(b, id, field), c));
  return true;
}

/** Kuşatmanın sıradaki sorusu. Savaşta insan kalmadıysa gerisi hemen çözülür. */
function siege(tb: Table, b: Battle, base: AttackBase, c: Ctx, done?: Picked) {
  const g = tb.game;
  const owner = g.regions[b.regionId].owner;
  const by = siegeChooser(g, base);
  const pick = done ?? pickNow(g, b, by);
  if (!pick) {
    return put(tb, {
      ...base, phase: siegePhase(g, base.attackerId, b.regionId), question: NO_QUESTION, defenderId: owner, seconds: PICK_SECONDS, removed: [], used: [],
      botId: null, botResult: null, result: null, pick: { by: by!, options: freeFields(g, b) }, sides: sidesFor(g, [base.attackerId, owner]), battle: b,
    });
  }
  if (human(g, base.attackerId) || human(g, owner)) {
    const duel = withAsked(g, b, (view) => openStage(view, base, c.qv, pick.field));
    return put(tb, { ...duel, ...(pick.by ? { pickedBy: pick.by } : {}), sides: sidesFor(g, [base.attackerId, owner]), battle: b });
  }
  const before = snap(g, c);
  const { fx, gained, steps, outcome } = resolveBotAttack(g, base, c.lang, c.qv, pick.field);
  if (outcome === 'captured' || outcome === 'capitalFell') g.taken!.push({ id: base.attackerId, regionId: b.regionId });
  show(c, { kind: 'watch', before, watch: watchOf(base, steps), fx, realm: realmOf(base.attackerId, gained) });
  finishBattle(tb, b);
}

/** Yarışın `stage`. sorusu. Yarışanların hepsi botsa üç soru da hemen çözülür. */
function race(tb: Table, b: Battle, contest: Omit<Contest, 'bots'>, stage: number, c: Ctx, done?: Picked): void {
  const g = tb.game;
  const { id: attackerId, fromId } = b.attackers[0];
  const at = { attackerId, regionId: b.regionId, fromId, stage };
  const by = raceChooser(g, contest.ids, stage);
  const pick = done ?? pickNow(g, b, by);
  if (!pick) {
    return put(tb, {
      ...at, siege: false, phase: 'contest', question: NO_QUESTION, defenderId: g.regions[b.regionId].owner, seconds: PICK_SECONDS, removed: [], used: [],
      botId: null, botResult: null, result: null, contest: { ...contest, bots: {} }, pick: { by: by!, options: freeFields(g, b) }, sides: sidesFor(g, contest.ids), battle: b,
    });
  }
  const duel: DuelState = { ...withAsked(g, b, (view) => openContest(view, at, contest, c.qv, pick.field)), ...(pick.by ? { pickedBy: pick.by } : {}), sides: sidesFor(g, contest.ids), battle: b };
  if (Object.keys(duel.sides!).length) put(tb, duel);
  else scoreRace(tb, duel, c);
}

/** Yarışın bir sorusu bitti: herkes altınını alır; son soruysa kazanan belli olur. */
function scoreRace(tb: Table, duel: DuelState, c: Ctx) {
  const g = tb.game;
  const { battle: b } = duel;
  const before = snap(g, c);
  const cur = duel.contest!;
  const gold: Record<string, number> = {};
  const bonus: Record<string, number> = {};
  const score: Contest['score'] = {};
  for (const id of cur.ids) {
    const a = duel.sides![id]?.answer ?? cur.bots[id];
    const won = rewardFor(g, duel, find(g, id)!, a);
    gold[id] = won.gold;
    if (won.bonus) bonus[id] = won.bonus;
    score[id] = { correct: (cur.score[id]?.correct ?? 0) + (a.correct ? 1 : 0), ms: (cur.score[id]?.ms ?? 0) + Math.round(a.timeMs) };
  }
  payAnswers(g, gold, cur.ids);
  const last = duel.stage >= cur.total;
  const contest: Contest = { ...cur, score, ...(last ? { winnerId: raceWinner(g, duel.regionId, cur.ids, score) } : {}) };
  let fx: FxEvent | null = null;
  let gained: string | null = null;
  if (last) {
    const end = winRace(g, b!, contest, c);
    ({ fx, gained } = end);
    contest.outcome = end.outcome;
  }
  const finished: DuelState = { ...duel, contest, result: { outcome: 'contest', attackerWins: false, gold, bonus } };
  const realm = realmOf(contest.winnerId ?? '', gained);
  if (Object.keys(duel.sides!).length) show(c, { kind: 'result', before, duel: finished, fx, realm });
  else if (last) show(c, { kind: 'watch', before, watch: watchOf(duel, [], contest), fx, realm });
  if (last) finishBattle(tb, b!);
  else race(tb, b!, { ids: cur.ids, total: cur.total, score }, duel.stage + 1, c);
}

/** Çok bilen, eşitlikte toplam süresi kısa olan. Kimse bir soru bile bilemediyse bölge olduğu gibi kalır. */
export function raceWinner(g: GameState, regionId: string, ids: string[], score: Contest['score']): string | null {
  const { owner } = g.regions[regionId];
  const ms = (id: string) => score[id].ms - (id === owner ? (perkOf(find(g, id)!).defenceSeconds ?? 0) * 1000 : 0);
  const [best] = [...ids].sort((a, b) => score[b].correct - score[a].correct || ms(a) - ms(b) || seatOrder(g, a) - seatOrder(g, b));
  return score[best].correct ? best : null;
}

/** Yarışın bölgeye etkisi: boş bölge kazananındır; sahipli bölgede her doğru bir kuşatma adımıdır. */
function winRace(g: GameState, b: Battle, { ids, score, winnerId }: Contest, c: Ctx): { fx: FxEvent; gained: string | null; outcome: Contest['outcome'] } {
  const owner = g.regions[b.regionId].owner;
  const att = b.attackers.find((a) => a.id === winnerId);
  const names = { r: rName(c.lang, b.regionId), n: ids.length };
  pushLog(g, winnerId ? t(c.lang, 'log_race', { ...names, a: pName(c.lang, find(g, winnerId)) }) : t(c.lang, 'log_raceNone', names));
  if (!att) return { fx: mkFx('repel', b.regionId, find(g, owner)?.bannerId ?? find(g, b.attackers[0].id)!.bannerId, b.attackers[0].fromId), gained: null, outcome: owner ? 'repelled' : 'failed' };
  let step!: ReturnType<typeof applyOutcome>;
  let outcome!: NonNullable<Contest['outcome']>;
  for (let left = owner ? score[att.id].correct : Infinity, stage = 1; left > 0; left--, stage++) {
    const phase = siegePhase(g, att.id, b.regionId);
    outcome = stepOutcome(g, phase, b.regionId);
    step = applyOutcome(g, { attackerId: att.id, defenderId: owner, regionId: b.regionId, fromId: att.fromId, phase, stage }, outcome, c.lang);
    if (!step.continues) break;
  }
  if (outcome === 'captured' || outcome === 'capitalFell') g.taken!.push({ id: att.id, regionId: b.regionId });
  return { ...step, outcome };
}

/** Savaştaki herkes cevapladıysa sonucu işler. */
function settle(tb: Table, duel: DuelState, c: Ctx) {
  put(tb, duel);
  const sides = duel.sides!;
  if (Object.values(sides).some((s) => !s.answer)) return;
  if (duel.contest) return scoreRace(tb, duel, c);
  const g = tb.game;
  const before = snap(g, c);
  const att = sides[duel.attackerId]?.answer ?? duel.botResult!;
  const def = duel.defenderId ? sides[duel.defenderId]?.answer ?? duel.botResult! : null;
  const result = computeResult(g, duel, att, def);
  const { fx, continues, gained } = applyResult(g, duel, result, c.lang);
  const finished: DuelState = { ...duel, result };
  if (result.outcome === 'captured' || result.outcome === 'capitalFell') g.taken!.push({ id: duel.attackerId, regionId: duel.regionId });
  show(c, { kind: 'result', before, duel: finished, fx, realm: realmOf(duel.attackerId, gained) });
  if (!continues) return finishBattle(tb, duel.battle!);
  if (result.outcome === 'breached' && human(g, duel.attackerId)) return put(tb, finished); // kararını bekler
  siege(tb, duel.battle!, nextStage(duel), c);
}

const nextStage = ({ attackerId, regionId, fromId, stage, siege: fort, tactic }: DuelState): AttackBase => ({ attackerId, regionId, fromId, stage: stage + 1, siege: fort, tactic });

// ---------- insanın savaştaki hamleleri ----------

/** Oyuncunun içinde olduğu savaş; ortak katılımcılı savaşlar birlikte açılmadığı için en çok bir tanedir. */
export const duelOf = (tb: Pick<Table, 'duels'>, id: string): DuelState | null =>
  tb.duels.find((d) => (d.result ? d.attackerId === id : !!d.sides?.[id])) ?? null;

const open = (tb: Table, id: string) => {
  const duel = duelOf(tb, id);
  const side = duel?.sides?.[id];
  return duel && !duel.result && !duel.pick && side && !side.answer ? { duel, side } : null;
};

export function giveAnswer(tb: Table, id: string, a: Pick<AnswerResult, 'correct' | 'timeMs' | 'choice'>, c: Ctx): boolean {
  const at = open(tb, id);
  if (!at) return false;
  const timeMs = Math.max(MIN_ANSWER_MS, Math.min(at.side.seconds * 1000, Number(a.timeMs) || 0));
  withRng(at.duel.battle!.rng, () => settle(tb, { ...at.duel, sides: { ...at.duel.sides, [id]: { ...at.side, answer: { correct: a.correct, choice: a.choice, timeMs } } } }, c));
  return true;
}

/** Geri çekilme de bir cevaptır: savunanın cevabıyla hangi sırada gelirse gelsin sonuç aynı kalır. */
export function giveUp(tb: Table, id: string, c: Ctx): boolean {
  const at = open(tb, id);
  if (!at || at.duel.contest || at.duel.attackerId !== id || find(tb.game, id)!.retreats <= 0) return false;
  withRng(at.duel.battle!.rng, () => settle(tb, { ...at.duel, sides: { ...at.duel.sides, [id]: { ...at.side, answer: { correct: false, choice: null, timeMs: 0, passed: true } } } }, c));
  return true;
}

export function useJoker(tb: Table, id: string, kind: DuelJoker, c: Ctx): boolean {
  const g = tb.game;
  const at = open(tb, id);
  if (!at || !['fifty', 'time', 'swap', 'double'].includes(kind) || at.side.used.includes(kind)) return false;
  const { duel, side } = at;
  if (kind === 'swap' && !canSwap(duel)) return false;
  if (!spendJoker(g, id, kind)) return false;
  const next: DuelSide = { ...side, used: [...side.used, kind] };
  let extra: Partial<DuelState> = {};
  if (kind === 'time') next.seconds += TIME_JOKER_SECONDS;
  if (kind === 'fifty') {
    // Oyuncu ve soruya göre: iki telefona farklı sırada ulaşsa da aynı şıklar silinir
    const own = { s: hash32(`${duel.battle!.seed}:${duel.question.id}:${id}`) };
    const wrong = [0, 1, 2, 3].filter((i) => i !== duel.question.correctIndex);
    wrong.splice(Math.floor(nextRandom(own) * 3), 1);
    next.removed = wrong;
  }
  if (kind === 'swap') withRng(duel.battle!.rng, () => {
    // Yeni soru, temiz süre; çift altın hakkı yeni soruya taşınır
    const fresh = withAsked(g, duel.battle!, (view) => openStage(view, duel, c.qv, duel.pickedBy ? duel.question.subject ?? duel.question.category : null));
    // Yerine bot cevaplayan oyuncu bu arada döndüyse de bu soruyu bot cevaplar; yoksa karşı taraf cevapsız kalır
    const away = g.players.find((x) => x.id !== id && (x.id === duel.attackerId || x.id === duel.defenderId));
    const botResult = fresh.botResult ?? (duel.botResult && away
      ? botReply(g, { ...away, botLevel: away.botLevel ?? 'medium' }, fresh.question, away.id === duel.attackerId ? duel.phase : null) : null);
    Object.assign(next, { seconds: duelSeconds(g, id), removed: [], used: next.used.filter((k) => k === 'swap' || k === 'double') });
    extra = { question: fresh.question, botResult };
  });
  put(tb, { ...duel, ...extra, sides: { ...duel.sides, [id]: next } });
  return true;
}
/** Soru yalnızca bir insan görüyorsa değişebilir; yarışta herkesin sorusu ortaktır. */
export const canSwap = (duel: DuelState): boolean => !duel.contest && Object.keys(duel.sides ?? {}).length === 1;

/** Gedik açıldıktan sonraki karar. */
export function decide(tb: Table, id: string, tactic: Tactic, c: Ctx): boolean {
  const duel = duelOf(tb, id);
  if (!duel?.result || !['assault', 'elite', 'raid'].includes(tactic)) return false;
  if (tactic === 'raid') {
    const before = snap(tb.game, c);
    show(c, { kind: 'fx', before, fx: raid(tb.game, duel, c.lang), realm: null });
    finishBattle(tb, duel.battle!);
  } else withRng(duel.battle!.rng, () => siege(tb, duel.battle!, { ...nextStage(duel), tactic }, c));
  return true;
}

/** Oyuncunun yerine bot geçti (isBot artık true): bekleyen cevabını ya da kararını bot verir. */
export function botTakesOver(tb: Table, id: string, c: Ctx) {
  const duel = duelOf(tb, id);
  if (!duel) return;
  if (duel.result) return void decide(tb, id, 'assault', c);
  if (duel.pick) {
    if (duel.pick.by === id) withRng(duel.battle!.rng, () => resume(tb, duel, pickNow(tb.game, duel.battle!, id)!, c));
    return;
  }
  const side = duel.sides![id];
  if (side.answer) return;
  withRng(duel.battle!.rng, () => {
    const answer = botReply(tb.game, find(tb.game, id)!, duel.question, duel.contest ? 'contest' : null);
    settle(tb, { ...duel, sides: { ...duel.sides, [id]: { ...side, answer } } }, c);
  });
}

// ---------- ekran ----------

/** Bir savaşın içinde olmayanın gördüğü hali: doğru şık ve seçimler çıkarılır. */
export function liveWatch(duel: DuelState): Watch {
  const watch = watchOf(duel, duel.contest || duel.pick ? [] : [watchStep(duel, 0, null)], duel.contest ? { ...duel.contest, bots: {} } : undefined);
  return duel.pick && !duel.contest ? { ...watch, picking: duel.pick.by } : watch;
}

/** Ortak sahneleri bu oyuncunun gözünden çevirir: katılmadığı savaşın sorusu izleme kartına döner. */
export function forViewer(scenes: Scene[], me: string, g: GameState): Scene[] {
  const banner = (id: string) => find(g, id)?.bannerId;
  return scenes.flatMap((s): Scene[] => {
    if (s.kind === 'open') {
      const own = s.battle!.attackers.find((a) => a.id === me);
      if (!own && s.before.regions[s.battle!.regionId].owner !== me) return [];
      const lead = own ?? s.battle!.attackers[0];
      return [{ ...s, fx: mkFx(own ? 'attack' : 'defend', s.battle!.regionId, banner(lead.id), lead.fromId) }];
    }
    if (s.kind !== 'result' || s.duel!.sides?.[me]) return [s];
    const { duel, ...rest } = s;
    if (duel!.contest) return duel!.contest.winnerId === undefined ? [] : [{ ...rest, kind: 'watch', watch: watchOf(duel!, [], { ...duel!.contest, bots: {} }) }];
    const res = duel!.result!;
    const correct = (duel!.sides?.[duel!.attackerId]?.answer ?? duel!.botResult!).correct;
    return [{ ...rest, kind: 'watch', watch: watchOf(duel!, [watchStep(duel!, 0, res.outcome === 'retreated' ? 'retreat' : !correct ? 'wrong' : res.attackerWins ? 'right' : 'late')]) }];
  });
}

/** İlk sahneyi bitirir: görüntüsü haritada oynar, sıradaki başlar. */
export function nextScene<S extends { scenes: Scene[]; fx: FxEvent | null; realmNotice: Scene['realm'] }>(s: S): Pick<S, 'scenes' | 'fx' | 'realmNotice'> {
  const [now, ...scenes] = s.scenes;
  return { scenes, fx: now?.fx ?? s.fx, realmNotice: now?.realm ?? s.realmNotice };
}

/** Oyuncunun içinde olduğu düelloyu ekranın beklediği düz biçime çevirir. */
export function viewDuel(duel: DuelState | null, me: string, myChoice: number | null = null): DuelState | null {
  const mine = duel?.sides?.[me];
  if (!duel || !mine) return null;
  const rival = duel.attackerId === me ? duel.defenderId : duel.attackerId;
  const theirs = rival ? duel.sides![rival] : undefined;
  return {
    ...duel,
    seconds: duel.pick ? duel.seconds : mine.seconds, removed: mine.removed, used: mine.used,
    // Doğruysa şık bellidir; yanlışta yalnızca bu telefonun hatırladığı seçim gösterilir (null: süre doldu)
    choice: !mine.answer ? undefined : mine.answer.correct ? duel.question.correctIndex : mine.answer.choice ?? myChoice,
    waiting: !!mine.answer && !duel.result,
    ...(duel.contest ? {} : { botId: theirs ? rival : duel.botId, botResult: theirs ? theirs.answer : duel.botResult }),
  };
}
