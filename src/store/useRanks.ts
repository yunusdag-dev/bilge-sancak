/** Puan tablosu ve haftalık ödüller. Yalnızca çevrimiçi oynamış oyuncu için, menüdeyken ya da tablo açıkken istek atar. */
import { create } from 'zustand';
import { backend } from '../services';
import { RoomError, type BoardScope, type BoardView, type WeeklyReward } from '../services/types';
import { useGame } from './useGame';

const FRESH_MS = 30_000;

interface Ranks {
  boards: Partial<Record<BoardScope, { view: BoardView; at: number }>>;
  busy: boolean;
  error: 'offline' | 'rateLimited' | null;
  rewards: WeeklyReward[]; // henüz açılmamış sandıklar
  load(scope: BoardScope, force?: boolean): Promise<void>;
  setListed(on: boolean): Promise<void>;
  report(tag: string): Promise<boolean>;
  checkRewards(): Promise<void>;
  openChest(): void;
  reset(): void; // hesap değişti: öncekinin tablosu ve ödülleri görünmesin
}

let checked = false;

export const useRanks = create<Ranks>()((set, get) => ({
  boards: {}, busy: false, error: null, rewards: [],

  async load(scope, force = false) {
    const old = get().boards[scope];
    if (get().busy || (!force && old && Date.now() - old.at < FRESH_MS)) return;
    set({ busy: true, error: null });
    try {
      const view = await backend().ranks.board(scope);
      set({ boards: { ...get().boards, [scope]: { view, at: Date.now() } } });
    } catch (e) {
      set({ error: e instanceof RoomError && e.reason === 'rateLimited' ? 'rateLimited' : 'offline' });
    }
    set({ busy: false });
  },

  async setListed(listed) {
    try {
      await backend().ranks.setListed(listed);
      const boards = { ...get().boards };
      for (const k of Object.keys(boards) as BoardScope[]) boards[k] = { ...boards[k]!, view: { ...boards[k]!.view, listed } };
      set({ boards });
    } catch { set({ error: 'offline' }); }
  },

  async report(tag) {
    try { await backend().ranks.report(tag); return true; } catch { return false; }
  },

  async checkRewards() {
    if (checked || !backend().ranks.joined() || !navigator.onLine) return;
    checked = true;
    try {
      const all = await backend().ranks.rewards();
      const taken = useGame.getState().openedChests;
      // Sandık bu telefonda açılmış ama sunucuya bildirilememiş olabilir: jokerler ikinci kez verilmez
      for (const r of all) if (taken.includes(r.week)) void backend().ranks.claim(r.week).catch(() => {});
      set({ rewards: all.filter((r) => !taken.includes(r.week)) });
    } catch { checked = false; }
  },

  reset() {
    checked = false;
    set({ boards: {}, error: null, rewards: [] });
  },

  openChest() {
    const [first, ...rest] = get().rewards;
    if (!first) return;
    useGame.getState().addChest(first.week, first.rank);
    set({ rewards: rest });
    void backend().ranks.claim(first.week).catch(() => {});
  },
}));
