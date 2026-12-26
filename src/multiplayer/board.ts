/**
 * Harita ekranının gördüğü tek yüz: bota karşı maçta yerel mağazayı, arkadaş maçında
 * ağ mağazasını aynı biçimde sunar. Ekranlar hangisinde olduklarını bilmek zorunda değildir.
 */
import type { DuelJoker, DuelState, FxEvent, GameState, JokerKind, Lang, Tactic } from '../types';
import { useGame } from '../store/useGame';
import { useNet } from './net';
import type { Match } from './match';

export interface Board {
  lang: Lang;
  online: boolean;
  link: 'open' | 'lost';
  game: GameState | null;
  duel: DuelState | null;
  fx: FxEvent | null;
  realmNotice: { playerId: string; realmId: string } | null;
  myId: string; // bu telefondaki oyuncu
  goMenu: () => void;
  botAct: () => void;
  clearFx: () => void;
  clearRealmNotice: () => void;
  pickCapital: (regionId: string) => void;
  beginAttack: (regionId: string, catapult?: boolean) => boolean;
  buildFortress: (regionId: string) => boolean;
  passTurn: () => void;
  playJoker: (kind: DuelJoker) => boolean;
  buyJoker: (kind: JokerKind) => boolean;
  answerDuel: (choice: number | null, timeMs: number) => void;
  closeDuel: (tactic?: Tactic) => void;
}

/** Ağdaki düelloyu "benim gözümden" düz bir düelloya çevirir. */
export function duelFor(match: Match, shown: DuelState | null, myId: string): DuelState | null {
  const duel = shown ?? match.duel ?? (match.pending?.attackerId === myId ? match.pending : null);
  const mine = duel?.sides?.[myId];
  if (!duel || !mine) return null;
  const rival = duel.attackerId === myId ? duel.defenderId : duel.attackerId;
  const theirs = rival ? duel.sides![rival] : undefined;
  return {
    ...duel,
    seconds: mine.seconds, removed: mine.removed, used: mine.used,
    choice: mine.answer ? mine.answer.choice : undefined,
    waiting: !!mine.answer && !duel.result,
    botId: theirs ? rival : duel.botId,
    botResult: theirs ? theirs.answer : duel.botResult,
  };
}

export function useBoard(): Board {
  const local = useGame();
  const net = useNet();
  const { match, seat, shown } = net;
  if (!match) return { ...local, online: false, link: 'open', myId: 'p0' };
  const myId = `p${seat}`;
  return {
    lang: local.lang,
    online: true,
    link: net.link,
    game: match.game,
    duel: duelFor(match, shown, myId),
    fx: net.fx,
    realmNotice: net.realmNotice,
    myId,
    goMenu: () => { if (match.game.phase === 'ended') net.leave(); else net.suspend(); local.goMenu(); },
    botAct: net.stepBot,
    clearFx: net.clearFx,
    clearRealmNotice: net.clearRealmNotice,
    pickCapital: (id) => { net.act(['c', id]); },
    beginAttack: (id, catapult) => net.act(['a', id, catapult ? 1 : 0]),
    buildFortress: (id) => net.act(['b', id]),
    passTurn: () => { net.act(['p']); },
    playJoker: (kind) => net.act(['j', kind]),
    buyJoker: (kind) => net.act(['s', kind]),
    answerDuel: (choice, timeMs) => { net.act(['q', choice ?? -1, Math.round(timeMs)]); },
    closeDuel: net.closeDuel,
  };
}
