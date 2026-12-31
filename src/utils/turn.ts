/** Bir saldırının soru aşamaları. Turun akışı round.ts içindedir. */
import type { Category, Difficulty, DuelState, Field, GameState, Question, Tactic, WatchStep, Subject } from '../types';
import { DUEL_SECONDS, EXAM_WEIGHTS } from '../config/gameBalance';
import { CATEGORIES, pickQuestion } from '../data/questions';
import { pickChapterQuestion } from '../data/questions/journey';
import { examOf, pickExamQuestion } from '../data/questions/exam';
import { pickYoungQuestion } from '../data/questions/genc';
import { botReply } from './botAI';
import { hash32, shuffle } from './rng';
import { attackCost, canAttack, fireCatapult, nearestOwnedNeighbor, pickDifficulty, siegePhase } from './engine';

export interface AttackBase { attackerId: string; regionId: string; fromId: string; stage: number; siege: boolean; tactic?: Tactic }

/** Her saldırının başladığı yer. Hedef komşu değilse ya da istenen mancınık yoksa null döner ve maç değişmez. */
export function startAttack(g: GameState, attackerId: string, regionId: string, catapult: boolean): AttackBase | null {
  if (!canAttack(g, attackerId, regionId)) return null;
  const cost = attackCost(g, attackerId, regionId);
  if (catapult && !fireCatapult(g, attackerId, regionId)) return null;
  g.players.find((p) => p.id === attackerId)!.gold -= cost;
  return {
    attackerId, regionId, stage: 1, siege: g.regions[regionId].hasFortress,
    fromId: nearestOwnedNeighbor(g, attackerId, regionId) ?? regionId,
  };
}

/** Biten bir sorunun izleyene gösterilecek hali. Doğru şık ve seçilen şık buradan dışarı çıkmaz. */
export function watchStep({ question: q, phase }: DuelState, timeMs: number, verdict: WatchStep['verdict']): WatchStep {
  return { question: { category: q.category, ...(q.subject ? { subject: q.subject } : {}), difficulty: q.difficulty, question: q.question, options: q.options }, phase, timeMs, verdict };
}

/** Şıkların yeri her sorulduğunda değişir: oyuncu yeri değil cevabı bilsin. */
function shuffleOptions(q: Question): Question {
  const order = shuffle([0, 1, 2, 3]);
  return { ...q, options: order.map((i) => q.options[i]) as Question['options'], correctIndex: order.indexOf(q.correctIndex) };
}

/**
 * Doğru cevap aynı harfte üçüncü kez üst üste gelmesin: yansız karıştırmada da uzun seriler çıkar, oyuncu "hep A" sanır.
 * Yeni yer sorunun kimliğinden hesaplanır: maçın şans zarı fazladan atılmaz.
 */
function breakRun(g: GameState, q: Question): Question {
  const [a, b] = g.slots ?? [];
  let at = q.correctIndex;
  if (a === at && b === at) {
    at = (at + 1 + (hash32(q.id) % 3)) % 4;
    const options = [...q.options];
    [options[at], options[q.correctIndex]] = [options[q.correctIndex], options[at]];
    q = { ...q, options, correctIndex: at };
  }
  g.slots = [...(g.slots ?? []), at].slice(-2);
  return q;
}

/** Bu maçta seçilebilecek alanlar: sınavın dersleri ya da bütün kategoriler. */
export function fieldsOf(g: GameState): Field[] {
  const exam = examOf(g.exam);
  return exam ? Object.keys(EXAM_WEIGHTS[exam]) as Subject[] : CATEGORIES;
}

/**
 * Maçın türüne uygun yeni soru. field: oyuncunun seçtiği alan. Yalnızca botların gördüğü soru da sorulmuş sayılır:
 * oyuncu onu izlerken görür, sonra kendisine gelirse "bu soru yine çıktı" der.
 */
export function drawQuestion(g: GameState, level: Difficulty, qv?: number, field?: Field | null, answered = true): Question {
  const exam = examOf(g.exam);
  const [used, category] = [g.usedQuestionIds, (field ?? undefined) as Category | undefined];
  const { question, back } = exam ? pickExamQuestion(exam, level, used, qv, (field ?? undefined) as Subject | undefined)
    : g.exam ? pickYoungQuestion(level, used, category)
      : g.chapter ? pickChapterQuestion(level, used, category) : pickQuestion(level, used, qv, category);
  g.usedQuestionIds = [...(back ? used.filter((id) => !back.has(id)) : used), question.id];
  const mixedUp = shuffleOptions(question);
  // Yalnız botların cevapladığı soru oyuncunun serisine sayılmaz
  return answered ? breakRun(g, mixedUp) : mixedUp;
}

/** Yeni bir soru çeker ve düello aşamasını kurar (botun cevabı dahil). */
export function openStage(g: GameState, base: AttackBase, qv?: number, field?: Field | null): DuelState {
  const phase = siegePhase(g, base.attackerId, base.regionId);
  const att = g.players.find((p) => p.id === base.attackerId)!;
  const def = g.players.find((p) => p.id === g.regions[base.regionId].owner) ?? null;
  const human = [att, def].find((p) => p && !p.isBot) ?? null;
  const question = drawQuestion(g, pickDifficulty(g, base.attackerId, base.regionId, phase, base.tactic), qv, field, !!human);
  const bot = [att, def].find((p) => p?.isBot) ?? null;
  return {
    attackerId: base.attackerId, regionId: base.regionId, fromId: base.fromId, stage: base.stage, siege: base.siege,
    phase, tactic: base.tactic,
    question, defenderId: def?.id ?? null,
    seconds: DUEL_SECONDS, removed: [], used: [],
    botId: human ? bot?.id ?? null : null,
    botResult: human && bot ? botReply(g, bot, question, bot === att ? phase : null) : null,
    result: null,
  };
}
