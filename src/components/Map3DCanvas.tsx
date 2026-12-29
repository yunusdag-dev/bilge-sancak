/** 3D harita ekranı. Düz haritayla (MapCanvas) aynı özellikleri alır; hangisinin açılacağına GameMap karar verir. */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';
import { Crown, LocateFixed, Minus, Plus } from 'lucide-react';
import { REGIONS } from '../data/regions';
import { GREAT_CITIES } from '../data/realms';
import { getBanner } from '../data/banners';
import { inPlay } from '../utils/engine';
import { t } from '../utils/i18n';
import type { MapProps } from './MapCanvas';
import type { GameState, Lang } from '../types';
import { afterLoss } from '../map3d/settings';
import { mapTheme } from '../themes/mapThemes';
import { useGame } from '../store/useGame';
import { Battle, Rehearsal, Route } from '../map3d/Battle';
import { regionAt } from '../map3d/geometry';
import { FOV, Rig, type MapApi } from '../map3d/Rig';
import { releaseWith } from '../map3d/release';
import { Scene } from '../map3d/Scene';
import { Tide, Veil } from '../map3d/Water';
import { standing } from '../map3d/mood';
import { Weather } from '../map3d/Weather';
import { lowerMap, mapStep, SHARPNESS } from '../map3d/quality';
import { sameMap } from '../map3d/steady';

/** Alt panel bu kadar büyüse de tuval küçülmez, panelin altında kalır: her boy değişimi bütün görüntü katmanının belleğini yeniden ayırıp takılma yapıyordu. */
const SLACK = 100;
/** Tuvalin boyu: gerekince büyür, küçük oynamalarda yerinde kalır. */
function useSteadyHeight(ref: React.RefObject<HTMLElement | null>): number | undefined {
  const [height, setHeight] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current!;
    let [w, h] = [0, 0];
    const fit = () => {
      const [nw, nh] = [el.clientWidth, el.clientHeight];
      if (nw === w && nh <= h && nh > h - SLACK) return;
      [w, h] = [nw, nh];
      setHeight(nh);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return height;
}

/** Mürekkep yazının altındaki açık kâğıt: ağaçların üstünde de okunur. */
const INK_HALO = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => `${x}px ${y}px 1px #ecd8ab`).join(', ') + ', 0 0 4px #ecd8ab, 0 0 7px #e4cc98';

/** Harita çizilene kadar görünen zemin: mum ışığındaki boş kâğıt. */
const PAPER_WAIT = 'radial-gradient(120% 90% at 40% 45%, #b89f76 0%, #8d744f 48%, #3b2717 100%)';

const Marks = memo(function Marks({ ink, game, lang, selectedId, highlight, labels, shown }: {
  shown: boolean; ink: boolean;
  game: GameState; lang: Lang; selectedId: string | null; highlight: string[]; labels: React.RefObject<(HTMLDivElement | null)[]>;
}) {
  const hl = new Set(highlight);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700" style={{ opacity: shown ? 1 : 0 }}>
      {REGIONS.map((r, i) => {
        const s = game.regions[r.id];
        const owner = game.players.find((p) => p.id === s.owner);
        const b = owner ? getBanner(owner.bannerId) : null;
        const badge = s.shields > 1;
        const name = r.name[lang];
        return (
          <div key={r.id} ref={(el) => { labels.current[i] = el; }} data-rid={r.id} data-hl={hl.has(r.id) ? 1 : undefined}
            data-w={name.length * (ink ? 8.4 : 6.6) + 8} data-h={badge || s.breach ? 36 : 17}
            className="absolute left-0 top-0 h-0 w-0" style={{ visibility: 'hidden' }}>
            <div className="absolute left-0 top-0 flex w-max -translate-x-1/2 flex-col items-center gap-0.5">
              <span className={`flex items-center gap-0.5 font-bold leading-none ${ink ? 'font-display text-[12px] font-extrabold' : 'text-[11px]'}`}
                style={ink ? { color: selectedId === r.id ? '#7a1010' : '#1c0f07', textShadow: INK_HALO } : { color: selectedId === r.id ? '#ffe27a' : '#fff8e7', textShadow: '0 0 3px #160f09, 0 0 2px #160f09, 0 1px 2px #160f09' }}>
                {s.isCapital && <Crown size={12} fill={b?.accent ?? '#ffd24a'} color="#160f09" />}{name}
              </span>
              {(badge || s.breach) && (
                <span className="flex gap-1">
                  {badge && <b className="rounded-b-lg rounded-t border px-1.5 text-[11px] leading-4 text-white" style={{ background: b?.dark ?? '#3d3321', borderColor: b?.accent ?? '#e5d4a1' }}>{s.shields}</b>}
                  {s.breach && (
                    <svg width="16" height="16" viewBox="-8 -8 16 16"><circle r="7" fill="#7f1d1d" stroke="#ffd24a" strokeWidth="1.2" /><path d="M1,-5 L-2,-1 L2,1 L-1,5" fill="none" stroke="#fff" strokeWidth="1.6" /></svg>
                  )}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});

export default memo(function Map3DCanvas({ game: live, lang, selectedId, highlight, dimmed, routes, fx, focusId, myBannerId, follow, myTurn, paused, onSelect, perf: chosenPerf, onFail }: MapProps & { perf: boolean; onFail: () => void }) {
  // Haritada görünen bir şey değişmedikçe eski durum kullanılır: soru, altın ve joker sahneyi yeniden kurmaz
  const kept = useRef(live);
  if (!sameMap(kept.current, live)) kept.current = live;
  const game = kept.current;
  // Kamera oyuncunun savaşlarını hep izler; rakibin seferini ve sonucunu ise ayar açıksa
  const mine = !!fx && (fx.bannerId === myBannerId || fx.kind === 'defend');
  const trail = useRef('');
  if (fx?.kind === 'march') trail.current = fx.regionId;
  const rival = !!fx && !mine && !!follow && fx.regionId === trail.current;
  // Başkentler seçilirken kamera sıradaki devletin önerilen yerine gider, dikilen sancağı beklemez
  const followed = fx && game.phase !== 'pickCapital' && (mine || rival || (fx.regionId === focusId && fx.kind !== 'march')) ? fx : null;
  const theme = mapTheme(useGame((s) => s.activeTheme));
  const stage = useRef<HTMLDivElement>(null);
  const tall = useSteadyHeight(stage);
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<MapApi | null>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);

  const mood = useMemo(() => standing(live, myBannerId), [live, myBannerId]);

  const target = fx?.kind === 'march' ? fx.regionId : null; // rakibin hedefinin adı her zaman okunsun
  const priority = useCallback((id: string) => {
    const s = game.regions[id];
    if (!inPlay(game, id)) return Infinity; // yazısı hiç gösterilmez
    return id === selectedId || id === target ? 0 : s.isCapital ? 1 : s.breach || s.hasFortress ? 2 : GREAT_CITIES.has(id) ? 3 : 4;
  }, [game, selectedId, target, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Telefon ekran kartını geri alırsa harita baştan kurulur. Oyun ekrandayken olduysa yük fazladır: bu oturumda hafif görünümle sürer.
  // Uygulama arka plandayken olduysa dönünce aynı görünümle kurulur. Tekrarlarsa düz haritaya geçilir.
  const [rescue, setRescue] = useState({ round: 0, light: false, down: false });
  const perf = chosenPerf || rescue.light;
  // En keskin hâlden başlar; telefon yetişemezse basamak basamak sadeleşir
  const [step, setStep] = useState(mapStep);
  const dpr = perf ? 1 : Math.min(window.devicePixelRatio || 1, SHARPNESS[step]);
  // Harita açılırken bulutlar aralanır; şehir adları onların üstünde değil, ardından belirir
  const [veiled] = useState(() => !perf && !!theme.clouds && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [shown, setShown] = useState(!veiled);
  useEffect(() => { const id = setTimeout(() => setShown(true), 6000); return () => clearTimeout(id); }, []);
  const losses = useRef<number[]>([]);
  useEffect(() => {
    if (!rescue.down) return;
    let id = 0;
    const wake = () => { if (!document.hidden) { clearTimeout(id); id = window.setTimeout(() => setRescue((r) => ({ ...r, round: r.round + 1, down: false })), 700); } };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', wake); };
  }, [rescue.down]);
  const fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => {
    const el = box.current!;
    const lost = () => {
      if (!el.isConnected) return;
      const now = Date.now();
      const next = afterLoss(losses.current, now);
      console.warn('Ekran kartı bağlantısı koptu', next);
      if (next === 'flat') return fail.current();
      losses.current.push(now);
      setRescue((r) => ({ ...r, down: true, light: r.light || !document.hidden }));
    };
    el.addEventListener('webglcontextlost', lost, true);
    return () => el.removeEventListener('webglcontextlost', lost, true);
  }, []);

  // Dokunma: kısa ve kaymayan tek parmak bölge seçer; kaydırma ve yakınlaştırma MapControls'ta
  const press = useRef({ x: 0, y: 0, fingers: 0, moved: false });
  const down = (e: React.PointerEvent) => {
    const p = press.current;
    if (e.isPrimary) Object.assign(p, { x: e.clientX, y: e.clientY, fingers: 1, moved: false });
    else p.moved = true;
  };
  const movePointer = (e: React.PointerEvent) => {
    const p = press.current;
    if (e.isPrimary && Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 9) p.moved = true;
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    if (!e.isPrimary || !p.fingers) return;
    p.fingers = 0;
    if (p.moved) return;
    const at = api.current?.pick(e.clientX, e.clientY, box.current!.getBoundingClientRect());
    onSelect(at ? regionAt(at.x, at.y) : null);
  };

  const gl = useMemo(() => ({ alpha: false, antialias: perf, stencil: false, powerPreference: 'high-performance' as const }), [perf]);

  return (
    <div ref={stage} className="relative h-full w-full overflow-hidden" style={{ background: theme.paper ? PAPER_WAIT : theme.sea }}>
      <div ref={box} className="absolute inset-x-0 top-0 h-full touch-none" style={{ height: tall }} onPointerDown={down} onPointerMove={movePointer} onPointerUp={up} onPointerCancel={() => { press.current.fingers = 0; }}>
        {!rescue.down && <Canvas resize={{ debounce: 0 }} key={`${perf ? 'p' : 'k'}${rescue.round}`} flat frameloop="demand" dpr={dpr} onCreated={(s) => { releaseWith(s.gl); s.gl.debug.checkShaderErrors = import.meta.env.DEV; }} shadows={perf ? false : 'percentage'} gl={gl}
          camera={{ fov: FOV, near: 20, far: 9000, position: [0, 900, 600] }}>
          <Scene game={game} selectedId={selectedId} highlight={highlight} dimmed={dimmed} shadows={!perf} thin={step >= 2} theme={theme} />
          {routes.map((r) => <Route key={`${r.fromId}>${r.toId}`} {...r} />)}
          <Rehearsal />
          {fx && <Battle key={fx.id} fx={fx} perf={perf} paused={!!paused} />}
          <Rig focusId={focusId} fx={followed} rival={rival} rest={!!myTurn} theme={theme} api={api} labels={labels} priority={priority} />
          {!perf && <Tide paused={!!paused} busy={!!fx} lowest={step === SHARPNESS.length - 1 || dpr <= SHARPNESS[SHARPNESS.length - 1]} onSlow={(by) => setStep(lowerMap(by))} />}
          {veiled && !perf && rescue.round === 0 && <Veil theme={theme} onOpen={() => setShown(true)} />}
          {!perf && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={theme.bloom.power} luminanceThreshold={theme.bloom.threshold} />
              <Weather mood={mood} theme={theme} />
              <Vignette offset={theme.vignette.offset} darkness={theme.vignette.darkness} />
              <SMAA />
            </EffectComposer>
          )}
        </Canvas>}
      </div>
      {rescue.down && <div role="status" className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm font-bold text-amber-100">{t(lang, 'map3dRescue')}</div>}
      <Marks ink={theme.paper} shown={shown} game={game} lang={lang} selectedId={selectedId} highlight={highlight} labels={labels} />
      <div className="absolute bottom-3 right-3 flex flex-col gap-2">
        {[
          { icon: <Plus size={18} />, f: () => api.current?.zoom(1.4), l: '+' },
          { icon: <Minus size={18} />, f: () => api.current?.zoom(1 / 1.4), l: '-' },
          { icon: <LocateFixed size={18} />, f: () => api.current?.overview(), l: t(lang, 'recenter') },
        ].map((b) => (
          <button key={b.l} aria-label={b.l} onClick={b.f}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-200/40 bg-black/65 text-amber-100 shadow-lg active:scale-90">{b.icon}</button>
        ))}
      </div>
    </div>
  );
});
