/** Bir saldırının soru aşamaları. Hem tek oyunculu mağaza hem arkadaş maçı bunu kullanır. */
import type { DuelState, FxEvent, GameState, Lang, Question, Tactic, WatchStep } from '../types';
import { oldest, pickQuestion, difficultyOf } from '../data/questions';
import { levelOf, pickChapterQuestion } from '../data/questions/journey';
import { pickExamQuestion } from '../data/questions/exam';
import { CHAPTER_MAP } from '../data/journey';
import { botReply } from './botAI';
import { shuffle } from './rng';
import { advance, applyResult, attackCost, canAttack, computeResult, duelSeconds, fireCatapult, nearestOwnedNeighbor, pickDifficulty, siegePhase } from './engine';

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

/** Yeni bir soru çeker ve düello aşamasını kurar (botun cevabı dahil). */
export function openStage(g: GameState, base: AttackBase, qv?: number): DuelState {
  const phase = siegePhase(g, base.attackerId, base.regionId);
  const chapter = CHAPTER_MAP[g.chapter ?? ''];
  const level = pickDifficulty(g, base.attackerId, base.regionId, phase, base.tactic);
  const exam = g.exam ? pickExamQuestion(g.exam, level, g.usedQuestionIds, qv) : null;
  const { question: picked, resetPool } = exam ? { question: exam.question, resetPool: false } : chapter ? pickChapterQuestion(chapter, level, g.usedQuestionIds) : pickQuestion(level, g.usedQuestionIds, qv);
  const question = shuffleOptions(picked);
  const att = g.players.find((p) => p.id === base.attackerId)!;
  const def = g.players.find((p) => p.id === g.regions[base.regionId].owner) ?? null;
  const human = [att, def].find((p) => p && !p.isBot) ?? null;
  // Botların kendi savaşları soru havuzunu tüketmez; bir zorluk bitince en eski sorulan yarısı yeniden karışıma girer.
  if (human) {
    const back = exam ? exam.back : resetPool ? oldest(g.usedQuestionIds, question.difficulty, chapter ? levelOf : difficultyOf) : null;
    const kept = back ? g.usedQuestionIds.filter((id) => !back.has(id)) : g.usedQuestionIds;
    g.usedQuestionIds = [...kept, question.id];
  }
  const bot = [att, def].find((p) => p?.isBot) ?? null;
  return {
    attackerId: base.attackerId, regionId: base.regionId, fromId: base.fromId, stage: base.stage, siege: base.siege,
    phase, tactic: base.tactic,
    question, defenderId: def?.id ?? null,
    seconds: duelSeconds(g, (human ?? att).id), removed: [], used: [],
    botId: human ? bot?.id ?? null : null,
    botResult: human && bot ? botReply(g, bot, question, bot === att ? phase : null) : null,
    result: null,
  };
}

/** Yalnızca botlar: kuşatmanın kalan aşamaları tek seferde çözülür ve sıra ilerler. */
export function resolveBotAttack(g: GameState, base: AttackBase, lang: Lang, qv?: number): { fx: FxEvent; gained: string | null; steps: WatchStep[] } {
  const steps: WatchStep[] = [];
  const att = g.players.find((p) => p.id === base.attackerId)!;
  const owner = g.players.find((p) => p.id === g.regions[base.regionId].owner);
  for (let stage = base.stage; ; stage++) {
    const duel = openStage(g, { ...base, stage }, qv);
    const a = botReply(g, att, duel.question, duel.phase);
    const d = owner ? botReply(g, owner, duel.question) : null;
    const res = computeResult(g, duel, a, d);
    const { fx, continues, gained } = applyResult(g, duel, res, lang);
    steps.push(watchStep(duel, a.timeMs, a.passed ? 'retreat' : !a.correct ? 'wrong' : res.attackerWins ? 'right' : 'late'));
    if (continues) continue;
    advance(g);
    return { fx, gained, steps };
  }
}
