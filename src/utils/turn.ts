/** Bir saldırının soru aşamaları. Hem tek oyunculu mağaza hem arkadaş maçı bunu kullanır. */
import type { DuelState, FxEvent, GameState, Lang, Tactic } from '../types';
import { pickQuestion, difficultyOf } from '../data/questions';
import { botReply } from './botAI';
import { advance, applyResult, computeResult, duelSeconds, pickDifficulty, siegePhase } from './engine';

export interface AttackBase { attackerId: string; regionId: string; fromId: string; stage: number; siege: boolean; tactic?: Tactic }

/** Yeni bir soru çeker ve düello aşamasını kurar (botun cevabı dahil). */
export function openStage(g: GameState, base: AttackBase, qv?: number): DuelState {
  const phase = siegePhase(g, base.attackerId, base.regionId);
  const { question, resetPool } = pickQuestion(pickDifficulty(g, base.regionId, phase, base.tactic), g.usedQuestionIds, qv);
  const att = g.players.find((p) => p.id === base.attackerId)!;
  const def = g.players.find((p) => p.id === g.regions[base.regionId].owner) ?? null;
  const human = [att, def].find((p) => p && !p.isBot) ?? null;
  // Botların kendi savaşları soru havuzunu tüketmez; havuz bitince yalnızca o zorluk sıfırlanır.
  if (human) {
    const kept = resetPool ? g.usedQuestionIds.filter((id) => difficultyOf(id) !== question.difficulty) : g.usedQuestionIds;
    g.usedQuestionIds = [...kept, question.id];
  }
  const bot = [att, def].find((p) => p?.isBot) ?? null;
  return {
    attackerId: base.attackerId, regionId: base.regionId, fromId: base.fromId, stage: base.stage, siege: base.siege,
    phase, tactic: base.tactic,
    question, defenderId: def?.id ?? null,
    seconds: duelSeconds(g, (human ?? att).id), removed: [], used: [],
    botId: human ? bot?.id ?? null : null,
    botResult: human && bot ? botReply(g, bot, question, phase === 'storm' && bot === att) : null,
    result: null,
  };
}

/** Yalnızca botlar: kuşatmanın kalan aşamaları tek seferde çözülür ve sıra ilerler. */
export function resolveBotAttack(g: GameState, base: AttackBase, lang: Lang, qv?: number): { fx: FxEvent; gained: string | null } {
  const att = g.players.find((p) => p.id === base.attackerId)!;
  const owner = g.players.find((p) => p.id === g.regions[base.regionId].owner);
  for (let stage = base.stage; ; stage++) {
    const duel = openStage(g, { ...base, stage }, qv);
    const a = botReply(g, att, duel.question, duel.phase === 'storm');
    const d = owner ? botReply(g, owner, duel.question) : null;
    const { fx, continues, gained } = applyResult(g, duel, computeResult(g, duel, a, d), lang);
    if (continues) continue;
    advance(g);
    return { fx, gained };
  }
}
