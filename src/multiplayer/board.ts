/**
 * Harita ekranının gördüğü tek yüz: bota karşı maçta yerel mağazayı, arkadaş maçında
 * ağ mağazasını aynı biçimde sunar. Ekranlar hangisinde olduklarını bilmek zorunda değildir.
 */
import type { DuelJoker, DuelState, FxEvent, GameState, JokerKind, Lang, Tactic, Watch } from '../types';
import { useGame } from '../store/useGame';
import { useNet } from './net';
import type { Match } from './match';
import { watchStep } from '../utils/turn';

export interface Board {
  lang: Lang;
  online: boolean;
  link: 'open' | 'lost';
  game: GameState | null;
  duel: DuelState | null;
  watch: Watch | null; // rakibin sorusu; doğru şık ve seçimi içermez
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
  retreat: () => boolean;
  endWatch: () => void;
  closeDuel: (tactic?: Tactic) => void;
}

/** Ağdaki düelloyu "benim gözümden" düz bir düelloya çevirir. */
export function duelFor(match: Match, shown: DuelState | null, myId: string, myChoice: number | null = null): DuelState | null {
  const duel = shown ?? match.duel ?? (match.pending?.attackerId === myId ? match.pending : null);
  const mine = duel?.sides?.[myId];
  if (!duel || !mine) return null;
  const rival = duel.attackerId === myId ? duel.defenderId : duel.attackerId;
  const theirs = rival ? duel.sides![rival] : undefined;
  return {
    ...duel,
    seconds: mine.seconds, removed: mine.removed, used: mine.used,
    // Doğruysa şık bellidir; yanlışta yalnızca bu telefonun hatırladığı seçim gösterilir (null: süre doldu)
    choice: !mine.answer ? undefined : mine.answer.correct ? duel.question.correctIndex : myChoice,
    waiting: !!mine.answer && !duel.result,
    botId: theirs ? rival : duel.botId,
    botResult: theirs ? theirs.answer : duel.botResult,
  };
}

/** Başka bir insanın şu an cevapladığı soru. */
function liveWatch({ duel }: Match, myId: string): Watch | null {
  if (!duel || duel.sides?.[myId]) return null;
  return { id: 0, attackerId: duel.attackerId, regionId: duel.regionId, fromId: duel.fromId, steps: [watchStep(duel, 0, null)] };
}

export function useBoard(): Board {
  const local = useGame();
  const net = useNet();
  const { match, seat, shown } = net;
  if (!match) return { ...local, game: local.watch?.before ?? local.game, duel: local.watch ? null : local.duel, online: false, link: 'open', myId: 'p0' };
  const myId = `p${seat}`;
  return {
    lang: local.lang,
    online: true,
    link: net.link,
    // Kendi sonucumu kapatmadan başkasının sorusu başlamaz; o bitmeden de yeni düello açılmaz
    game: net.watch?.before ?? (match.game.exam && match.game.phase === 'ended' ? { ...match.game, report: match.reports[seat] } : match.game),
    duel: net.watch && !shown ? null : duelFor(match, shown, myId, net.myChoice),
    watch: shown ? null : net.watch ?? liveWatch(match, myId),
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
    answerDuel: net.answer,
    retreat: () => net.act(['r']),
    endWatch: net.endWatch,
    closeDuel: net.closeDuel,
  };
}
