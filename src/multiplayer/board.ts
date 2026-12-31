/**
 * Harita ekranının gördüğü tek yüz: bota karşı maçta yerel mağazayı, arkadaş maçında
 * ağ mağazasını aynı biçimde sunar. Ekranlar hangisinde olduklarını bilmek zorunda değildir.
 */
import type { DuelJoker, DuelState, Field, FxEvent, GameState, JokerKind, Lang, Order, Scene, Tactic, Watch } from '../types';
import { useShallow } from 'zustand/react/shallow';
import { useGamePick } from '../store/useGame';
import { canOrder, duelOf, liveWatch, viewDuel } from '../utils/round';
import { askedKey, takeovers } from './match';
import { useNet } from './net';
import { TAKEOVER } from '../config/gameBalance';

export interface Board {
  lang: Lang;
  online: boolean;
  link: 'open' | 'lost';
  game: GameState | null;
  duel: DuelState | null;
  scene: Scene | null; // ekranda oynayan olay; bitince nextScene
  watch: Watch | null; // rakibin sorusu; doğru şık ve seçimi içermez
  planning: boolean; // benden emir bekleniyor
  ready: Set<string>; // bu tur emrini veren insanlar
  late: boolean; // arkadaş maçında beni bekliyorlar: süre işler
  stand: 'back' | 'over' | null; // yerime bot oynuyor; back: dokununca dönerim, over: dönüş hakkım bitti
  gated: boolean; // sorum hazır ama öteki telefon henüz değil: ikisinde birden açılacak
  arrive: () => void;
  timeUp: () => void;
  wake: () => void;
  fx: FxEvent | null;
  realmNotice: { playerId: string; realmId: string } | null;
  myId: string; // bu telefondaki oyuncu
  goMenu: () => void;
  clearFx: () => void;
  clearRealmNotice: () => void;
  /** rivalsToo yalnızca bota karşı: rakiplerin başkentini de ben seçerim. */
  pickCapital: (regionId: string, rivalsToo?: boolean) => void;
  settleOthers: () => void;
  order: (o: Order) => boolean;
  pickField: (field: Field | null) => boolean;
  playJoker: (kind: DuelJoker) => boolean;
  buyJoker: (kind: JokerKind) => boolean;
  answerDuel: (choice: number | null, timeMs: number) => void;
  retreat: () => boolean;
  nextScene: () => void;
  closeDuel: (tactic?: Tactic) => void;
}

const NONE = new Set<string>();

/** Canlı durum ve sıradaki sahneden ekranda görüneni seçer: sahne bitmeden canlı duruma geçilmez. */
function stage(live: GameState | null, duels: DuelState[], scene: Scene | null, me: string, myChoice: number | null): Pick<Board, 'game' | 'duel' | 'scene' | 'watch' | 'planning' | 'ready' | 'late'> {
  const game = scene?.before ?? live;
  const mine = duelOf({ duels }, me);
  const other = duels.find((d) => !d.result) ?? null;
  const planning = !!live && !scene && canOrder(live, me);
  return {
    game, scene, planning,
    duel: scene ? (scene.kind === 'result' ? viewDuel(scene.duel!, me, myChoice) : null) : viewDuel(mine, me, myChoice, duels),
    watch: scene ? (scene.kind === 'watch' ? { ...scene.watch!, id: scene.id } : null) : !mine && other ? liveWatch(other) : null,
    ready: live?.phase === 'play' && !scene ? new Set(Object.keys(live.orders)) : NONE,
    late: planning && Object.keys(live!.orders).length > 0,
  };
}

export function useBoard(): Board {
  const local = useGamePick(
    'lang', 'game', 'duel', 'scenes', 'fx', 'realmNotice', 'goMenu', 'clearFx', 'clearRealmNotice', 'pickCapital', 'settleOthers', 'order',
    'pickField', 'playJoker', 'buyJoker', 'answerDuel', 'retreat', 'nextScene', 'closeDuel',
  );
  const net = useNet(useShallow((s) => ({
    match: s.match, seat: s.seat, scenes: s.scenes, myChoice: s.myChoice, link: s.link, fx: s.fx, realmNotice: s.realmNotice, timeUp: s.timeUp, wake: s.wake, leave: s.leave,
    suspend: s.suspend, nextScene: s.nextScene, clearFx: s.clearFx, clearRealmNotice: s.clearRealmNotice, act: s.act, answer: s.answer, closeDuel: s.closeDuel, opened: s.opened, arrive: s.arrive, queued: s.queued,
  })));
  const { match, seat } = net;
  if (!match) return { ...local, ...stage(local.game, local.duel ? [local.duel] : [], local.scenes[0] ?? null, 'p0', null), online: false, link: 'open', myId: 'p0', stand: null, gated: false, arrive: () => {}, timeUp: () => {}, wake: () => {} };
  const myId = `p${seat}`;
  const live = match.game.exam && match.game.phase === 'ended' ? { ...match.game, report: match.reports[seat] } : match.game;
  const now = stage(live, match.duels, net.scenes[0] ?? null, myId, net.myChoice);
  // Bağlantı yokken verilen cevap da verilmiş sayılır: gönderilmeyi bekler
  if (net.queued && now.duel && !now.scene && !now.duel.result && net.queued.key === askedKey(match)) now.duel = { ...now.duel, waiting: true, choice: net.queued.choice };
  const picking = !now.scene && live.phase === 'pickCapital' && live.currentPlayer === seat;
  return {
    ...now,
    late: now.late || picking,
    stand: live.phase === 'ended' || !live.players[seat].isBot ? null : takeovers(match, seat) < TAKEOVER.max ? 'back' : 'over',
    gated: !now.scene && !!now.duel && !now.duel.result && !now.duel.pick && !now.duel.waiting && net.opened !== askedKey(match),
    arrive: net.arrive,
    timeUp: net.timeUp,
    wake: net.wake,
    lang: local.lang,
    online: true,
    link: net.link,
    fx: net.fx,
    realmNotice: net.realmNotice,
    myId,
    goMenu: () => { if (match.game.phase === 'ended') net.leave(); else net.suspend(); local.goMenu(); },
    nextScene: net.nextScene,
    clearFx: net.clearFx,
    clearRealmNotice: net.clearRealmNotice,
    pickCapital: (id) => { net.act(['c', id]); },
    settleOthers: () => {},
    order: (o) => net.act(o.type === 'attack' ? ['a', o.regionId, o.catapult ? 1 : 0] : o.type === 'build' ? ['b', o.regionId] : ['p']),
    pickField: (field) => net.act(['f', field ?? '']),
    playJoker: (kind) => net.act(['j', kind]),
    buyJoker: (kind) => net.act(['s', kind]),
    answerDuel: net.answer,
    retreat: () => net.act(['r']),
    closeDuel: net.closeDuel,
  };
}
