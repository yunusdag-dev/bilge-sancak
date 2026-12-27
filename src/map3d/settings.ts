/**
 * Harita görünümü tercihi; oyun kaydından ayrı, yalnızca bu cihazda.
 * İlk 3D açılışta oyuncuya "düzgün görünüyor mu?" diye sorulur. Cevap gelmeden uygulama kapanırsa
 * (ekran beyaz kaldıysa soru da görünmez) sonraki açılışta kendiliğinden düz harita gelir.
 */
import { create } from 'zustand';

const KEY = 'bilge-sancak-harita';
export type MapMode = 'new' | 'on' | 'off';
export interface MapSettings { mode: MapMode; perf: boolean; follow: boolean } // follow: kamera rakip seferlerini de izler

export function parseSettings(raw: string | null): MapSettings {
  try {
    const v = JSON.parse(raw ?? 'null') as { mode?: string; perf?: unknown; follow?: unknown } | null;
    const mode = v?.mode === 'on' ? 'on' : v?.mode === 'off' || v?.mode === 'trying' ? 'off' : 'new';
    return { mode, perf: v?.perf === true, follow: v?.follow !== false };
  } catch { return { mode: 'new', perf: false, follow: true }; }
}

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const write = (v: { mode: string; perf: boolean; follow: boolean }) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* depolama kapalı */ } };

export const useMapSettings = create<MapSettings>()(() => parseSettings(read()));
export function setMapSettings(p: Partial<MapSettings>) {
  useMapSettings.setState(p);
  const { mode, perf, follow } = useMapSettings.getState();
  write({ mode, perf, follow });
}
/** 3D harita ilk kez açılırken çağrılır; oyuncu onaylayınca setMapSettings({ mode: 'on' }) bunu siler. */
export function markTrying() {
  const { mode, perf, follow } = useMapSettings.getState();
  if (mode === 'new') write({ mode: 'trying', perf, follow });
}

/** Telefon ekran kartını geri aldı: harita yeniden mi kurulsun, düz haritaya mı geçilsin? Bir dakikada üçüncü kayıpta ısrar edilmez. */
export function afterLoss(losses: number[], now: number): 'restart' | 'flat' {
  return losses.filter((t) => now - t < 60_000).length < 2 ? 'restart' : 'flat';
}

let supported: boolean | null = null;
export function webglWorks(): boolean {
  if (supported !== null) return supported;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    supported = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { supported = false; }
  return supported;
}
