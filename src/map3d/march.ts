/** Seferin yolu ve bastığı toprak. Çizimden bağımsızdır, test edilir. */
import { REGION_MAP } from '../data/regions';
import { regionAt } from './geometry';

interface Spot { cx: number; cy: number }
const BEND = 0.13; // yolun ortasının düz çizgiden ayrılışı (uzunluğa oran)

/** Yolun `k` payındaki yeri (harita birimi) ve yönü. Yol hep kuzeye doğru hafif kavislidir. */
export function wayAt(from: Spot, to: Spot, k: number) {
  const [dx, dy] = [to.cx - from.cx, to.cy - from.cy];
  const side = (dx >= 0 ? 1 : -1) * BEND * 2;
  const [mx, my] = [from.cx + dx / 2 + dy * side, from.cy + dy / 2 - dx * side];
  const j = 1 - k;
  const [vx, vy] = [2 * j * (mx - from.cx) + 2 * k * (to.cx - mx), 2 * j * (my - from.cy) + 2 * k * (to.cy - my)];
  const v = Math.max(1e-6, Math.hypot(vx, vy));
  return { x: j * j * from.cx + 2 * j * k * mx + k * k * to.cx, y: j * j * from.cy + 2 * j * k * my + k * k * to.cy, vx: vx / v, vy: vy / v };
}

export type Soil = 'kar' | 'kum' | 'toprak' | 'cayir' | 'su';
/** Havalanan tozun ve sıçrayan parçaların rengi. */
export const SOILS: Record<Soil, { dust: string; clod: string }> = {
  kar: { dust: '#f1f6ff', clod: '#ffffff' }, kum: { dust: '#ecc987', clod: '#c79a52' }, toprak: { dust: '#cdaa7c', clod: '#7a5936' },
  cayir: { dust: '#c2b286', clod: '#5d7434' }, su: { dust: '#e4f6fb', clod: '#f4fdff' },
};
const SNOWY = new Set(['norway', 'finland', 'arkhangelsk', 'ural']);
const SANDY = new Set(['maghreb', 'arabia', 'nile', 'sham', 'iraq', 'persia']);
const DRY = new Set(['anatolia', 'steppe', 'iberia', 'caucasus']);
export function soilOf(id: string | null): Soil {
  if (!id) return 'su';
  const { realm } = REGION_MAP[id];
  return SNOWY.has(id) ? 'kar' : SANDY.has(realm) ? 'kum' : DRY.has(realm) ? 'toprak' : 'cayir';
}
export const soilAt = (x: number, y: number) => soilOf(regionAt(x, y));
