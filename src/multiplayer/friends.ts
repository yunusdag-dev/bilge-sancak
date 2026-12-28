/**
 * Arkadaşlar: kullanıcı adı, istekler, çevrimiçi bilgisi ve odaya davet.
 * Tek bir kısa sorgu hem "uygulamam açık" der hem listeyi getirir; canlı kanal (Realtime) kotasını harcamaz.
 * Kullanıcı adı almamış oyuncu için arka planda hiçbir istek atılmaz.
 */
import { create } from 'zustand';
import { backend } from '../services';
import { RoomError, type Friend, type FriendsView, type RoomFailure } from '../services/types';
import { BANNERS } from '../data/banners';
import { informed, usePrivacy } from '../legal/privacy';
import { useGame } from '../store/useGame';
import { readMe, saveMe, useInvite } from './invite';
import { useNet } from './net';

const NAMED = 'bilge-sancak-arkadas'; // bu telefonda kullanıcı adı alındı mı?
/** Yoklama aralığı (sn): panel açıkken sık, bota karşı maçta seyrek. Sunucu 75 saniye sessiz kalanı çevrimdışı sayar. */
const EVERY = { panel: 10, menu: 20, game: 25 };
const HANDLE = /^[a-z][a-z0-9_]{2,15}$/;

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
/** Yazılanı kullanıcı adına çevirir: "Yunus Dağ" -> "yunus_dag". Baştaki @ yok sayılır. */
export const toHandle = (raw: string) =>
  raw.trimStart().replace(/^@/, '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => TR[c]).replace(/[\s.-]+/g, '_').replace(/[^a-z0-9_]/g, '').slice(0, 16);
export const validHandle = (h: string) => HANDLE.test(h);

const ORDER: Record<Friend['status'], number> = { online: 0, game: 1, off: 2 };
export const byStatus = (list: Friend[]) => [...list].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.handle < b.handle ? -1 : 1));

export interface Invitation { code: string; handle: string; banner: string }

interface FriendStore {
  view: FriendsView | null;
  busy: boolean;
  error: RoomFailure | null;
  note: 'sent' | 'friends' | null; // son eklemenin sonucu
  called: Record<string, true>; // şu anki odaya çağırdıklarım
  refresh(): Promise<void>;
  setHandle(handle: string): Promise<boolean>;
  add(handle: string): Promise<boolean>;
  remove(handle: string, block?: boolean): Promise<void>;
  setVisible(on: boolean): Promise<void>;
  /** Arkadaşı bulunduğum odaya çağırır; odada değilsem davetli oda kurar. */
  call(handle: string): Promise<void>;
  accept(invite: Invitation): void;
  dismiss(invite: Invitation): void;
}

const NOBODY: FriendsView = { handle: null, visible: true, friends: [], incoming: [], outgoing: [], invites: [] };
let last = 0;
let running: Promise<void> | null = null;
const closed = new Set<string>(); // kapatılan davetler, sunucu yanıtı gecikse de yeniden belirmesin

export const useFriends = create<FriendStore>()((set, get) => {
  /** Bir işlemi yürütür; hata olursa ekranda gösterilecek nedeni yazar. */
  const run = async (fn: () => Promise<void>): Promise<boolean> => {
    if (get().busy) return false;
    set({ busy: true, error: null, note: null });
    try {
      await fn();
      set({ busy: false });
      return true;
    } catch (e) {
      set({ busy: false, error: e instanceof RoomError ? e.reason : 'offline' });
      return false;
    }
  };
  const load = async () => {
    last = Date.now();
    // Paneli açıp bakmak hesap açmaz; misafir hesabı ancak kullanıcı adı alınırken açılır
    const view = backend().friends.joined() ? await backend().friends.view() : NOBODY;
    if (view.handle) localStorage.setItem(NAMED, '1');
    else localStorage.removeItem(NAMED);
    set({ view: { ...view, invites: view.invites.filter((i) => !closed.has(i.code + i.handle)) } });
  };

  return {
    view: null, busy: false, error: null, note: null, called: {},
    refresh() {
      return (running ??= load().catch(() => { /* bir sonraki yoklamada yeniden */ }).finally(() => { running = null; }));
    },
    setHandle: (handle) => run(async () => {
      const taken = await backend().friends.setHandle(handle);
      const me = readMe();
      if (!me?.name) saveMe({ name: taken, banner: me?.banner ?? BANNERS[0].id }); // davete dokununca ad sorulmadan odaya girilsin
      await load();
    }),
    add: (handle) => run(async () => {
      const note = await backend().friends.add(handle);
      await load();
      set({ note });
      setTimeout(() => set({ note: null }), 4000);
    }),
    remove: async (handle, block = false) => { await run(async () => { await backend().friends.remove(handle, block); await load(); }); },
    setVisible: async (on) => { await run(async () => { await backend().friends.setVisible(on); await load(); }); },
    call: async (handle) => {
      await run(async () => {
        const net = useNet.getState();
        if (!net.room) {
          const from = useGame.getState().screen;
          const me = readMe();
          await net.create({ name: me?.name || get().view?.handle || 'Oyuncu', banner: me?.banner ?? BANNERS[0].id }, false);
          // Beklerken başka ekrana geçtiyse onu zorla odaya sokma
          if (useGame.getState().screen !== from) return useNet.getState().leave();
        }
        const { room, error } = useNet.getState();
        if (!room) throw new RoomError(error && error !== 'closed' && error !== 'idle' ? error : 'offline');
        useGame.getState().openLobby(); // davet gitmese de oda açık: oyuncu odasını görsün
        await backend().friends.invite(room.id, handle);
        set({ called: { ...get().called, [`${room.id}:${handle}`]: true } });
      });
    },
    accept(invite) {
      get().dismiss(invite);
      const net = useNet.getState();
      if (net.match || net.room?.code === invite.code) return;
      if (net.room) net.leave();
      useInvite.setState({ code: invite.code });
      useGame.getState().openLobby();
    },
    dismiss(invite) {
      closed.add(invite.code + invite.handle);
      const view = get().view;
      if (view) set({ view: { ...view, invites: view.invites.filter((i) => i.code !== invite.code) } });
      // Silindikten sonra aynı kişi aynı odaya yeniden çağırabilir
      void backend().friends.dropInvite(invite.code).then(() => { setTimeout(() => closed.delete(invite.code + invite.handle), 5000); }, () => {});
    },
  };
});

/** Şu an yoklama yapılmalı mı? */
function due(now: number): boolean {
  if (document.hidden || !informed(usePrivacy.getState()) || !backend().friends.joined()) return false;
  if (useNet.getState().match) return false; // çok oyunculu maçta sunucu "maçta" bilgisini odadan bilir
  const screen = useGame.getState().screen;
  if (screen === 'friends') return now - last >= EVERY.panel * 1000;
  if (!localStorage.getItem(NAMED)) return false;
  return now - last >= (screen === 'game' ? EVERY.game : EVERY.menu) * 1000;
}

export function initFriends(): () => void {
  const tick = () => { if (due(Date.now())) void useFriends.getState().refresh(); };
  const wake = () => { if (!document.hidden) { last = 0; tick(); } }; // uygulamaya dönünce davet hemen görünsün
  tick();
  const timer = setInterval(tick, 2000);
  document.addEventListener('visibilitychange', wake);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', wake); };
}
