/**
 * Oyun kuralları: ekrandan, sesten ve ağdan bağımsız fonksiyonlar.
 * Verilen GameState kopyasını değiştirir; kopyayı almak çağıranın işidir.
 */
import type {
  AnswerResult, Banner, Difficulty, DuelOutcome, DuelResult, DuelState, FxEvent, GameLength, GameMode, GameState, JokerKind, Kind, Lang, Player, Question, SiegePhase, StatePerk, Tactic,
} from '../types';
import { examOf } from '../data/questions/exam';
import { BANNERS, getBanner, landsFor } from '../data/banners';
import { CHAPTER_MAP } from '../data/journey';
import { GREAT_CITIES, REALMS, REALM_MAP, type Realm } from '../data/realms';
import { REALM_REGIONS, REGION_MAP } from '../data/regions';
import { outcomeKey, t } from './i18n';
import { random, shuffle } from './rng';
import {
  BOT_GUARD_HARDER, CAPITAL_GAP, CAPITAL_LOOT, CAPITAL_ROOM, CAPITAL_SHIELDS, CAPITAL_SIEGE, CITY_INCOME, EXAM_SPORTS_AS, EXTRA_TIME_PERK, FORTRESS_COST, FORTRESS_DISCOUNT, FORTRESS_MIN, FRONT_RUNNER, GARRISON_SHIELDS, INCOME_PER_REGION,
  JOKER_EVERY, PHASE_PAY, QUESTION_MIX, RAID_GOLD, REALM_SCORE, RETREATS, REWARDS, ROUNDS, START_GOLD, START_JOKERS,
  JOURNEY_LEVELS,
} from '../config/gameBalance';
import { fortLimit, speedBonus, streakMultiplier } from './rules';

let fxCounter = 1;
export const mkFx = (kind: FxEvent['kind'], regionId: string, bannerId?: string, fromId?: string): FxEvent => ({
  id: fxCounter++, kind, regionId, bannerId, fromId,
});

export const pName = (lang: Lang, p: Player | undefined | null) => (p ? getBanner(p.bannerId).name[lang] : t(lang, 'neutral'));
export const rName = (lang: Lang, id: string) => REGION_MAP[id]?.name[lang] ?? id;
export const pushLog = (g: GameState, line: string) => {
  g.log = [line, ...g.log].slice(0, 30);
};
export const perkOf = (p: Player) => getBanner(p.bannerId).perk;
const player = (g: GameState, id: string | null) => g.players.find((p) => p.id === id) ?? null;

// ---------- sorgular ----------

export const regionCount = (g: GameState, pid: string) =>
  Object.values(g.regions).filter((r) => r.owner === pid).length;

export function realmProgress(g: GameState, pid: string, realmId: string) {
  const ids = REALM_REGIONS[realmId];
  return { owned: ids.filter((id) => g.regions[id].owner === pid).length, total: ids.length };
}

export const heldRealms = (g: GameState, pid: string): Realm[] =>
  REALMS.filter((r) => REALM_REGIONS[r.id].every((id) => g.regions[id].owner === pid));

export function incomeOf(g: GameState, pid: string): number {
  const cities = [...GREAT_CITIES].filter((id) => g.regions[id]?.owner === pid).length;
  return regionCount(g, pid) * INCOME_PER_REGION + cities * CITY_INCOME
    + heldRealms(g, pid).reduce((sum, r) => sum + r.gold, 0) + (perkOf(player(g, pid)!).gold ?? 0);
}

export const fortressCost = (g: GameState, pid: string) => Math.max(FORTRESS_MIN,
  FORTRESS_COST - heldRealms(g, pid).filter((r) => r.cheapFort).length * FORTRESS_DISCOUNT
  - (perkOf(player(g, pid)!).fortDiscount ?? 0));

export const fortCount = (g: GameState, pid: string) =>
  Object.values(g.regions).filter((r) => r.owner === pid && r.hasFortress).length;
export const fortQuota = (g: GameState, pid: string) => fortLimit(regionCount(g, pid));

/** Kalenin en çok işe yarayacağı yer: başkent, büyük şehir ya da rakibe sınır. Kale başka yere de dikilebilir. */
export const isStrategic = (g: GameState, pid: string, regionId: string): boolean =>
  g.regions[regionId].isCapital || GREAT_CITIES.has(regionId)
  || REGION_MAP[regionId].neighbors.some((n) => g.regions[n].owner && g.regions[n].owner !== pid);

/** Devletin uzman olduğu kategori; sınav modunda spor sorusu çıkmadığı için yerine başka bir kategori geçer. */
export const expertCategory = (perk: StatePerk, kind?: Kind) => (examOf(kind) && perk.category === 'sports' ? EXAM_SPORTS_AS : perk.category);

/** Herkesin süresi aynıdır (DUEL_SECONDS). Diyar ve devlet üstünlüğü süreyi uzatmaz: verilen cevap bu kadar saniye daha hızlı sayılır. */
export const headStart = (g: GameState, pid: string) =>
  heldRealms(g, pid).filter((r) => r.extraTime).length * EXTRA_TIME_PERK + (perkOf(player(g, pid)!).seconds ?? 0);

export const scoreOf = (g: GameState, p: Player) => {
  const rs = Object.values(g.regions).filter((r) => r.owner === p.id);
  return rs.length * 10 + rs.filter((r) => r.hasFortress).length * 3
    + heldRealms(g, p.id).reduce((sum, r) => sum + REALM_REGIONS[r.id].length * REALM_SCORE, 0) + Math.floor(p.gold / 500);
};

/** Bölge bu maçta oynanıyor mu? Yolculuk bölümleri haritanın yalnızca bir parçasında geçer. */
export const inPlay = (g: Pick<GameState, 'chapter'>, regionId: string): boolean => !g.chapter || !!CHAPTER_MAP[g.chapter]?.area.has(regionId);

/** Başkenti kuşatmak için çevresinde kaç bölge gerekir, kaçı bende? */
export function siegeRing(g: GameState, pid: string, regionId: string): { have: number; need: number } {
  const around = REGION_MAP[regionId].neighbors.filter((n) => inPlay(g, n));
  return { have: around.filter((n) => g.regions[n].owner === pid).length, need: Math.min(CAPITAL_SIEGE.neighbors, around.length) };
}

/** Bu saldırının altın bedeli: yalnızca başkentte, açık gediği olmayan kuşatmacıdan alınır. */
export const attackCost = (g: GameState, pid: string, regionId: string): number =>
  (g.regions[regionId].isCapital && g.regions[regionId].breach !== pid ? CAPITAL_SIEGE.cost : 0);

/** Saldırıyı ne engelliyor? off: bölüm dışı ya da benim, far: sınır yok, rest: ordu yorgun, ring: başkentin çevresi açık, gold: para yetmiyor. */
export type AttackBlock = 'off' | 'far' | 'rest' | 'ring' | 'gold';

/** Saldırının TEK doğrulaması. Oyuncu, bot ve arkadaş hep buradan geçer; null ise saldırılabilir. */
export function attackBlock(g: GameState, pid: string, regionId: string): AttackBlock | null {
  const r = g.regions[regionId];
  if (!r || !inPlay(g, regionId) || r.owner === pid) return 'off';
  if (!REGION_MAP[regionId].neighbors.some((n) => g.regions[n].owner === pid)) return 'far';
  const p = player(g, pid)!;
  if (resting(g, p)) return 'rest';
  if (!r.isCapital) return null;
  const { have, need } = siegeRing(g, pid, regionId);
  return have < need ? 'ring' : p.gold < attackCost(g, pid, regionId) ? 'gold' : null;
}
export const canAttack = (g: GameState, pid: string, regionId: string): boolean => attackBlock(g, pid, regionId) === null;

/** Başkent alan ordu dinleniyor mu? */
export const resting = (g: GameState, p: Player): boolean => g.round <= (p.restUntil ?? 0);

export function attackableRegions(g: GameState, pid: string): string[] {
  return Object.keys(g.regions).filter((id) => canAttack(g, pid, id));
}

/** Math.hypot cihaza göre son basamakta oynayabilir; karekök her yerde aynıdır. */
export const distance = (a: { cx: number; cy: number }, b: { cx: number; cy: number }) =>
  Math.sqrt((a.cx - b.cx) * (a.cx - b.cx) + (a.cy - b.cy) * (a.cy - b.cy));

export function nearestOwnedNeighbor(g: GameState, pid: string, regionId: string): string | null {
  const target = REGION_MAP[regionId];
  if (!target) return null;
  const dist = (id: string) => distance(REGION_MAP[id], target);
  return target.neighbors.filter((n) => g.regions[n]?.owner === pid).sort((a, b) => dist(a) - dist(b))[0] ?? null;
}

/** Saldıranın bu bölgede sıradaki işi. Haritadan okunur; ayrıca saklanmaz. */
export function siegePhase(g: GameState, pid: string, regionId: string): SiegePhase {
  const r = g.regions[regionId];
  return r.hasFortress ? 'fort' : r.breach !== pid ? 'breach' : r.isCapital && r.shields > 1 ? 'keep' : 'storm';
}

/** Bölgeyi (seçkin birlikli bölgede bir kalkanı) almak için gereken doğru cevap sayısı. Başkentte iç kale bir soru ekler. */
export const answersNeeded = (g: GameState, pid: string, regionId: string) => {
  const r = g.regions[regionId];
  return (r.hasFortress ? 1 : 0) + (r.breach === pid ? 1 : 2) + (r.isCapital ? r.shields - 1 : 0);
};

/** Bu adımda sorunun kolay ve orta çıkma olasılığı. */
function mixOf(g: GameState, attackerId: string, regionId: string, phase: SiegePhase): { easy: number; medium: number } {
  const r = g.regions[regionId];
  const w = phase === 'contest' ? QUESTION_MIX.contest : phase === 'fort' ? QUESTION_MIX.strong : r.isCapital ? QUESTION_MIX.capital[phase] : QUESTION_MIX[phase === 'breach' ? 'breach' : 'storm'];
  const owner = player(g, r.owner);
  const guard = owner?.isBot && !player(g, attackerId)!.isBot ? BOT_GUARD_HARDER[owner.botLevel ?? 'medium'] : 0;
  // Yarışta soru ortaktır: kimin önde olduğu ya da kimin savunduğu zorluğu değiştirmez
  const easy = w.easy - (g.chapter ? JOURNEY_LEVELS[g.chapter].harder : phase === 'contest' ? 0 : guard + (frontRunner(g)?.id === attackerId ? FRONT_RUNNER.harder : 0));
  return { easy, medium: w.medium };
}

/** Bir soruyu cevaplayan savaşlar. */
export interface Ask { attackerId: string; regionId: string; phase: SiegePhase }
/** Ortak sorunun zorluğu: soruyu paylaşan savaşların ortalaması. Tek savaş varsa o adımın kendi zorluğudur. */
export function sharedDifficulty(g: GameState, asks: Ask[]): Difficulty {
  const x = random();
  const mixes = asks.map((a) => mixOf(g, a.attackerId, a.regionId, a.phase));
  const easy = mixes.reduce((n, m) => n + m.easy, 0) / mixes.length;
  const medium = mixes.reduce((n, m) => n + m.medium, 0) / mixes.length;
  return x < easy ? 'easy' : x < easy + medium ? 'medium' : 'hard';
}
export const pickDifficulty = (g: GameState, attackerId: string, regionId: string, phase: SiegePhase, tactic?: Tactic): Difficulty =>
  (tactic === 'elite' ? 'hard' : sharedDifficulty(g, [{ attackerId, regionId, phase }]));

// ---------- kurulum ----------

export function newGameState(mode: GameMode, bannerId: string, botLevel: Difficulty, length: GameLength, exam?: Kind): GameState {
  return { ...newMatchState([bannerId], Number(mode[2]), botLevel, length), mode, ...(exam ? { exam } : {}) };
}

/** Verilen bölgelerden bütün haritaya bölge adımı uzaklığı. */
function stepsFrom(from: string[], within: (id: string) => boolean = () => true): Map<string, number> {
  const steps = new Map(from.map((id) => [id, 0]));
  for (const [id, k] of steps) for (const n of REGION_MAP[id].neighbors) if (!steps.has(n) && within(n)) steps.set(n, k + 1);
  return steps;
}

/** Rakipler sırayla seçilir: tarihî başkenti seçilmişlere uzak olan devlet öne alınır, yer kalırsa yakın olanlar da gelir. */
function farRivals(humans: string[], pool: Banner[]): Banner[] {
  const near: Banner[] = [];
  const homes = humans.map((id) => getBanner(id).home);
  const far = pool.filter((b) => {
    const ok = (stepsFrom(homes).get(b.home) ?? 0) >= CAPITAL_GAP.many;
    if (ok) homes.push(b.home); else near.push(b);
    return ok;
  });
  return [...far, ...near];
}

/** İnsanlar verilen sırayla p0, p1…; ardından kalan sancaklardan rastgele botlar (`rivals` verilirse o sırayla). */
export function newMatchState(humans: string[], bots: number, botLevel: Difficulty, length: GameLength, rivals?: string[]): GameState {
  const others = rivals?.map(getBanner) ?? farRivals(humans, shuffle(BANNERS.filter((b) => !humans.includes(b.id))));
  const mk = (id: string, banner: string, isBot: boolean): Player => {
    // Botlar yalnızca devletlerinin ve diyarlarının verdiği jokerleri kullanır
    const jokers = isBot ? { fifty: 0, time: 0, swap: 0, double: 0, catapult: 0 } : { ...START_JOKERS };
    const { joker } = getBanner(banner).perk;
    if (joker) jokers[joker] += 1;
    return {
      id, bannerId: banner, isBot, botLevel: isBot ? botLevel : undefined, gold: START_GOLD,
      alive: true, capitalId: null, jokers, streak: 0, conquests: 0, retreats: RETREATS[length],
    };
  };
  const players = [
    ...humans.map((b, i) => mk(`p${i}`, b, false)),
    ...others.slice(0, bots).map((b, i) => mk(`p${humans.length + i}`, b.id, true)),
  ];
  const regions = Object.fromEntries(
    Object.keys(REGION_MAP).map((id) => [id, { owner: null, shields: 1, hasFortress: false, isCapital: false }]),
  );
  return {
    mode: `1v${players.length - 1}` as GameMode, players, regions, currentPlayer: 0, round: 1, maxRounds: ROUNDS[length],
    orders: {}, phase: 'pickCapital', winnerId: null, usedQuestionIds: [], log: [],
  };
}

/** Bölümün hazır başkentleri; yoksa herkes tarihî topraklarına kurulur. */
const seatsOf = (g: GameState) => CHAPTER_MAP[g.chapter ?? '']?.seats;
/** Devletin önerilen başkentleri, tercih sırasıyla: bölümün hazır yeri ya da tarihî başkenti ve ata toprakları. */
export function historicSeats(g: GameState, p: Player): string[] {
  const banner = getBanner(p.bannerId);
  const [home, lands] = [banner.home, landsFor(banner, g.players.length)];
  const seats = seatsOf(g);
  return seats ? [seats[g.players.indexOf(p)] ?? home].filter((id) => inPlay(g, id)) : [home, ...lands];
}

/** Burası neden başkent olamıyor? taken: sahipli ya da bölüm dışı, close: başka bir devlete yakın, room: köşede, çok az komşusu var. */
export type SettleBlock = 'taken' | 'close' | 'room';

/** Başkent kurmanın TEK doğrulaması: oyuncu, bot, elle yerleştirilen rakip ve arkadaş hep buradan geçer. Kurulabilen bölgede null. */
export function settleBlocks(g: GameState, pid: string): Record<string, SettleBlock | null> {
  const ids = Object.keys(g.regions);
  const caps = ids.filter((id) => g.regions[id].isCapital);
  const steps = stepsFrom(caps, (id) => inPlay(g, id));
  const far = (id: string) => (caps.length ? steps.get(id) ?? Infinity : Infinity);
  const around = (id: string) => REGION_MAP[id].neighbors.filter((n) => inPlay(g, n));
  const free = (id: string) => inPlay(g, id) && g.regions[id].owner === null;
  const apart = (id: string) => free(id) && around(id).every((n) => g.regions[n].owner === null);
  const roomy = (id: string) => around(id).length >= CAPITAL_ROOM;
  const best = Math.max(0, ...ids.filter((id) => apart(id) && roomy(id)).map(far));
  if (!best) return Object.fromEntries(ids.map((id) => [id, free(id) ? null : 'taken'])); // harita doldu: boş olan her yer olur
  const gap = Math.min(best, g.chapter && seatsOf(g) ? CAPITAL_GAP.chapter : g.players.length <= 3 ? CAPITAL_GAP.few : CAPITAL_GAP.many);
  const own = historicSeats(g, player(g, pid)!);
  const ownGap = Math.min(gap, seatsOf(g) ? CAPITAL_GAP.seat : CAPITAL_GAP.historic);
  return Object.fromEntries(ids.map((id) => [id,
    !free(id) ? 'taken' : !roomy(id) ? 'room' : apart(id) && far(id) >= (own.includes(id) ? ownGap : gap) ? null : 'close']));
}
export const canSettle = (g: GameState, pid: string, regionId: string): boolean => settleBlocks(g, pid)[regionId] === null;

/**
 * Başlangıç toprakları. Sayı devlete göre sabittir: başkent nereye kurulursa kurulsun devlet zayıflamaz.
 * Ata toprağı alınamıyorsa (dolu ya da başka bir devlete bitişik) yerine başkente en yakın uygun bölge gelir.
 */
function grantLands(g: GameState, p: Player) {
  const banner = getBanner(p.bannerId);
  const [home, lands] = [banner.home, landsFor(banner, g.players.length)];
  const mine = [p.capitalId!];
  const waiting = new Set(g.players.filter((x) => !x.capitalId).flatMap((x) => historicSeats(g, x)));
  const free = (id: string) => inPlay(g, id) && g.regions[id].owner === null && REGION_MAP[id].neighbors.every((n) => g.regions[n].owner === null || g.regions[n].owner === p.id);
  // Henüz yerleşmeyen devletin tarihî topraklarından uzak durulur; başka yer kalmadıysa önce dibi, sonra kendisi de alınabilir
  const open = (id: string) => free(id) && !waiting.has(id) && !REGION_MAP[id].neighbors.some((n) => waiting.has(n));
  const tiers = [open, (id: string) => free(id) && !waiting.has(id), free];
  const take = (id: string) => { g.regions[id].owner = p.id; mine.push(id); };
  const family = [home, ...lands];
  if (family.includes(p.capitalId!)) for (const id of family) if (mine.length <= lands.length && open(id)) take(id);
  const steps = stepsFrom([p.capitalId!]);
  while (mine.length <= lands.length) {
    const border = [...new Set(mine.flatMap((id) => REGION_MAP[id].neighbors))];
    // Çevresi kapandıysa (denizle ya da rakiple) toprağın devamı en yakın uygun yerden gelir
    const [next] = ([...tiers.map((ok) => border.filter(ok)), Object.keys(g.regions).filter(free)].find((ids) => ids.length) ?? [])
      .sort((x, y) => steps.get(x)! - steps.get(y)! || distance(REGION_MAP[x], REGION_MAP[mine[0]]) - distance(REGION_MAP[y], REGION_MAP[mine[0]]) || (x < y ? -1 : 1));
    if (!next) break;
    take(next);
  }
}

export function setCapital(g: GameState, pid: string, regionId: string, lang: Lang) {
  const p = player(g, pid)!;
  Object.assign(g.regions[regionId], { owner: pid, shields: CAPITAL_SHIELDS, isCapital: true, hasFortress: false });
  p.capitalId = regionId;
  if (!seatsOf(g)) grantLands(g, p); // bölümlerde herkes tek bölgeyle, eşit başlar
  pushLog(g, t(lang, 'log_capital', { a: pName(lang, p), r: rName(lang, regionId) }));
}

// ---------- tur akışı ----------

function finish(g: GameState) {
  g.phase = 'ended';
  g.orders = {};
  for (const k of ['battles', 'volley', 'bouts', 'taken', 'front'] as const) delete g[k];
  const alive = g.players.filter((p) => p.alive);
  g.winnerId = [...alive].sort((a, b) => scoreOf(g, b) - scoreOf(g, a))[0]?.id ?? null;
}

/** Tek devlet kaldıysa ya da hiçbir insan ayakta değilse maç biter. */
export function endIfDecided(g: GameState): boolean {
  if (g.phase === 'ended') return true;
  const alive = g.players.filter((p) => p.alive);
  if (alive.length > 1 && (g.simulated || !alive.every((p) => p.isBot))) return false;
  finish(g);
  return true;
}

/** Tur biter: herkes gelirini ve jokerini aynı anda alır, yeni emirler beklenir. */
export function endRound(g: GameState) {
  if (endIfDecided(g)) return;
  g.orders = {};
  for (const k of ['battles', 'volley', 'bouts', 'taken', 'front'] as const) delete g[k];
  g.round++;
  if (g.round > g.maxRounds) return finish(g);
  for (const p of g.players) {
    if (!p.alive) continue;
    p.gold += incomeOf(g, p.id);
    if (g.round % JOKER_EVERY === 0) {
      for (const r of heldRealms(g, p.id)) if (r.joker) p.jokers[r.joker] += 1;
    }
    const { joker, jokerEvery } = perkOf(p);
    if (joker && jokerEvery && g.round % jokerEvery === 0) p.jokers[joker] += 1;
  }
}

export function canBuild(g: GameState, pid: string, regionId: string): boolean {
  const p = player(g, pid)!;
  const r = g.regions[regionId];
  return g.phase === 'play' && !!r && r.owner === p.id && !r.hasFortress && p.gold >= fortressCost(g, p.id)
    && fortCount(g, p.id) < fortQuota(g, p.id);
}

export function build(g: GameState, pid: string, regionId: string, lang: Lang): FxEvent {
  const p = player(g, pid)!;
  p.gold -= fortressCost(g, p.id);
  Object.assign(g.regions[regionId], { hasFortress: true, breach: null }); // kale dikmek gediği de kapatır
  pushLog(g, t(lang, 'log_build', { a: pName(lang, p), r: rName(lang, regionId) }));
  return mkFx('build', regionId, p.bannerId);
}

export function spendJoker(g: GameState, pid: string, kind: JokerKind): boolean {
  const p = player(g, pid);
  if (!p || p.jokers[kind] <= 0) return false;
  p.jokers[kind] -= 1;
  return true;
}

/** Mancınık: kaleyi soru sormadan yıkar; ardından normal saldırı gelir. */
export function fireCatapult(g: GameState, pid: string, regionId: string): boolean {
  if (!g.regions[regionId].hasFortress || !spendJoker(g, pid, 'catapult')) return false;
  g.regions[regionId].hasFortress = false;
  return true;
}

/** Arayı açmış oyuncu; saldırı soruları ona zorlaşır. Yoksa null. Emirler açılınca o tur için sabitlenir. */
export function frontRunner(g: GameState): Player | null {
  if (g.front !== undefined) return player(g, g.front);
  const [first, second] = g.players.filter((p) => p.alive).map((p) => ({ p, v: scoreOf(g, p) })).sort((a, b) => b.v - a.v);
  return g.round >= FRONT_RUNNER.fromRound && second && first.v >= second.v * FRONT_RUNNER.lead ? first.p : null;
}

// ---------- düello ----------

/**
 * İki taraf da bildiğinde savunan hızıyla kurtulur mu? Yalnızca denk taraflar yarışır (iki insan ya da iki bot).
 * Bota karşı oynayan insanın doğru cevabı hiç boşa gitmez: botun süresi zarla belirlenir, insan onunla yarışamaz.
 */
export function outpaced(attacker: Player, defender: Player, attMs: number, defMs: number): boolean {
  if (attacker.isBot !== defender.isBot) return attacker.isBot;
  return attMs >= defMs - (perkOf(defender).defenceSeconds ?? 0) * 1000;
}

/** Sınav karnesi: oyuncunun cevapladığı (veya süresi dolan) her soru dersine yazılır; geri çekilme sayılmaz. */
export function markReport(g: Pick<GameState, 'exam' | 'report'>, q: Question, correct: boolean) {
  if (!examOf(g.exam) || !q.subject) return;
  const [asked, right] = g.report?.[q.subject] ?? [0, 0];
  g.report = { ...g.report, [q.subject]: [asked + 1, right + (correct ? 1 : 0)] };
}

/** Bir sorudan kazanılan altın; bilemeyen 0 alır. Doğrudan ödenmez (payAnswers). */
export function rewardFor(g: GameState, duel: DuelState, p: Player, r: AnswerResult, pay = PHASE_PAY[duel.phase]): { gold: number; bonus: number } {
  if (!r.correct) return { gold: 0, bonus: 0 };
  const q = duel.question;
  const own = duel.sides?.[p.id] ?? duel; // süre ve jokerler kişiye özeldir
  const mult = streakMultiplier(p.streak + 1);
  const perk = perkOf(p);
  const expert = q.category === expertCategory(perk, g.exam) ? 1 + perk.categoryBonus : 1;
  const base = Math.round(((REWARDS[q.difficulty] + speedBonus(q.difficulty, r.timeMs, own.seconds)) * pay * expert) / 5) * 5;
  const total = Math.round((base * mult) / 5) * 5;
  return { gold: total * (!p.isBot && own.used.includes('double') ? 2 : 1), bonus: !p.isBot && mult > 1 ? total - base : 0 };
}

/** Kazanılan altını öder, serileri günceller. */
export function payAnswers(g: GameState, gold: Record<string, number>, ids: string[]) {
  for (const id of ids) {
    const p = player(g, id);
    if (!p) continue;
    const won = gold[id] ?? 0;
    p.gold += won;
    p.streak = won ? p.streak + 1 : 0;
  }
}

/** Saldıran bu adımı kazanırsa bölgeye ne olur? */
export function stepOutcome(g: GameState, phase: SiegePhase, regionId: string): DuelOutcome {
  const reg = g.regions[regionId];
  return phase === 'fort' ? 'fortressBroken' : phase === 'breach' ? 'breached' : reg.shields > 1 ? 'shieldDown' : reg.isCapital && reg.owner ? 'capitalFell' : 'captured';
}

export function computeResult(g: GameState, duel: DuelState, att: AnswerResult, def: AnswerResult | null): DuelResult {
  const attacker = player(g, duel.attackerId)!;
  const defender = player(g, duel.defenderId);
  const attackerWins = att.correct && (!defender || !def?.correct || !outpaced(attacker, defender, att.timeMs, def.timeMs));
  const gold: Record<string, number> = {};
  const bonus: Record<string, number> = {};
  for (const [p, r] of [[attacker, att], [defender, def]] as const) {
    if (!p || !r?.correct) continue;
    const won = rewardFor(g, duel, p, r);
    gold[p.id] = won.gold;
    if (won.bonus) bonus[p.id] = won.bonus;
  }
  const outcome = att.passed ? 'retreated' : attackerWins ? stepOutcome(g, duel.phase, duel.regionId) : duel.defenderId ? 'repelled' : 'failed';
  return { outcome, attackerWins, gold, bonus };
}

/** Kaç fethe komşu bölge de katılır; az oyunculu maçta toprak yarışı öne çıktığı için sayı ayrıdır. */
export const vassalCount = (perk: StatePerk, players: number) => perk.vassals?.[players - 2] ?? 0;

/** Bu maçta bu oyuncunun hakkı. Başkentleri belirlenmiş bölümde herkes tek bölgeyle, eşit başladığı için telafi yoktur. */
export const vassalsIn = (g: GameState, p: Player) =>
  CHAPTER_MAP[g.chapter ?? '']?.seats ? 0 : vassalCount(perkOf(p), g.players.length);

/** Devletin "gönüllü katılım" üstünlüğü: yeni alınan bölgeye komşu, tamamlanmaya en yakın diyardaki boş bölge de katılır. */
export function joinVassal(g: GameState, p: Player, regionId: string, lang: Lang): string | null {
  if (p.conquests > vassalsIn(g, p) || g.regions[regionId].owner !== p.id) return null;
  const left = (id: string) => { const { owned, total } = realmProgress(g, p.id, REGION_MAP[id].realm); return total - owned; };
  const free = REGION_MAP[regionId].neighbors.filter((n) => !g.regions[n].owner);
  const pick = free.sort((a, b) => left(a) - left(b) || (a < b ? -1 : 1))[0];
  if (!pick) return null;
  Object.assign(g.regions[pick], { owner: p.id, shields: 1, hasFortress: false, breach: null });
  pushLog(g, t(lang, 'log_vassal', { a: pName(lang, p), r: rName(lang, regionId), v: rName(lang, pick) }));
  return pick;
}

/** Bir kuşatma adımının haritaya işlenmesi için gerekenler. */
export type Strike = Pick<DuelState, 'attackerId' | 'defenderId' | 'regionId' | 'fromId' | 'phase' | 'stage' | 'tactic'>;

/** Sorunun sonucunu işler: altın, seri ve bölge. `continues` true ise saldıran aynı savaşta bir soru daha çözer. */
export function applyResult(g: GameState, duel: DuelState, res: DuelResult, lang: Lang) {
  // geri çekilen serisini korur
  payAnswers(g, res.gold, [...(res.outcome === 'retreated' ? [] : [duel.attackerId]), ...(duel.defenderId ? [duel.defenderId] : [])]);
  return applyOutcome(g, duel, res.outcome, lang);
}

/** Yeni tamamlanan diyar varsa id'si ve günlük satırı. `before`: önceden elinde olanlar. */
export function realmGained(g: GameState, p: Player, before: Set<string>, lang: Lang): string | null {
  const gained = heldRealms(g, p.id).find((r) => !before.has(r.id)) ?? null;
  if (gained) pushLog(g, t(lang, 'log_realm', { a: pName(lang, p), m: REALM_MAP[gained.id].name[lang] }));
  return gained?.id ?? null;
}
export const realmIds = (g: GameState, pid: string) => new Set(heldRealms(g, pid).map((r) => r.id));

/** Kuşatma adımının sonucunu haritaya işler; para ve seriye dokunmaz. */
export function applyOutcome(g: GameState, duel: Strike, outcome: DuelOutcome, lang: Lang) {
  const reg = g.regions[duel.regionId];
  const att = player(g, duel.attackerId)!;
  const def = player(g, duel.defenderId);
  const before = realmIds(g, att.id);
  const won = !['repelled', 'failed', 'retreated', 'contest'].includes(outcome);

  let fx: FxEvent;
  switch (outcome) {
    case 'fortressBroken':
      reg.hasFortress = false;
      fx = mkFx('breach', duel.regionId, att.bannerId, duel.fromId);
      break;
    case 'breached':
      reg.breach = att.id;
      fx = mkFx('breach', duel.regionId, att.bannerId, duel.fromId);
      break;
    case 'shieldDown':
      reg.shields -= 1;
      if (!reg.isCapital) reg.breach = null; // başkentte iç kale düşünce saldıran tahtın önündedir
      fx = mkFx('breach', duel.regionId, att.bannerId, duel.fromId);
      break;
    case 'captured':
    case 'capitalFell':
      Object.assign(reg, { owner: att.id, shields: duel.tactic === 'elite' ? GARRISON_SHIELDS : 1, hasFortress: false, isCapital: false, breach: null });
      att.conquests += 1;
      fx = mkFx(outcome === 'capitalFell' ? 'capital' : 'capture', duel.regionId, att.bannerId, duel.fromId);
      if (outcome === 'capitalFell' && def) {
        def.alive = false;
        att.restUntil = g.round + CAPITAL_SIEGE.restTurns;
        const loot = Math.min(CAPITAL_LOOT.max, Math.floor((def.gold * CAPITAL_LOOT.share) / 5) * 5);
        def.gold -= loot;
        att.gold += loot;
        if (loot > 0) pushLog(g, t(lang, 'log_loot', { a: pName(lang, att), n: loot }));
        for (const r of Object.values(g.regions)) {
          if (r.owner === def.id) Object.assign(r, { owner: null, shields: 1, hasFortress: false, isCapital: false, breach: null });
        }
        pushLog(g, t(lang, 'log_elim', { d: pName(lang, def) }));
      }
      break;
    case 'retreated': // seri ve açık gedik olduğu gibi kalır
      att.retreats -= 1;
      fx = mkFx('repel', duel.regionId, def?.bannerId ?? att.bannerId, duel.fromId);
      break;
    default:
      // Yeni açılan gedik bir sonraki saldırıya kalır; eski gedikten yapılan saldırı da püskürtülürse kapanır
      if (duel.phase !== 'fort' && duel.phase !== 'breach' && duel.stage === 1) reg.breach = null;
      fx = mkFx('repel', duel.regionId, def?.bannerId ?? att.bannerId, duel.fromId);
  }

  const names = { a: pName(lang, att), r: rName(lang, duel.regionId) };
  pushLog(g, won
    ? t(lang, 'log_attackWin', { ...names, o: t(lang, outcome === 'shieldDown' && reg.isCapital ? 'log_keepDown' : outcomeKey(outcome)) })
    : t(lang, outcome === 'retreated' ? 'log_retreat' : 'log_attackFail', names));

  return { fx, continues: outcome === 'fortressBroken' || outcome === 'breached' || (outcome === 'shieldDown' && reg.isCapital), gained: realmGained(g, att, before, lang) };
}

/** Gedikten girip ganimeti alarak çekilme: bölge el değiştirmez, gedik kapanır. */
export function raid(g: GameState, duel: Pick<DuelState, 'attackerId' | 'regionId' | 'fromId'>, lang: Lang): FxEvent {
  const att = player(g, duel.attackerId)!;
  const owner = player(g, g.regions[duel.regionId].owner);
  att.gold += RAID_GOLD;
  if (owner) owner.gold = Math.max(0, owner.gold - RAID_GOLD);
  g.regions[duel.regionId].breach = null;
  pushLog(g, t(lang, 'log_raid', { a: pName(lang, att), r: rName(lang, duel.regionId), n: RAID_GOLD }));
  return mkFx('breach', duel.regionId, att.bannerId, duel.fromId);
}
