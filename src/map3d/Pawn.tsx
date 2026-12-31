/**
 * Boyalı savaş taşları: sancaklı bir kol ayak uydurarak yürür, hedefin önüne sıçrayıp tozla iner; denizde kadırgaya biner.
 * Kazanınca sancak gökten inip saplanır. Yalnızca olay sürerken çizilir; yerleri işlemcide, çizimi Cards.tsx'teki kartlarla.
 */
import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import type { FxEvent } from '../types';
import type { Art } from './sites';
import { Deck } from './Cards';
import { toX, toZ } from './geometry';
import { GRAIN, type Grain } from './Blast';
import { wayAt } from './march';
import { DROP, lifeOf, TRAVEL } from './timing';

const STEPS = 24;
const clamp = (k: number) => Math.min(1, Math.max(0, k));
const smooth = (k: number) => k * k * (3 - 2 * k);
/** Askerin hedefin yanında durduğu yer (harita birimi): kaleyi ve adını örtmez. */
export const BESIDE = 25;
/** Sancağın saplandığı yer: şehrin önü, hafif sol. */
export const FLAG_AT = { x: -19, z: 9 };

const LEAP = 0.82; // yolun bu payından sonra hedefin üstüne atlar
/** Ordunun yolun `go` payındaki hâli: yürüyerek gider, sonunda sıçrayıp tozla iner. */
export function stride(go: number) {
  const k = clamp((go - LEAP) / (1 - LEAP));
  return { along: go < LEAP ? 0.76 * smooth(go / LEAP) ** 0.85 : 0.76 + 0.24 * k, up: k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0 };
}

/** Kol düzeni: [öncünün ne kadar gerisinde, yana kayması, boy]. İlk sıradaki öncü sancağı taşır. */
const COLUMN: [number, number, number][] = [[0, 0, 42], [17, -13, 32], [18, 13, 32], [36, -11, 30], [37, 12, 30]];

type Spot = { cx: number; cy: number };
const gapOf = (from: Spot, target: Spot) => Math.max(1, Math.hypot(target.cx - from.cx, target.cy - from.cy));
/** Kolun boyu: uzaktan da seçilsin diye büyür, komşuya giden kısa yolda küçülür. */
const sizeOf = (camera: number, far: number) => Math.min(1.9, Math.max(1, camera / 420)) * Math.min(1, Math.max(0.6, far / 105));
/** Kolun hedefin önünde durduğu yer (yolun payı). */
const stopOf = (big: number, far: number) => Math.max(0.42, 1 - (BESIDE * big) / far);
/** İnişin olduğu nokta: toz tam ayaklarının altından kalkar. */
export function landingAt(from: Spot, target: Spot, camera: number) {
  const far = gapOf(from, target);
  const p = wayAt(from, target, stopOf(sizeOf(camera, far), far));
  return { x: toX(p.x), z: toZ(p.y) + 4 };
}

/** Yürüyen kolun ardında kalan (`trail`) ve inişte patlayan (`burst`, iniş noktasına göre) toz: karda kar, çölde kum, denizde su. Anlar inişe göredir (sn). */
export function dustOf(from: Spot, target: Spot, soil: (x: number, y: number) => { dust: string; clod: string }): { trail: Grain[]; burst: Grain[] } {
  let s = 41;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const [trail, burst]: Grain[][] = [[], []];
  const stop = stopOf(1.2, gapOf(from, target));
  const TRAIL = 60;
  for (let i = 0; i < TRAIL; i++) {
    const go = ((i + rnd()) / TRAIL) * LEAP;
    const p = wayAt(from, target, stride(go).along * stop);
    const t = soil(p.x, p.y);
    const side = (rnd() - 0.5) * 30;
    const at: Grain['from'] = [toX(p.x) - p.vy * side, 2, toZ(p.y) + p.vx * side];
    const back = 7 + rnd() * 12;
    trail.push(i % 3 === 2
      ? { from: at, vel: [-p.vx * back + (rnd() - 0.5) * 22, 18 + rnd() * 20, -p.vy * back + (rnd() - 0.5) * 16], at: (go - 1) * TRAVEL, life: 0.45 + rnd() * 0.3, size: 1.5 + rnd() * 1.6, kind: GRAIN.CLOD, tint: t.clod }
      : { from: at, vel: [-p.vx * back, 4 + rnd() * 9, -p.vy * back], at: (go - 1) * TRAVEL + 0.03, life: 0.6 + rnd() * 0.5, size: 6 + rnd() * 6, kind: GRAIN.DUST, tint: t.dust });
  }
  // İniş: halka halka açılan toz, ardından yükselen bulut ve savrulan parçalar
  const p = wayAt(from, target, stop);
  const t = soil(p.x, p.y);
  const home = (): Grain['from'] => [(rnd() - 0.5) * 14, 2, (rnd() - 0.5) * 10];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rnd() * 0.2;
    const v = 78 + rnd() * 34;
    burst.push({ from: home(), vel: [Math.cos(a) * v, 4 + rnd() * 7, Math.sin(a) * v * 0.8], at: 0, life: 0.7 + rnd() * 0.45, size: 8 + rnd() * 6, kind: GRAIN.DUST, tint: t.dust });
  }
  for (let i = 0; i < 7; i++) burst.push({ from: home(), vel: [(rnd() - 0.5) * 60, 22 + rnd() * 30, (rnd() - 0.5) * 30], at: 0.02, life: 0.8 + rnd() * 0.5, size: 10 + rnd() * 7, kind: GRAIN.DUST, tint: t.dust });
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const v = 18 + rnd() * 48;
    burst.push({ from: home(), vel: [Math.cos(a) * v, 30 + rnd() * 40, Math.sin(a) * v], at: 0, life: 0.6 + rnd() * 0.5, size: 1.6 + rnd() * 2.2, kind: GRAIN.CLOD, tint: t.clod });
  }
  return { trail, burst };
}

interface Props {
  fx: FxEvent; bannerId: string; start: RefObject<number>; calm: boolean;
  from: { cx: number; cy: number } | null; target: { cx: number; cy: number };
  marching: boolean; walking: boolean; camping: boolean; hit: number; land: number; wet: boolean[]; few: boolean;
}

export function Pawn({ fx, bannerId, start, calm, from, target, marching, walking, camping, hit, land, wet, few }: Props) {
  const deck = useMemo(() => new Deck(COLUMN.length + 3, 5), []);
  useEffect(() => () => deck.dispose(), [deck]);
  const soldier = `asker-${bannerId}` as Art;
  useFrame(({ camera }) => {
    const far = from ? gapOf(from, target) : 1;
    const big = sizeOf(camera.position.y, marching ? far : 1e3);
    const t = (performance.now() - start.current) / 1000;
    const after = t - hit;
    const life = lifeOf(fx.kind);
    let n = 0;
    const plants = land >= 0;
    if (marching && from) {
      const go = walking ? clamp(t / TRAVEL) : 1;
      const stop = stopOf(big, far);
      const { along, up } = calm ? { along: go, up: 0 } : stride(go);
      const lead = along * stop;
      const sail = go < 1 && up === 0 && wet[Math.round(lead * STEPS)] === true;
      // Beklerken arada bir hedefe hamle eder
      const beat = !calm && camping && after > 1 ? (after % 2.4) / 0.42 : 2;
      const lunge = beat < 1 ? Math.sin(beat * Math.PI) : 0;
      const gone = camping ? 1 : clamp(1 - (after - (plants ? 0.05 : 0.5)) * 5);
      const men = few ? 3 : COLUMN.length;
      // Arkadaki önce çizilir
      for (let i = men - 1; i >= 0 && gone > 0; i--) {
        if (sail && i > 0 && i !== 3) continue; // denizde kol iki kadırgaya biner
        const [behind, aside, tall] = COLUMN[i];
        const p = wayAt(from, target, Math.max(0, lead - (behind * big) / far));
        const face = p.vx < 0 ? -1 : 1;
        const x = toX(p.x) - p.vy * aside * big + p.vx * lunge * 8 * big;
        const z = toZ(p.y) + p.vx * aside * big * 0.8 + 4 + p.vy * lunge * 8 * big;
        const show = gone * clamp(t * 8 - (walking ? i * 0.7 : 0));
        if (sail) { deck.set(n++, 'kadirga', { x, z, h: (i ? 27 : 35) * big, lift: 1 + Math.sin(t * 8 + i) * 0.8, lean: Math.sin(t * 6 + i) * 0.07, flip: p.vx < 0, alpha: show }); continue; }
        // Adım: her er kendi ayağında; iniş sırasıyla, ezilip doğrularak
        const pace = !calm && go < 1 && up === 0 ? Math.abs(Math.sin(t * 13 + i * 1.7)) : 0;
        const s2 = after - i * 0.035;
        const squash = calm || s2 < 0 ? (pace < 0.25 && go < 1 && !calm ? 0.04 : 0) : Math.exp(-s2 * 8) * Math.cos(s2 * 24) * 0.18;
        const lean = calm ? 0 : (go < 1 ? 0.07 + up * 0.16 + Math.sin(t * 13 + i * 1.7) * 0.035 : 0) + lunge * 0.2;
        deck.set(n++, soldier, {
          x, z, h: tall * big, lift: (pace * 3.4 + up * (24 - i * 1.6) + lunge * 6) * big, lean: lean * face, squash: 1 - squash, alpha: show,
        });
      }
    }
    if (plants || (fx.kind === 'repel' && !camping)) {
      const end = clamp((life - t) * 4);
      if (plants && after > 0) {
        const s = t - land;
        const fall = clamp(after / DROP);
        const squash = s < 0 || calm ? 0 : Math.exp(-s * 7) * Math.cos(s * 26) * 0.2;
        deck.set(n++, `sancak-${bannerId}` as Art, {
          x: toX(target.cx) + FLAG_AT.x * big, z: toZ(target.cy) + FLAG_AT.z * big, h: 42 * big, lift: calm ? 0 : 200 * (1 - fall * fall) * big,
          lean: calm ? 0 : (1 - fall) * 0.3 + (s > 0 ? Math.sin(s * 4.5) * 0.018 : 0), squash: 1 - squash, alpha: end,
        });
      }
      // Kazananın askeri sancağın karşısında zıplar
      const s = after - (plants ? DROP * 0.6 : 0);
      if (s > 0) {
        const hop = calm ? 0 : Math.abs(Math.sin(s * 6.2)) * Math.exp(-s * 0.7);
        deck.set(n++, soldier, { x: toX(target.cx) + 23 * big, z: toZ(target.cy) + (FLAG_AT.z + 1) * big, h: 40 * big, lift: hop * 11 * big, squash: 1 - (hop < 0.2 && s < 1.6 && !calm ? 0.05 : 0), alpha: Math.min(clamp(s * 6), end) });
      }
    }
    deck.count = n;
    deck.send();
  });
  return <><primitive object={deck.shades} /><primitive object={deck.cards} /></>;
}
