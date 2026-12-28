/** 3D harita ile düz haritadan hangisinin gösterileceğine karar verir; 3D bozulursa oyun düz haritayla sürer. */
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { markTrying, setMapSettings, useMapSettings, webglWorks } from '../map3d/settings';
import { t } from '../utils/i18n';
import { sfx } from '../utils/sound';
import { MapCanvas, type MapProps } from './MapCanvas';

const Map3DCanvas = lazy(() => import('./Map3DCanvas'));

/** Haritayı üç boyutlu kullanan oyuncuda ağır hesaplar açılış filmi sırasında yapılır. */
export function warmMap() {
  const { mode, perf } = useMapSettings.getState();
  if (mode === 'on' && !perf && webglWorks()) void import('../map3d/warm').then((m) => m.warm()).catch((e) => console.warn('Harita önceden hazırlanamadı', e));
}

class Guard extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('3D harita açılamadı', e); this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function GameMap(props: MapProps) {
  const { mode, perf, follow: wanted } = useMapSettings();
  const follow = wanted && props.follow !== false;
  const [failed, setFailed] = useState(false);
  const flat = mode === 'off' || failed || !webglWorks();
  useEffect(() => { if (!flat) markTrying(); }, [flat]);
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    setNotice(failed);
    const id = setTimeout(() => setNotice(false), 7000);
    return () => clearTimeout(id);
  }, [failed]);
  // Ayarlardan yeniden açılırsa bir şans daha
  useEffect(() => { if (mode === 'off') setFailed(false); }, [mode]);

  if (flat) {
    return (
      <>
        <MapCanvas {...props} focusId={follow && props.fx?.kind === 'march' ? props.fx.regionId : props.focusId} />
        {notice && <div role="status" className="pointer-events-none absolute inset-x-6 bottom-3 mr-10 rounded-lg bg-black/75 px-3 py-2 text-center text-xs text-amber-100">{t(props.lang, 'map3dFailed')}</div>}
      </>
    );
  }
  const answer = (ok: boolean) => { sfx.click(); setMapSettings({ mode: ok ? 'on' : 'off' }); };
  return (
    <Guard onFail={() => setFailed(true)}>
      <Suspense fallback={<div className="sea h-full w-full" />}>
        <Map3DCanvas {...props} follow={follow} perf={perf} onFail={() => setFailed(true)} />
      </Suspense>
      {mode === 'new' && (props.myTurn || props.game.phase === 'pickCapital') && (
        <div role="dialog" aria-label={t(props.lang, 'map3dAsk')} className="parchment absolute inset-x-3 bottom-14 mx-auto max-w-sm rounded-xl border-2 border-amber-900 p-3 text-center shadow-2xl">
          <p className="mb-2 text-sm font-bold">{t(props.lang, 'map3dAsk')}</p>
          <div className="flex gap-2 text-sm font-bold">
            <button onClick={() => answer(true)} className="flex-1 rounded-lg bg-emerald-800 py-2.5 text-white active:scale-95">{t(props.lang, 'map3dYes')}</button>
            <button onClick={() => answer(false)} className="flex-1 rounded-lg bg-stone-600 py-2.5 text-white active:scale-95">{t(props.lang, 'map3dNo')}</button>
          </div>
        </div>
      )}
    </Guard>
  );
}
