import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Shield } from 'lucide-react';
import { getBanner } from '../data/banners';
import { DUEL_SCENE } from '../config/gameBalance';
import { haptic } from '../utils/native';
import { sfx } from '../utils/sound';
import { BannerBadge, flagSrc } from './Banner';
import './duelScene.css';

/**
 * Düello meydanı: soru kartının arkasında iki devletin askeri. Yalnızca görüntüdür, sonucu değiştirmez.
 * Tam ekran <canvas> KULLANMAZ (bkz. utils/effects.ts); her şey transform ve opacity ile oynar.
 * Resimlerin tuvali ortaktır: 1024×1088, ayak çizgisi 1010, ayakta duran asker 1000 piksel.
 */
export interface Act { key: string; kind: 'clash' | 'final' | 'leave'; win: boolean; text?: string; instant?: boolean }
export interface Side { bannerId: string | null; name: string; role: string }

type Pose = 'stand' | 'strike' | 'kneel';
const POSES: Pose[] = ['stand', 'strike', 'kneel'];
/** Sahipsiz bölgeyi gri zırhlı muhafız savunur. */
const art = (id: string | null, pose: Pose) => `/duel/${id ?? 'guard'}-${pose}.webp`;
const HIDDEN = 0.001; // sıfır olursa resim ilk göründüğü karede çözülür ve sahne takılır

export const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || typeof document.body.animate !== 'function';
export const sideways = () => !!window.matchMedia?.('(orientation: landscape) and (max-height: 560px) and (min-width: 560px)').matches;

/** Resimler ilk düellodan önce belleğe alınır. */
export function preloadDuel(ids: string[]) {
  for (const src of ['/duel/yard.webp', ...[...ids, null].flatMap((id) => POSES.map((p) => art(id, p)))]) new Image().src = src;
}

interface Box { w: number; h: number; wide: boolean }
const measure = (): Box => ({ w: window.innerWidth, h: window.innerHeight, wide: sideways() });

/** Askerin boyu, ayak çizgisi ve bekleme yeri. top: üst şeridin alt kenarı. */
function layout({ w, h, wide }: Box, top: number) {
  const floor = wide ? h * 0.95 : h * (h < 700 ? 0.33 : 0.4);
  const tall = wide ? h * 0.72 : Math.min(floor - top - 6, w * 0.8, 460);
  return { floor, tall, x: wide ? Math.max(w * 0.095, tall * 0.24) : w / 2 - Math.min(w * 0.3, tall * 0.85) };
}

function Flag({ id, w, still }: { id: string | null; w: number; still: boolean }) {
  const h = (w * 2) / 3;
  const n = still ? 1 : 9;
  return (
    <>
      <i className="duel-pole" />
      <span className="absolute left-[4px] top-[5px]" style={{ width: w, height: h }}>
        {Array.from({ length: n }, (_, i) => (
          <i key={i} className={still ? 'duel-cloth' : 'duel-cloth duel-wave'}
            style={{ left: (i * w) / n, width: w / n + 0.6, height: h, background: id ? `url(${flagSrc(id)}) ${(-i * w) / n}px 0 / ${w}px ${h}px` : '#6d655b', animationDelay: `${i * 0.13 - 3}s`, ['--w' as string]: `${(i / n) * h * 0.09}px` }} />
        ))}
      </span>
    </>
  );
}

export function DuelScene({ me, rival, others, place, act, skip, low, onTap }: { me: Side; rival: Side; others: string[]; place: string; act: Act | null; skip: boolean; low: boolean; onTap: () => void }) {
  const [box, setBox] = useState(measure);
  const [top, setTop] = useState(64);
  const bar = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [still] = useState(() => low || calm());
  useEffect(() => {
    const on = () => setBox(measure());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useLayoutEffect(() => { if (bar.current) setTop(bar.current.offsetTop + bar.current.offsetHeight); }, [box]);
  const { floor, tall, x } = useMemo(() => layout(box, top), [box, top]);
  const { w, h, wide } = box;

  const playing = useRef<Animation[]>([]);
  const timers = useRef<number[]>([]);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => {
    const root = stage.current;
    if (!act || !root || typeof root.animate !== 'function') return;
    const all = playing.current = [] as Animation[];
    const quiet = act.instant || calm();
    const el = (side: 0 | 1, part: string) => root.querySelector<HTMLElement>(`[data-side="${side}"] [data-part="${part}"]`)!;
    const total = act.kind === 'final' ? DUEL_SCENE.finalMs : act.kind === 'clash' ? DUEL_SCENE.clashMs : 900;
    const fill = act.kind === 'clash' ? 'none' : 'forwards';
    /** Kareler: [ms, değer, bu kareye giriş yumuşatması]. */
    const run = (node: Element | null, frames: [number, Keyframe][]) => {
      if (!node) return;
      const list = frames.map(([at, k]) => ({ ...k, offset: at / total }));
      if (list[0].offset) list.unshift({ ...list[0], offset: 0 });
      if (list[list.length - 1].offset < 1) list.push({ ...list[list.length - 1], offset: 1 });
      all.push(node.animate(list, { duration: total, fill }));
    };
    const poses = (side: 0 | 1, plan: [number, Pose][]) => POSES.forEach((p) => run(el(side, p), plan.map(([at, now]) => [at, { opacity: now === p ? 1 : HIDDEN, easing: 'steps(1,end)' }])));
    const move = (side: 0 | 1, plan: [number, number, string?][]) => run(el(side, 'move'), plan.map(([at, dx, easing]) => [at, { transform: `translateX(${side ? -dx : dx}px)`, easing: easing ?? 'cubic-bezier(.3,0,.3,1)' }]));
    const squash = (side: 0 | 1, at: number[], deep = 0.05) => run(el(side, 'body'), at.flatMap((t): [number, Keyframe][] => [[t, { transform: 'none' }], [t + 110, { transform: `scale(${1 + deep / 2},${1 - deep})` }], [t + 300, { transform: 'none' }]]));
    const later = (ms: number, fn: () => void) => { if (!quiet) timers.current.push(window.setTimeout(fn, ms)); };
    const won = act.win ? 0 : 1;
    const lost = act.win ? 1 : 0;
    const mid = w / 2 - x;
    const near = mid - tall * 0.43;

    if (act.kind === 'leave') {
      // win: rakip çekildi; değilse ben
      run(el(lost, 'turn'), [[0, { transform: 'scaleX(-1)' }]]);
      move(lost, [[0, 0, 'cubic-bezier(.5,0,.9,.6)'], [850, -(x + tall * 0.7)]]);
    }
    if (act.kind === 'clash') {
      for (const s of [0, 1] as const) { poses(s, [[0, 'strike'], [1230, 'stand']]); squash(s, [0, 1180]); }
      const out = 'cubic-bezier(.1,.7,.3,1)';
      move(won, [[0, 0, out], [270, near], [850, near], [1450, 0]]);
      move(lost, [[0, 0, out], [270, near, out], [460, near - tall * 0.15], [900, near - tall * 0.15], [1450, 0]]);
      later(230, () => { sfx.sword(); haptic('clash'); });
      later(270, () => sparks(root, w / 2, floor - tall * 0.72, tall, low ? 10 : 24));
    }
    if (act.kind === 'final') {
      const close = near + tall * 0.09;
      const rest = wide ? Math.max(0, w * 0.2 - x) : Math.max(0, tall * 0.42 - x); // diz çöken ekrandan taşmasın
      poses(won, [[0, 'strike'], [2150, 'stand']]);
      poses(lost, [[0, 'strike'], [1230, 'kneel']]);
      squash(won, [0, 2100]);
      squash(lost, [0, 1200], 0.09);
      move(won, [[0, 0, 'cubic-bezier(.2,.6,.3,1)'], [400, close], [800, close, 'cubic-bezier(.6,0,.9,.5)'], [940, close + tall * 0.3], [1600, close + tall * 0.3], [2200, 0]]);
      move(lost, [[0, 0, 'cubic-bezier(.2,.6,.3,1)'], [400, close], [940, close, 'cubic-bezier(.1,.7,.3,1)'], [1250, rest]]);
      run(el(lost, 'flag'), [[1400, { transform: 'rotate(0)', easing: 'cubic-bezier(.6,0,.9,.5)' }], [1950, { transform: `rotate(${lost ? 84 : -84}deg)`, easing: 'ease-out' }], [2050, { transform: `rotate(${lost ? 79 : -79}deg)` }], [2200, { transform: `rotate(${lost ? 83 : -83}deg)` }]]);
      const cam = (scale: number, dx = 0, dy = 0) => ({ transform: `translate(${dx}px,${(scale > 1 ? sink : 0) + dy}px) scale(${scale})` });
      run(root, [[0, { ...cam(1), easing: 'cubic-bezier(.4,0,.3,1)' }], [600, cam(1.13)], [940, cam(1.13)], [980, cam(1.13, -9, 5)], [1030, cam(1.13, 8, -4)], [1090, cam(1.13, -5, 2)], [1160, cam(1.13)], [2050, { ...cam(1.13), easing: 'cubic-bezier(.4,0,.3,1)' }], [2600, cam(1)]]);
      const hit = act.win ? w / 2 + tall * 0.42 : w / 2 - tall * 0.42;
      later(0, sfx.salute);
      later(880, () => slash(root, hit, floor - tall * 0.55, tall, act.win ? 0 : 1));
      later(900, () => { sfx.skirmish(); haptic('heavy'); });
      later(950, () => sparks(root, hit, floor - tall * 0.6, tall * 1.35, low ? 14 : 34));
      if (act.win) later(1350, sfx.cheer);
    }
    if (quiet) all.forEach((a) => a.finish());
    return () => { stop(); all.forEach((a) => a.cancel()); };
  }, [act?.key, box, top]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (skip && act?.kind === 'final') { stop(); playing.current.forEach((a) => a.finish()); } }, [skip]); // eslint-disable-line react-hooks/exhaustive-deps

  const wallW = Math.max(w + 40, wide ? 0 : (h + 40) * (1152 / 2048));
  const wallH = wallW * (2048 / 1152);
  // Son hücumda kart inince sahne aşağı, boşalan yere kayar; duvar resminin üstü açılmayacak kadar
  const sink = wide ? 0 : Math.max(0, Math.min(h * 0.17, wallH * 0.585 - floor - 24));
  const poleH = tall * (wide ? 1.12 : 0.84);
  const poleX = wide ? w * 0.2 : x + tall * 0.15;
  const flagW = wide ? tall * 0.4 : Math.min(tall * 0.29, w / 2 - poleX - 9); // iki bayrak birbirini örtmesin

  const man = (side: 0 | 1, id: string | null) => (
    <div data-side={side} className="contents">
      <div className="absolute" style={{ left: side ? w - poleX : poleX, top: floor - tall * 0.15 - poleH, height: poleH, width: 5 }}>
        <div data-part="flag" className="h-full w-full origin-bottom">
          <div className={`relative h-full w-full ${side ? '-scale-x-100' : ''}`}><Flag id={id} w={flagW} still={still} /></div>
        </div>
      </div>
      <div className={`duel-man ${side ? 'duel-from-right' : 'duel-from-left'}`} style={{ left: side ? w - x : x, top: floor, width: tall * 1.024, height: tall * 1.088, marginLeft: -tall * 0.512, marginTop: -tall * 1.01 }}>
        <div data-part="move" className="absolute inset-0">
          <i className="duel-shade" style={{ height: tall * 0.1, bottom: tall * 0.03 }} />
          <div data-part="turn" className="absolute inset-0"><div className={`absolute inset-0 ${side ? '-scale-x-100' : ''}`}>
            <div className={`duel-body ${still ? '' : 'duel-breathe'}`} style={{ animationDelay: `${side * -1.3}s` }}>
              <div data-part="body" className="duel-body">
                {POSES.map((p) => <img key={p} data-part={p} src={art(id, p)} alt="" draggable={false} style={{ opacity: p === 'stand' ? 1 : HIDDEN }} />)}
              </div>
            </div>
          </div></div>
        </div>
      </div>
    </div>
  );

  const plate = (s: Side, right: boolean) => {
    const b = s.bannerId ? getBanner(s.bannerId) : null;
    return (
      <div className={`plate flex min-w-0 max-w-[38%] items-center gap-1.5 px-1.5 py-1 text-[#fff4da] [text-shadow:0_1px_2px_#000,0_0_3px_#000] ${right ? 'flex-row-reverse text-right' : ''}`}
        style={{ ['--c' as string]: b ? `color-mix(in srgb, ${b.color} 82%, #000)` : '#6d655b', ['--d' as string]: b?.dark ?? '#2f2a25' }}>
        {b ? <BannerBadge bannerId={b.id} size={26} /> : <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-stone-500"><Shield size={15} /></span>}
        <span className="min-w-0 leading-tight"><b className="block truncate text-xs">{s.name}</b><small className="block truncate text-[10px] font-semibold">{s.role}</small></span>
      </div>
    );
  };

  return (
    <div className="absolute inset-0 overflow-hidden" onClick={onTap}>
      <div ref={stage} aria-hidden className="absolute inset-0" style={{ transformOrigin: `50% ${floor - tall * 0.35}px` }}>
        <div className="absolute" style={{ left: (w - wallW) / 2, top: floor + 14 - wallH * (wide ? 0.6 : 0.585), width: wallW, height: wallH, background: 'url(/duel/yard.webp) 0 0 / 100% 100%' }} />
        <div className={`absolute -inset-5 ${wide ? 'duel-light-wide' : 'duel-light'}`} style={{ ['--f' as string]: `${floor + 20}px` }} />
        {man(1, rival.bannerId)}
        {man(0, me.bannerId)}
      </div>
      <div ref={bar} className="absolute inset-x-2 top-[max(env(safe-area-inset-top),0.5rem)] flex items-start justify-between gap-1.5 wide:inset-x-[max(env(safe-area-inset-left),0.5rem)]">
        {plate(me, false)}
        <div className="min-w-0 flex-1 pt-0.5 text-center">
          <div className="gilt-title font-display truncate text-[15px] font-extrabold leading-tight">{place}</div>
          {others.length > 0 && <div className="mt-0.5 flex justify-center gap-1">{others.map((id) => <BannerBadge key={id} bannerId={id} size={18} />)}</div>}
        </div>
        {plate(rival, true)}
      </div>
      {act?.kind === 'final' && act.text && !skip && (
        <div key={act.key} className={`duel-word font-display ${act.win ? 'gilt-title' : 'text-stone-200 [text-shadow:0_3px_6px_#000]'}`} style={{ top: wide ? h * 0.2 : floor + sink + 40 }}>{act.text}</div>
      )}
    </div>
  );
}

function sparks(root: HTMLElement, x: number, y: number, size: number, count: number) {
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  const glow = document.createElement('i');
  glow.style.cssText = `position:absolute;left:${x - size * 0.4}px;top:${y - size * 0.4}px;width:${size * 0.8}px;height:${size * 0.8}px;border-radius:50%;opacity:0;background:radial-gradient(#fff6d6,#ffc45a88 22%,#ff8c2800 68%)`;
  glow.animate([{ opacity: 1, transform: 'scale(.5)' }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 320, easing: 'ease-out' });
  box.append(glow);
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const a = Math.random() * Math.PI * 2;
    const far = size * (0.15 + Math.random() * 0.42);
    const long = 7 + Math.random() * 13;
    p.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${long}px;height:2px;border-radius:2px;opacity:0;background:linear-gradient(90deg,#ff8a1f00,#ffc34d 55%,#fff6cf)`;
    const [dx, dy, r] = [Math.cos(a) * far, Math.sin(a) * far, `rotate(${a}rad)`];
    p.animate([
      { transform: `translate(0,0) ${r}`, opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' },
      { transform: `translate(${dx}px,${dy}px) ${r}`, opacity: 1, offset: 0.5, easing: 'ease-in' },
      { transform: `translate(${dx * 1.15}px,${dy + size * 0.3}px) ${r} scale(.3)`, opacity: 0 },
    ], { duration: 380 + Math.random() * 420 });
    box.append(p);
  }
  root.append(box);
  setTimeout(() => box.remove(), 850);
}

/** İki kılıcın çapraz izi. */
function slash(root: HTMLElement, x: number, y: number, tall: number, from: 0 | 1) {
  const s = tall * 1.05;
  const box = document.createElement('div');
  box.style.cssText = `position:absolute;left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${s}px;pointer-events:none;transform:scaleX(${from ? -1 : 1})`;
  box.innerHTML = [40, -40].map((deg) => `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;overflow:visible;rotate:${deg}deg"><g style="transform-origin:0 50px;opacity:0"><path d="M-8 46Q50 66 108 46Q50 80 -8 46" fill="#ffab3c99"/><path d="M-2 48Q50 66 102 48Q50 74 -2 48" fill="#fffbe6"/></g></svg>`).join('');
  root.append(box);
  box.querySelectorAll('g').forEach((g, i) => g.animate([
    { transform: 'scaleX(0)', opacity: 1, easing: 'cubic-bezier(.2,.7,.3,1)' }, { transform: 'scaleX(1)', opacity: 1, offset: 0.3 }, { transform: 'scaleX(1)', opacity: 0 },
  ], { duration: 460, delay: i * 110, fill: 'backwards' }));
  setTimeout(() => box.remove(), 620);
}
