import type { JokerKind, Lang } from '../types';

/** Bir diyarın tüm bölgelerine sahip olan oyuncu bu ödülü alır. Dengeyi buradan ayarlayabilirsin. */
export interface Realm {
  id: string;
  name: Record<Lang, string>;
  tint: string; // tarafsızken haritadaki parşömen tonu
  gold: number; // her tur ek altın
  joker?: JokerKind; // JOKER_EVERY turda bir hediye joker
  cheapFort?: boolean; // kale indirimi
  extraTime?: boolean; // soru süresi uzar
}

export const REALMS: Realm[] = [
  { id: 'anatolia', name: { tr: 'Anadolu', en: 'Anatolia' }, tint: '#baa885', gold: 180, cheapFort: true },
  { id: 'rumelia', name: { tr: 'Rumeli', en: 'Rumelia' }, tint: '#afa185', gold: 130, joker: 'catapult' },
  { id: 'rus', name: { tr: 'Rus Diyarı', en: 'Rus Lands' }, tint: '#a8a897', gold: 140 },
  { id: 'steppe', name: { tr: 'Kuzey Karadeniz', en: 'Pontic Steppe' }, tint: '#b6af87', gold: 50, joker: 'catapult' },
  { id: 'caucasus', name: { tr: 'Kafkasya', en: 'Caucasus' }, tint: '#a29f85', gold: 50, joker: 'time' },
  { id: 'sham', name: { tr: 'Şam Diyarı', en: 'Levant' }, tint: '#c2ac91', gold: 60, joker: 'fifty' },
  { id: 'iraq', name: { tr: 'Irak', en: 'Iraq' }, tint: '#b29d81', gold: 60, joker: 'double' },
  { id: 'arabia', name: { tr: 'Arabistan', en: 'Arabia' }, tint: '#cbba9b', gold: 80, extraTime: true },
  { id: 'nile', name: { tr: 'Nil Diyarı', en: 'Nile Lands' }, tint: '#beae89', gold: 80, joker: 'time' },
  { id: 'maghreb', name: { tr: 'Mağrip', en: 'Maghreb' }, tint: '#c5b090', gold: 80, joker: 'catapult' },
  { id: 'persia', name: { tr: 'Acem Diyarı', en: 'Persia' }, tint: '#b4a38c', gold: 70, extraTime: true },
  { id: 'italy', name: { tr: 'İtalya', en: 'Italy' }, tint: '#b1a890', gold: 50, joker: 'double' },
  { id: 'iberia', name: { tr: 'İberya', en: 'Iberia' }, tint: '#bba68c', gold: 70, joker: 'swap' },
  { id: 'france', name: { tr: 'Frank Diyarı', en: 'Frankish Lands' }, tint: '#aaa994', gold: 50, joker: 'fifty' },
  { id: 'germany', name: { tr: 'Cermen Diyarı', en: 'Germanic Lands' }, tint: '#b0a894', gold: 120, cheapFort: true },
  { id: 'lehistan', name: { tr: 'Lehistan', en: 'Polish Lands' }, tint: '#a6a993', gold: 50, joker: 'fifty' },
  { id: 'scandinavia', name: { tr: 'Kuzey Diyarı', en: 'Northlands' }, tint: '#a9ada3', gold: 60, joker: 'time' },
  { id: 'britain', name: { tr: 'Britanya', en: 'Britain' }, tint: '#a7aa9b', gold: 60, joker: 'swap' },
];

export const REALM_MAP: Record<string, Realm> = Object.fromEntries(REALMS.map((r) => [r.id, r]));

/** Tek başına ek gelir getiren büyük şehirler. */
export const GREAT_CITIES = new Set(['istanbul', 'rome', 'jerusalem', 'baghdad', 'hejaz', 'cairo', 'moscow', 'paris', 'england']);
