import type { Region } from '../types';
import mapData from './mapPaths.json';
import { REALMS } from './realms';

// Harita, bölgeler ve komşuluklar scripts/build-map.mjs tarafından gerçek il sınırlarından üretilir.
export const MAP_WIDTH: number = mapData.width;
export const MAP_HEIGHT: number = mapData.height;
export const MAP_BACKDROP: string = mapData.backdrop;
export const MAP_LAKES: string = mapData.lakes;
export const MAP_RIVERS: string = mapData.rivers;

/** Haritada kesik çizgiyle gösterilen deniz geçişleri: iki kıyının en yakın noktaları. */
export interface SeaRoute { a: string; b: string; from: [number, number]; to: [number, number] }
export const SEA_ROUTES = mapData.sea as unknown as SeaRoute[];

const neighborMap = new Map<string, string[]>();
for (const [a, b] of mapData.links as [string, string][]) {
  neighborMap.set(a, [...(neighborMap.get(a) ?? []), b]);
  neighborMap.set(b, [...(neighborMap.get(b) ?? []), a]);
}

export const REGIONS: Region[] = mapData.regions.map((r) => ({
  id: r.id,
  realm: r.realm,
  name: { tr: r.tr, en: r.en },
  d: r.d,
  cx: r.cx,
  cy: r.cy,
  neighbors: neighborMap.get(r.id) ?? [],
}));

export const REGION_MAP: Record<string, Region> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

export const REALM_REGIONS: Record<string, string[]> = Object.fromEntries(
  REALMS.map((realm) => [realm.id, REGIONS.filter((r) => r.realm === realm.id).map((r) => r.id)]),
);
