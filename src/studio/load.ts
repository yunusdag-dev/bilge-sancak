/**
 * Açılıştaki "yükleniyor" ekranının işleri. Oyun büyüdükçe açılışta hazırlanacak her yeni şey JOBS listesine bir satır eklenir;
 * yüzde kendiliğinden ona göre hesaplanır. Bozulan ya da uzayan bir iş oyunu bekletmez, sıradakine geçilir.
 */
import { useGame } from '../store/useGame';
import { useMapSettings, webglWorks } from '../map3d/settings';
import { loadPack } from '../questions/pack';
import { getAudioContext } from '../utils/sound';
import { samplesReady } from '../utils/samples';
import { finishSynth } from '../utils/synth';

export interface Job {
  /** Çubuktaki payı: işin ne kadar sürdüğüyle orantılı */
  weight: number;
  run: (tick: (done: number) => void) => Promise<unknown> | void;
}

const BASE = import.meta.env.BASE_URL;
const fetched = (file: string) => fetch(BASE + file).then((r) => r.arrayBuffer());
/** Haritayı üç boyutlu görecek oyuncu mu? Düz haritada bu dosyalara gerek yok. */
const in3d = () => { const { mode, perf } = useMapSettings.getState(); return mode === 'on' && !perf && webglWorks(); };

const JOBS: Job[] = [
  { weight: 1, run: () => document.fonts?.ready },
  { weight: 1, run: loadPack },
  { weight: 2, run: () => { if (in3d()) return Promise.all([...['menu/salon.webp', 'menu/salon-harita.webp'].map(fetched), import('../map3d/Cards').then((m) => m.loadSheet())]); } },
  { weight: 5, run: (tick) => { if (in3d()) return import('../map3d/warm').then((m) => m.warm(tick)); } },
  { weight: 2, run: () => { const s = useGame.getState(); const c = s.soundOn || s.musicOn ? getAudioContext() : null; if (c) return Promise.all([samplesReady(), finishSynth(c)]); } },
];

/** İşleri sırayla yapar; `onPart` 0-1 arası ilerlemeyi bildirir ve hiç geriye gitmez. */
export async function runJobs(jobs: Job[], onPart: (part: number) => void, patience = 6000) {
  const total = jobs.reduce((n, j) => n + j.weight, 0);
  let before = 0;
  let best = 0;
  const say = (v: number) => { if (v > best) onPart(best = Math.min(1, v)); };
  for (const job of jobs) {
    let late = 0;
    let open = true;
    const tick = (done: number) => { if (open) say((before + job.weight * Math.min(1, done)) / total); };
    try {
      await Promise.race([job.run(tick), new Promise((r) => { late = setTimeout(r, patience) as unknown as number; })]);
    } catch (e) { console.warn('Açılışta bir parça hazırlanamadı', e); }
    clearTimeout(late);
    open = false;
    before += job.weight;
    say(before / total);
  }
}

export const loadGame = (onPart: (part: number) => void) => runJobs(JOBS, onPart);
