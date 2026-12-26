import type { Region } from '../types';
import mapData from './mapPaths.json';

export const MAP_WIDTH: number = mapData.width;
export const MAP_HEIGHT: number = mapData.height;
export const MAP_BACKDROP: string = mapData.backdrop;

// Gerçek kara sınırları ve tarihi boğaz/deniz geçişleri (simetrik işlenir)
const LINKS: [string, string][] = [
  ['portugal', 'spain'],
  ['spain', 'france'],
  ['france', 'britain'], // Manş Denizi
  ['france', 'benelux'],
  ['france', 'germany'],
  ['france', 'switzerland'],
  ['france', 'italy'],
  ['britain', 'ireland'],
  ['britain', 'benelux'], // Kuzey Denizi
  ['britain', 'norway'], // Kuzey Denizi
  ['benelux', 'germany'],
  ['germany', 'denmark'],
  ['germany', 'poland'],
  ['germany', 'czechia'],
  ['germany', 'austria'],
  ['germany', 'switzerland'],
  ['denmark', 'norway'],
  ['denmark', 'sweden'],
  ['norway', 'sweden'],
  ['norway', 'finland'],
  ['sweden', 'finland'],
  ['sweden', 'baltics'], // Baltık Denizi
  ['finland', 'russia'],
  ['finland', 'baltics'], // Finlandiya Körfezi
  ['switzerland', 'italy'],
  ['switzerland', 'austria'],
  ['italy', 'austria'],
  ['italy', 'croatia'], // Adriyatik
  ['italy', 'greece'], // İyon Denizi
  ['austria', 'czechia'],
  ['austria', 'slovakia'],
  ['austria', 'hungary'],
  ['austria', 'croatia'],
  ['czechia', 'poland'],
  ['czechia', 'slovakia'],
  ['poland', 'baltics'],
  ['poland', 'belarus'],
  ['poland', 'ukraine'],
  ['poland', 'slovakia'],
  ['baltics', 'belarus'],
  ['baltics', 'russia'],
  ['belarus', 'russia'],
  ['belarus', 'ukraine'],
  ['ukraine', 'russia'],
  ['ukraine', 'slovakia'],
  ['ukraine', 'hungary'],
  ['ukraine', 'romania'],
  ['ukraine', 'blacksea'], // Karadeniz geçişi
  ['russia', 'georgia'],
  ['slovakia', 'hungary'],
  ['hungary', 'romania'],
  ['hungary', 'serbia'],
  ['hungary', 'croatia'],
  ['croatia', 'bosnia'],
  ['croatia', 'serbia'],
  ['bosnia', 'serbia'],
  ['romania', 'serbia'],
  ['romania', 'bulgaria'],
  ['serbia', 'bulgaria'],
  ['serbia', 'greece'],
  ['bulgaria', 'greece'],
  ['bulgaria', 'marmara'],
  ['greece', 'marmara'],
  ['greece', 'aegean'], // Ege Denizi
  ['marmara', 'aegean'],
  ['marmara', 'anatolia'],
  ['marmara', 'blacksea'],
  ['aegean', 'anatolia'],
  ['anatolia', 'blacksea'],
  ['anatolia', 'east_anatolia'],
  ['blacksea', 'east_anatolia'],
  ['blacksea', 'georgia'],
  ['east_anatolia', 'georgia'],
];

export const REGIONS: Region[] = mapData.regions.map((r) => ({
  id: r.id,
  name: { tr: r.tr, en: r.en },
  d: r.d,
  cx: r.cx,
  cy: r.cy,
  x: r.cx,
  y: r.cy,
  neighbors: LINKS.filter(([a, b]) => a === r.id || b === r.id).map(([a, b]) => (a === r.id ? b : a)),
}));

export const REGION_MAP: Record<string, Region> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
