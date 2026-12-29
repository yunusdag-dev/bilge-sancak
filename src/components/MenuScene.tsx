/**
 * Giriş ekranının arkası: komutanların masası. Her telefonda resmin kendisi, üstünde kıpırdayan hâli (map3d/hall.ts).
 * Canlı sahne yalnızca haritada üç boyutu onaylamış telefonda açılır; açılırken uygulama kapanırsa bir daha denenmez.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useMapSettings, webglWorks } from '../map3d/settings';
import type { Hall } from '../map3d/hall';

const KEY = `bilge-sancak-menu-${__APP_VERSION__}`;
const flag = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* depolama kapalı */ } },
};
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Bu açılışta akıcı çizilemedi: menüye her dönüşte yeniden denenmez */
let tooSlow = false;

/** `hold`: açılış filmi ya da tam ekran kart varken sahne çizilmez. */
export function MenuScene({ hold, paused, api }: { hold: boolean; paused: boolean; api: RefObject<Hall | null> }) {
  const { mode, perf } = useMapSettings();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(() => flag.get() === 'trying');
  const [slow, setSlow] = useState(tooSlow);
  const [shown, setShown] = useState(false);
  const live = mode === 'on' && !perf && !failed && !slow && !hold && !calm() && webglWorks();
  const stop = useRef(paused);
  stop.current = paused;

  useEffect(() => {
    const el = canvas.current;
    if (!live || !el) return;
    const gone = new AbortController();
    let settle = 0;
    flag.set('trying');
    const quit = (e: unknown) => { if (!gone.signal.aborted) { console.warn('Giriş sahnesi açılamadı', e); setFailed(true); } };
    const onLost = (e: Event) => { e.preventDefault(); quit('ekran kartı bağlantısı koptu'); };
    const onSize = () => api.current?.resize();
    const onHide = () => api.current?.run(!document.hidden && !stop.current);
    // Telefonu eğince sahne hafifçe kayar; ölçüm cihazdan çıkmaz
    let level: number | null = null;
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      level ??= e.beta;
      level += (e.beta - level) * 0.01;
      api.current?.look(Math.max(-1, Math.min(1, e.gamma / 28)), Math.max(-1, Math.min(1, (e.beta - level) / 24)));
    };
    void import('../map3d/hall').then((m) => m.openHall(el, gone.signal, () => { tooSlow = true; setSlow(true); })).then((table) => {
      if (!table) return;
      if (gone.signal.aborted) return table.dispose();
      api.current = table;
      el.addEventListener('webglcontextlost', onLost);
      window.addEventListener('resize', onSize);
      window.addEventListener('deviceorientation', onTilt);
      document.addEventListener('visibilitychange', onHide);
      onHide();
      setShown(true);
      settle = window.setTimeout(() => flag.set(null), 2500);
    }).catch(quit);
    return () => {
      gone.abort();
      clearTimeout(settle);
      flag.set(null);
      el.removeEventListener('webglcontextlost', onLost);
      window.removeEventListener('resize', onSize);
      window.removeEventListener('deviceorientation', onTilt);
      document.removeEventListener('visibilitychange', onHide);
      api.current?.dispose();
      api.current = null;
      setShown(false);
    };
  }, [live, api]);
  useEffect(() => { api.current?.run(!paused && !document.hidden); }, [paused, api]);

  return (
    <div className="table-bg" aria-hidden>
      <div className={`hall ${live ? '' : 'still'}`}>{live && <canvas ref={canvas} className={shown ? 'on' : ''} />}</div>
    </div>
  );
}
