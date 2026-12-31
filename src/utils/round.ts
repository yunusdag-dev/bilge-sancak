/**
 * Eş zamanlı tur: herkes gizlice emir verir, son emir gelince hepsi birden açılır.
 *   1. Kaleler dikilir, kuşatma paraları ödenir, mancınıklar atılır.
 *   2. Ortak sorular: o tur saldıran herkes aynı anda aynı soruyu görür. Herkes yalnızca kendi seferinden sorumludur;
 *      ikisi de bilirse ikisi de ilerler. Seferi biten çıkar, kalanlar sıradaki soruyla sürer.
 *      Hiçbir soru sırayla sorulmaz: savaşı biten ya da o tur savaşmayan da (bench) aynı soruyu aynı anda, yalnız altın için cevaplar.
 *      Toprağına saldırılan, o tur sefere çıkmadıysa aynı soruyla yerini korur; çıktıysa toprağı korumasızdır.
 *   3. Aynı yere birden çok kişi saldırdıysa üç soruluk yarış yapılır; öteki savaşlar da o soruları cevaplar.
 *      Yarışanlar birer sorunun, yarış yoksa kale ya da başkent savunan ilk sorunun alanını seçer (pickField).
 *   4. Tur biter, herkes gelirini birlikte alır.
 * Hem bota karşı maç hem arkadaş maçı bunu kullanır. Masayı yerinde değiştirir; kopyayı almak çağıranın işidir.
 *
 * İki telefon cevapları farklı sırayla alabilir. Sonuç aynı kalsın diye cevaplar ve kararlar yalnızca yazılır,
 * son beklenen cevap gelince hepsi sabit bir sırayla birlikte işlenir (settle). Bir cevap tek başına zar atmaz.
 */
import type {
  AnswerResult, Battle, Contest, DuelJoker, DuelResult, DuelSide, DuelState, Field, FxEvent, GameState, JokerKind, Lang, Order, Peer, Player, Question, Revealed, Scene, SiegePhase, Tactic, Watch, WatchStep,
} from '../types';
import { BENCH_PAY, CONTEST, DUEL_SECONDS, JOKERS, JOKER_PRICES, MIN_ANSWER_MS, PHASE_PAY, PICK_SECONDS, TIME_JOKER_SECONDS } from '../config/gameBalance';
import { botField, botReply, botShop, chooseBotAction } from './botAI';
import {
  applyOutcome, attackCost, build, canAttack, canBuild, computeResult, endIfDecided, endRound, fireCatapult, frontRunner, headStart, joinVassal, mkFx,
  nearestOwnedNeighbor, payAnswers, perkOf, pName, pushLog, raid, realmGained, realmIds, rewardFor, rName, sharedDifficulty, siegePhase, spendJoker, stepOutcome,
} from './engine';
import { t } from './i18n';
import { hash32, nextRandom, random, withRng } from './rng';
import { drawQuestion, fieldsOf, watchStep } from './turn';

/** Maçın o anki hali. duels: insanların cevap verdiği savaşlar (yalnız botlarınki game.bouts içinde); sonucu yazılı olan, saldıranın gedik kararını bekler. */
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
    const { owner, isCapital, hasFortress } = g.regions[regionId];
    const away = orders.some((o) => o.id === owner && o.order.type === 'attack');
    battles.set(regionId, { regionId, attackers: [{ id, fromId: fromId! }], capital: isCapital, guard: !!owner && !away, stage: 1, siege: hasFortress });
  });
  g.orders = {};
  // Aynı soruda başkentler en son işlenir: düşen devletin o soruda kazandığı yer de el değiştirmiş olur
  g.battles = [...battles.values()].map((b) => (b.attackers.length > 1 ? { ...b, score: {} } : b)).sort((a, b) => Number(a.capital) - Number(b.capital));
  g.volley = { seed: Math.floor(random() * 4294967296), n: 0, fields: [] };
  g.taken = [];
  show(c, { kind: 'reveal', before, orders, fx, realm: null });
}

// ---------- ortak sorular ----------

const uniq = <T>(xs: T[]) => [...new Set(xs)];
/** Soruyu bu savaş için cevaplayanlar: saldıranlar ve yerini koruyan sahibi. */
const fightersOf = (g: GameState, b: Battle): string[] => {
  const { owner } = g.regions[b.regionId];
  return uniq([...b.attackers.map((a) => a.id), ...(b.guard && find(g, owner)?.alive ? [owner!] : [])]);
};

/** Yaşayıp da şu an hiçbir savaşta cevabı beklenmeyenler: savaşı bitti, kale dikti ya da pas geçti. */
const benchOf = (g: GameState): string[] => {
  const busy = new Set(g.battles!.flatMap((b) => fightersOf(g, b)));
  return g.players.filter((p) => p.alive && !busy.has(p.id)).map((p) => p.id);
};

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
      if (endIfDecided(g)) return;
      ask(tb, c);
      if (g.battles.length) continue;
      closeRound(g, c);
      if (g.simulated) return;
      continue;
    }
    if (endIfDecided(g) || g.players.some((p) => canOrder(g, p.id))) return;
    reveal(tb, c);
  }
}

// ---------- savaş ----------

const sidesFor = (g: GameState, ids: (string | null)[]): Record<string, DuelSide> =>
  Object.fromEntries(ids.filter((id): id is string => human(g, id)).map((id) => [id, { seconds: DUEL_SECONDS, removed: [], used: [], answer: null }]));

const watchOf = ({ attackerId, regionId, fromId }: Pick<Watch, 'attackerId' | 'regionId' | 'fromId'>, steps: WatchStep[], contest?: Contest): Watch => ({ id: 0, attackerId, regionId, fromId, steps, ...(contest ? { contest } : {}) });

// ---------- soru alanı seçimi ----------

/** by: sorunun alanını seçen; field null ise alanı oyun belirler. */
interface Picked { by: string | null; field: Field | null }
/** Alan seçilene dek savaşın sorusu yoktur; ekran ve kayıt bu boş soruyu taşır. */
const NO_QUESTION: Question = { id: 'pick', category: 'general', difficulty: 'easy', lang: 'tr', question: '', options: ['', '', '', ''], correctIndex: -1 };

/**
 * Sıradaki ortak sorunun alanını kim seçiyor? Yarışan herkes birer kez seçer (ilk seçen her tur değişir), kişi kalmayınca oyun belirler.
 * Yarış yoksa kalesi ya da başkenti kuşatılan, turun ilk sorusunda seçer.
 */
function chooserOf(g: GameState): string | null {
  const seats = (ids: string[]) => uniq(ids).sort((a, b) => seatOrder(g, a) - seatOrder(g, b));
  const { n } = g.volley!;
  const racers = seats(g.battles!.filter((b) => b.score).flatMap((b) => fightersOf(g, b)));
  if (racers.length) return racers[n - 1] ?? null;
  return n > 1 ? null : seats(g.battles!.filter((b) => b.siege || b.capital).map((b) => g.regions[b.regionId].owner!).filter((id) => find(g, id)?.alive))[0] ?? null;
}
const freeFields = (g: GameState) => fieldsOf(g).filter((f) => !g.volley!.fields.includes(f));

function picked(g: GameState, by: string, field: Field | null): Picked {
  if (!field) return { by: null, field: null };
  g.volley!.fields.push(field);
  return { by, field };
}

/** Bot hemen seçer; insan seçecekse null döner ve herkes onu bekler. */
function pickNow(g: GameState, by: string | null): Picked | null {
  if (!by) return { by: null, field: null };
  return human(g, by) ? null : picked(g, by, botField(g, find(g, by)!, freeFields(g)));
}

/** Seçme sırası bendeyse sorunun alanını belirler. null: süre doldu, alanı oyun belirler. */
export function pickField(tb: Table, id: string, field: Field | null, c: Ctx): boolean {
  const duel = duelOf(tb, id);
  if (duel?.pick?.by !== id || (field && !duel.pick.options.includes(field))) return false;
  deal(tb, picked(tb.game, id, field), c);
  return true;
}

/** Turun sıradaki ortak sorusu. Savaş kalmadıysa hiçbir şey açılmaz. */
function ask(tb: Table, c: Ctx) {
  const g = tb.game;
  const v = g.volley!;
  // Gedikten yağmalayıp çekilenler
  for (const b of g.battles!.filter((x) => x.tactic === 'raid')) {
    const before = snap(g, c);
    show(c, { kind: 'fx', before, fx: raid(g, { attackerId: b.attackers[0].id, regionId: b.regionId, fromId: b.attackers[0].fromId }, c.lang), realm: null });
  }
  // Bu turda elenen saldıramaz
  g.battles = g.battles!.filter((b) => b.tactic !== 'raid')
    .map((b) => ({ ...b, attackers: b.attackers.filter((a) => find(g, a.id)!.alive && g.regions[b.regionId].owner !== a.id) })).filter((b) => b.attackers.length);
  if (!g.battles.length) return;
  v.n++;
  if (v.n === 1) for (const b of g.battles) show(c, { kind: 'open', before: snap(g, c), battle: b, fx: null, realm: null });
  const by = chooserOf(g);
  const pick = pickNow(g, by);
  if (pick) return deal(tb, pick, c);
  const blank = g.battles.map((b) => frame(g, b, NO_QUESTION, {}, new Set()));
  tb.duels = blank.filter((d) => Object.keys(d.sides!).length).map((d) => ({ ...d, seconds: PICK_SECONDS, pick: { by: by!, options: freeFields(g) } }));
}

/** Bir savaşın bu sorudaki hali. asBots: koltuğuna insan dönmüş olsa da bu soruyu botun cevabıyla geçenler. */
function frame(g: GameState, b: Battle, question: Question, answers: Record<string, AnswerResult>, asBots: Set<string>, bench: string[] = []): DuelState {
  const { id: attackerId, fromId } = b.attackers[0];
  const { owner } = g.regions[b.regionId];
  const ids = fightersOf(g, b);
  const people = ids.filter((id) => human(g, id) && !asBots.has(id));
  const waiting = bench.filter((id) => human(g, id) && !asBots.has(id));
  const botsOf = (all: string[]) => Object.fromEntries(all.filter((id) => answers[id] && !people.includes(id)).map((id) => [id, answers[id]]));
  const bots = botsOf([...ids, ...bench]);
  // Karşımdaki bot: tek insanlı kuşatmada öteki taraf
  const rival = b.score || people.length !== 1 ? null : ids.find((id) => bots[id]) ?? null;
  return {
    attackerId, fromId, regionId: b.regionId, stage: b.stage, siege: b.siege, tactic: b.tactic, phase: b.score ? 'contest' : siegePhase(g, attackerId, b.regionId),
    question, defenderId: owner, guard: ids.includes(owner ?? ''), seconds: DUEL_SECONDS, removed: [], used: [],
    botId: rival, botResult: rival ? bots[rival] : null, bots, result: null, sides: sidesFor(g, [...people, ...waiting]), ...(bench.length ? { bench } : {}),
    ...(b.score ? { contest: { ids, total: CONTEST.questions, score: b.score, bots: botsOf(ids) } } : {}),
  };
}

/**
 * Aynı soruyu gören savaşlar: soruyu çeker, botları cevaplatır. Birden çok savaşı koruyan ya da yarışan herkes bir kez cevaplar.
 * Zor soruyu göze alan seçkin birlik bir insansa sorusunu tek başına çözer; öteki seferler onun yüzünden zorlaşmaz.
 */
function group(g: GameState, battles: Battle[], c: Ctx, field: Field | null, bench: string[], asBots = new Set<string>()): DuelState[] {
  const elite = battles.every((b) => b.tactic === 'elite');
  const fighters = uniq(battles.flatMap((b) => fightersOf(g, b)));
  const ids = [...fighters, ...bench];
  const people = ids.filter((id) => human(g, id) && !asBots.has(id));
  const phaseOf = (b: Battle): SiegePhase => (b.score ? 'contest' : siegePhase(g, b.attackers[0].id, b.regionId));
  const level = elite ? 'hard' : sharedDifficulty(g, battles.map((b) => ({ attackerId: b.attackers[0].id, regionId: b.regionId, phase: phaseOf(b) })));
  const question = drawQuestion(g, level, c.qv, field, people.length > 0);
  const answers = Object.fromEntries(ids.filter((id) => !people.includes(id)).map((id) => {
    const at = battles.find((b) => b.attackers.some((a) => a.id === id));
    const p = find(g, id)!;
    return [id, botReply(g, p.isBot ? p : { ...p, botLevel: 'medium' }, question, at ? phaseOf(at) : battles.some((b) => b.score && fightersOf(g, b).includes(id)) ? 'contest' : null,
      !!at && !at.score && !!g.regions[at.regionId].owner && !fightersOf(g, at).includes(g.regions[at.regionId].owner!), bench.includes(id))];
  }));
  const race = battles.some((b) => b.score);
  const peers: Peer[] = ids.map((id) => {
    const at = battles.find((b) => b.attackers.some((a) => a.id === id)) ?? battles.find((b) => fightersOf(g, b).includes(id));
    return { id, ...(at ? { regionId: at.regionId } : {}), ...(answers[id] ? { ms: Math.round(answers[id].timeMs) } : {}) };
  });
  // Savaşı olmayanlar soruyu ilk savaşın yanında görür
  return battles.map((b, i) => ({ ...frame(g, b, question, answers, asBots, i ? [] : bench), shared: race || people.length > 1, peers }));
}

/** Soruyu dağıtır. Cevaplayacak insan yoksa sonuç hemen işlenir. */
function deal(tb: Table, pick: Picked, c: Ctx) {
  const g = tb.game;
  const busy = (b: Battle) => g.battles!.some((x) => x !== b && fightersOf(g, x).some((id) => fightersOf(g, b).includes(id)));
  const alone = g.battles!.filter((b) => b.tactic === 'elite' && !busy(b));
  const rest = g.battles!.filter((b) => !alone.includes(b));
  const bench = benchOf(g);
  const duels = [...(rest.length ? group(g, rest, c, pick.field, bench) : []), ...alone.flatMap((b, i) => group(g, [b], c, null, i || rest.length ? [] : bench))];
  const seen = new Set<string>();
  // Ayrı soru görseler bile birden çok insan cevaplıyorsa kimse soru değiştiremez: yeni soru, hamlelerin geliş sırasına bağlı kalırdı
  const many = uniq(duels.flatMap((d) => Object.keys(d.sides!))).length > 1;
  tb.duels = [];
  g.bouts = [];
  for (const d of duels) {
    // Aynı soruyla iki yerini birden koruyan oyuncu soruyu bir kez görür
    const people = Object.keys(d.sides!);
    (people.some((id) => !seen.has(id)) ? tb.duels : g.bouts).push({ ...d, shared: d.shared || many, ...(pick.by && !alone.some((b) => b.regionId === d.regionId) ? { pickedBy: pick.by } : {}) });
    people.forEach((id) => seen.add(id));
  }
  settle(tb, c);
}

/** Bölgelerde ne değişti? */
const deltaOf = (before: GameState, after: GameState) => Object.fromEntries(Object.entries(after.regions)
  .filter(([id, r]) => { const o = before.regions[id]; return o.owner !== r.owner || o.shields !== r.shields || o.hasFortress !== r.hasFortress || o.isCapital !== r.isCapital || (o.breach ?? null) !== (r.breach ?? null); })
  .map(([id, r]) => [id, { ...r }]));

/** Soruyu gören herkes cevapladıysa bütün savaşların sonucunu birlikte işler. */
function settle(tb: Table, c: Ctx) {
  const g = tb.game;
  if (tb.duels.some((d) => Object.values(d.sides!).some((s) => !s.answer))) return;
  const all = [...tb.duels, ...(g.bouts ?? [])];
  const duels = g.battles!.flatMap((b) => { const d = all.find((x) => x.regionId === b.regionId); return d ? [{ b, d }] : []; });
  const said = new Map(tb.duels.flatMap((d) => Object.entries(d.sides!)));
  const answerOf = (d: DuelState, id: string) => said.get(id)?.answer ?? d.bots![id];
  tb.duels = [];
  delete g.bouts;
  const wave = `${g.round}-${g.volley!.n}`;

  // Altın ve seri: herkes soruyu bir kez cevapladı, bir kez kazanır. Geri çekilen serisini korur
  let before = snap(g, c);
  const won = new Map<string, ReturnType<typeof rewardFor>>();
  const benchFor = (d: DuelState) => d.bench ?? [];
  for (const { b, d } of duels) for (const id of [...fightersOf(g, b), ...benchFor(d)]) {
    const a = answerOf(d, id);
    const mine = said.get(id);
    if (!won.has(id) && !a.passed) won.set(id, rewardFor(g, mine ? { ...d, sides: { ...d.sides, [id]: mine } } : d, find(g, id)!, a, ...(benchFor(d).includes(id) ? [BENCH_PAY * PHASE_PAY[d.phase]] : [])));
  }
  payAnswers(g, Object.fromEntries([...won].map(([id, w]) => [id, w.gold])), [...won.keys()]);
  const pay = (ids: string[]) => ({
    gold: Object.fromEntries(ids.filter((id) => won.get(id)?.gold).map((id) => [id, won.get(id)!.gold])),
    bonus: Object.fromEntries(ids.filter((id) => won.get(id)?.bonus).map((id) => [id, won.get(id)!.bonus])),
  });

  const knewOf = (id: string) => !!(said.get(id)?.answer ?? all.find((x) => x.bots![id])?.bots![id])?.correct;
  for (const { b, d } of duels) {
    const attacker = find(g, d.attackerId)!;
    if (!b.score && !attacker.alive) continue; // başkenti az önce düştü; savaşı sıradaki soruda silinir
    const peers = d.peers?.map((p) => ({ ...p, knew: knewOf(p.id) }));
    const filled = { ...d, peers, sides: Object.fromEntries(Object.keys(d.sides!).map((id) => [id, said.get(id)!])) };
    const paid = [...fightersOf(g, b), ...benchFor(d)];
    const end = b.score ? scoreRace(g, b, filled, (id) => answerOf(d, id), c) : strike(g, b, filled, attacker, (id) => answerOf(d, id), c);
    Object.assign(end.duel.result!, pay(paid));
    if (end.waits) tb.duels.push(end.duel); // gediği açan kararını bekler
    const { lead } = end;
    show(c, { kind: 'result', before, duel: end.duel, fx: end.fx, realm: realmOf(lead, end.gained), wave, delta: c.quiet ? {} : deltaOf(before, g) });
    before = snap(g, c);
  }
}

interface Ended { duel: DuelState; fx: FxEvent | null; gained: string | null; lead: string; waits?: boolean }
const drop = (g: GameState, b: Battle) => { g.battles = g.battles!.filter((x) => x !== b); };

/** Kuşatmanın bir adımı. */
function strike(g: GameState, b: Battle, d: DuelState, attacker: Player, answer: (id: string) => AnswerResult, c: Ctx): Ended {
  const result: DuelResult = computeResult(g, d, answer(d.attackerId), d.guard && find(g, d.defenderId)?.alive ? answer(d.defenderId!) : null);
  const { fx, continues, gained } = applyOutcome(g, d, result.outcome, c.lang);
  if (result.outcome === 'captured' || result.outcome === 'capitalFell') g.taken!.push({ id: attacker.id, regionId: b.regionId });
  if (continues) b.stage++;
  else drop(g, b);
  // Karar, soruyu kendisi cevaplayana sorulur: yerine bot cevap verdiyse oyuncu bu arada dönmüş olsa da ekranında bu savaş yoktur
  return { duel: { ...d, result }, fx, gained, lead: attacker.id, waits: continues && result.outcome === 'breached' && human(g, attacker.id) && !!d.sides?.[attacker.id] };
}

/** Yarışın bir sorusu bitti; son soruysa kazanan belli olur. */
function scoreRace(g: GameState, b: Battle, d: DuelState, answer: (id: string) => AnswerResult, c: Ctx): Ended {
  const cur = d.contest!;
  const score: Contest['score'] = { ...cur.score };
  for (const id of cur.ids) {
    const a = answer(id);
    score[id] = { correct: (score[id]?.correct ?? 0) + (a.correct ? 1 : 0), ms: (score[id]?.ms ?? 0) + Math.round(a.timeMs) };
  }
  const result: DuelResult = { outcome: 'contest', attackerWins: false, gold: {} };
  if (b.stage < cur.total) {
    Object.assign(b, { score, stage: b.stage + 1 });
    return { duel: { ...d, contest: { ...cur, score }, result }, fx: null, gained: null, lead: '' };
  }
  const contest: Contest = { ...cur, score, winnerId: raceWinner(g, d.regionId, cur.ids, score) };
  const { fx, gained, outcome } = winRace(g, b, contest, c);
  drop(g, b);
  return { duel: { ...d, contest: { ...contest, outcome }, result }, fx, gained, lead: contest.winnerId ?? '' };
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

// ---------- insanın savaştaki hamleleri ----------

/** Oyuncunun soruyu gördüğü savaş: kendi seferi; sefere çıkmadıysa koruduğu yer (birden çoksa ilki). */
export const duelOf = (tb: Pick<Table, 'duels'>, id: string): DuelState | null =>
  tb.duels.find((d) => (d.result ? d.attackerId === id : !!d.sides?.[id])) ?? null;

const open = (tb: Table, id: string) => {
  const duel = duelOf(tb, id);
  const side = duel?.sides?.[id];
  return duel && !duel.result && !duel.pick && side && !side.answer ? { duel, side } : null;
};

/** Cevabım, içinde olduğum her savaşa yazılır. */
function answerAll(tb: Table, id: string, answer: AnswerResult, c: Ctx) {
  tb.duels = tb.duels.map((d) => (d.sides?.[id] ? { ...d, sides: { ...d.sides, [id]: { ...d.sides[id], answer } } } : d));
  settle(tb, c);
}

export function giveAnswer(tb: Table, id: string, a: Pick<AnswerResult, 'correct' | 'timeMs' | 'choice'>, c: Ctx): boolean {
  const at = open(tb, id);
  if (!at) return false;
  const timeMs = Math.max(MIN_ANSWER_MS, Math.min(at.side.seconds * 1000, Number(a.timeMs) || 0) - headStart(tb.game, id) * 1000);
  answerAll(tb, id, { correct: a.correct, choice: a.choice, timeMs }, c);
  return true;
}

/** Geri çekilme de bir cevaptır: başkalarının cevabıyla hangi sırada gelirse gelsin sonuç aynı kalır. */
export function giveUp(tb: Table, id: string, c: Ctx): boolean {
  const at = open(tb, id);
  if (!at || at.duel.contest || at.duel.attackerId !== id || find(tb.game, id)!.retreats <= 0) return false;
  answerAll(tb, id, { correct: false, choice: null, timeMs: 0, passed: true }, c);
  return true;
}

export function useJoker(tb: Table, id: string, kind: DuelJoker, c: Ctx): boolean {
  const g = tb.game;
  const at = open(tb, id);
  if (!at || !['fifty', 'time', 'swap', 'double'].includes(kind) || at.side.used.includes(kind)) return false;
  const { duel, side } = at;
  if (kind === 'swap' && !canSwap({ ...duel, idle: duel.bench?.includes(id) })) return false;
  if (!spendJoker(g, id, kind)) return false;
  const next: DuelSide = { ...side, used: [...side.used, kind] };
  if (kind === 'time') next.seconds += TIME_JOKER_SECONDS;
  if (kind === 'fifty') {
    // Oyuncu ve soruya göre: iki telefona farklı sırada ulaşsa da aynı şıklar silinir
    const own = { s: hash32(`${g.volley!.seed}:${duel.question.id}:${id}`) };
    const wrong = [0, 1, 2, 3].filter((i) => i !== duel.question.correctIndex);
    wrong.splice(Math.floor(nextRandom(own) * 3), 1);
    next.removed = wrong;
  }
  if (kind === 'swap') {
    // Yeni soru, temiz süre; çift altın hakkı yeni soruya taşınır. Aynı soruyu cevaplayan botlar da yenisini cevaplar
    const same = (d: DuelState) => d.question.id === duel.question.id;
    const all = [...tb.duels, ...(g.bouts ?? [])].filter(same);
    const battles = g.battles!.filter((b) => all.some((d) => d.regionId === b.regionId));
    // Yerine bot cevaplayan oyuncu bu arada döndüyse de bu soruyu bot cevaplar; yoksa karşı taraf cevapsız kalır
    const asBots = new Set(all.flatMap((d) => Object.keys(d.bots!)));
    const fresh = group(g, battles, c, duel.pickedBy ? duel.question.subject ?? duel.question.category : null, all.flatMap((d) => d.bench ?? []), asBots);
    const renew = (d: DuelState) => (same(d) ? { ...fresh.find((x) => x.regionId === d.regionId)!, ...(d.pickedBy ? { pickedBy: d.pickedBy } : {}) } : d);
    tb.duels = tb.duels.map(renew);
    g.bouts = g.bouts?.map(renew);
    Object.assign(next, { seconds: DUEL_SECONDS, removed: [], used: next.used.filter((k) => k === 'swap' || k === 'double') });
  }
  tb.duels = tb.duels.map((d) => (d.sides?.[id] ? { ...d, sides: { ...d.sides, [id]: next } } : d));
  return true;
}
/** İki tarafı olan savaş düello meydanında geçer: yerin sahibi var ya da aynı yere birden çok ordu geldi. Sahipsiz yerde soru haritanın üstünde açılır. */
export const staged = (duel: Pick<DuelState, 'defenderId' | 'contest'>): boolean => !!duel.defenderId || !!duel.contest;

/** Soru yalnızca tek insan cevaplıyorsa değişebilir; paylaşılan soru ve yarış sorusu değişmez. */
export const canSwap = (duel: DuelState): boolean => !duel.contest && !duel.shared && !duel.idle;

/** Gedik açıldıktan sonraki karar. Sıradaki soru, kararı beklenen herkes seçince gelir. */
export function decide(tb: Table, id: string, tactic: Tactic, _c?: Ctx): boolean {
  const duel = duelOf(tb, id);
  if (!duel?.result || !['assault', 'elite', 'raid'].includes(tactic)) return false;
  tb.duels = tb.duels.filter((d) => d !== duel);
  tb.game.battles = tb.game.battles!.map((b) => (b.regionId === duel.regionId ? { ...b, tactic } : b));
  return true;
}

/** Oyuncunun yerine bot geçti (isBot artık true): bekleyen cevabını ya da kararını bot verir. */
export function botTakesOver(tb: Table, id: string, c: Ctx) {
  const g = tb.game;
  const duel = duelOf(tb, id);
  if (!duel) return;
  if (duel.result) return void decide(tb, id, 'assault');
  // Zarı kendine ait: iki koltuk aynı anda boşalırsa hangisi önce işlenirse işlensin sonuç aynı kalır
  const own = { s: hash32(`${g.volley!.seed}:${g.volley!.n}:${id}`) };
  if (duel.pick) {
    if (duel.pick.by === id) deal(tb, withRng(own, () => pickNow(g, id)!), c);
    return;
  }
  if (duel.sides![id].answer) return;
  answerAll(tb, id, withRng(own, () => botReply(g, find(g, id)!, duel.question, duel.contest ? 'contest' : null)), c);
}

// ---------- ekran ----------

/** Bir savaşın içinde olmayanın gördüğü hali: doğru şık ve seçimler çıkarılır. */
export function liveWatch(duel: DuelState): Watch {
  const watch = watchOf(duel, duel.contest || duel.pick ? [] : [watchStep(duel, 0, null)], duel.contest ? { ...duel.contest, bots: {} } : undefined);
  return duel.pick && !duel.contest ? { ...watch, picking: duel.pick.by } : watch;
}

/** Bir sorunun katılmayana gösterilen sonucu. */
function toWatch({ duel, ...rest }: Scene): Scene {
  const d = duel!;
  if (d.contest) return { ...rest, kind: 'watch', watch: watchOf(d, [], { ...d.contest, bots: {} }) };
  const { outcome, attackerWins } = d.result!;
  const a = d.sides?.[d.attackerId]?.answer ?? d.bots![d.attackerId];
  return { ...rest, kind: 'watch', watch: watchOf(d, [watchStep(d, a.timeMs, outcome === 'retreated' ? 'retreat' : !a.correct ? 'wrong' : attackerWins ? 'right' : 'late')]) };
}

/**
 * Ortak sahneleri bu oyuncunun gözünden çevirir. Aynı sorunun sonuçlarından önce benimki gelir; ötekilerin yalnızca haritada iz
 * bırakanı (fetih, benim toprağıma saldırı) oynar. Soruyu görmediysem bir kez izletilir, aynı soru savaş savaş yinelenmez.
 */
export function forViewer(scenes: Scene[], me: string, g: GameState): Scene[] {
  const banner = (id: string) => find(g, id)?.bannerId;
  const out: Scene[] = [];
  const mine = (s: Scene) => s.kind === 'open' && (s.battle!.attackers.some((a) => a.id === me) || s.before.regions[s.battle!.regionId].owner === me);
  const seen = scenes.find(mine) ?? scenes.find((s) => s.kind === 'open'); // savaşım yoksa ilk ordunun yürüyüşünü izlerim, soru sonra gelir
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    if (s.kind === 'open') {
      const own = s.battle!.attackers.find((a) => a.id === me);
      if (!mine(s) && s !== seen) continue;
      const lead = own ?? s.battle!.attackers[0];
      out.push({ ...s, fx: mkFx(own || !mine(s) ? 'attack' : 'defend', s.battle!.regionId, banner(lead.id), lead.fromId) });
      continue;
    }
    if (s.kind !== 'result') { out.push(s); continue; }
    const wave = [s];
    while (scenes[i + 1]?.wave === s.wave && scenes[i + 1].kind === 'result') wave.push(scenes[++i]);
    const asked = wave.find((x) => x.duel!.sides?.[me]);
    const lead = asked ?? wave.find((x) => !x.duel!.contest);
    if (asked) out.push({ ...asked, before: wave[0].before });
    else if (lead) out.push({ ...toWatch(lead), before: wave[0].before });
    for (const x of wave) {
      if (x === lead) continue;
      // Benimki öne alındı: ötekiler oynarken haritada onun sonucu da görünür
      const before = lead ? { ...x.before, regions: { ...x.before.regions, ...lead.delta } } : x.before;
      if (x.duel!.contest) { if (x.duel!.contest.winnerId !== undefined) out.push(asked ? { ...bare(x), before } : { ...toWatch(x), before }); continue; }
      if (['captured', 'capitalFell'].includes(x.duel!.result!.outcome) || x.before.regions[x.duel!.regionId].owner === me) out.push({ ...bare(x), before });
    }
  }
  return out;
}
const bare = ({ duel: _d, wave: _w, delta: _x, ...s }: Scene): Scene => ({ ...s, kind: 'fx' });

/** İlk sahneyi bitirir: görüntüsü haritada oynar, sıradaki başlar. */
export function nextScene<S extends { scenes: Scene[]; fx: FxEvent | null; realmNotice: Scene['realm'] }>(s: S): Pick<S, 'scenes' | 'fx' | 'realmNotice'> {
  const [now, ...scenes] = s.scenes;
  return { scenes, fx: now?.fx ?? s.fx, realmNotice: now?.realm ?? s.realmNotice };
}

/** Oyuncunun içinde olduğu düelloyu ekranın beklediği düz biçime çevirir. */
export function viewDuel(duel: DuelState | null, me: string, myChoice: number | null = null, others: DuelState[] = []): DuelState | null {
  const mine = duel?.sides?.[me];
  if (!duel || !mine) return null;
  const idle = !!duel.bench?.includes(me);
  const said = new Set([duel, ...others].flatMap((d) => Object.entries(d.sides ?? {}).flatMap(([id, s]) => (s.answer ? [id] : []))));
  const rival = idle ? null : duel.attackerId === me ? duel.defenderId : duel.attackerId;
  const theirs = rival ? duel.sides![rival] : undefined;
  return {
    ...duel,
    seconds: duel.pick ? duel.seconds : mine.seconds, removed: mine.removed, used: mine.used,
    // Doğruysa şık bellidir; yanlışta yalnızca bu telefonun hatırladığı seçim gösterilir (null: süre doldu)
    choice: !mine.answer ? undefined : mine.answer.correct ? duel.question.correctIndex : mine.answer.choice ?? myChoice,
    waiting: !!mine.answer && !duel.result, idle,
    peers: duel.peers?.filter((p) => p.id !== me).map((p) => ({ ...p, said: said.has(p.id) })),
    ...(idle ? { botId: null, botResult: null, contest: undefined } : duel.contest ? {} : { botId: theirs ? rival : duel.botId, botResult: theirs ? theirs.answer : duel.botResult }),
  };
}
