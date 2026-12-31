/** Günlük çevrimiçi maç hakkı (config/gameBalance.ts, QUOTA). Kapalıyken hiçbir istek atılmaz ve ekranda hiçbir şey görünmez. */
import { create } from 'zustand';
import { QUOTA } from '../config/gameBalance';
import { showRewarded } from '../ads';
import { backend } from '../services';
import type { MatchRights } from '../services/types';

interface Quota {
  rights: MatchRights | null; // null: kapalı ya da henüz bilinmiyor; o zaman oyuncu durdurulmaz, kararı sunucu verir
  owed: boolean; // reklam izlendi ama sunucuya ulaşılamadı: yeniden reklam istenmez
  busy: boolean;
  failed: boolean;
}
export const useQuota = create<Quota>()(() => ({ rights: null, owed: false, busy: false, failed: false }));

const keep = (r: MatchRights) => useQuota.setState({ rights: r.enabled ? r : null });

export async function readRights(): Promise<void> {
  if (!QUOTA.enabled) return;
  try { keep(await backend().rooms.rights()); } catch { /* bilinmiyor: ekranda gösterilmez */ }
}

/** Ek maç açar. Reklam yüklenemezse oyuncu mağdur olmaz, maç yine açılır; reklamı yarıda kapatana açılmaz. */
export async function openExtra(): Promise<void> {
  if (!QUOTA.enabled || useQuota.getState().busy) return;
  useQuota.setState({ busy: true, failed: false });
  try {
    if (!useQuota.getState().owed && (await showRewarded()) === 'closed') return;
    useQuota.setState({ owed: true });
    keep(await backend().rooms.extra());
    useQuota.setState({ owed: false });
  } catch { useQuota.setState({ failed: true }); } finally { useQuota.setState({ busy: false }); }
}
