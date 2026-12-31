/**
 * 3D haritanın temaları: ışık, deniz, toprak ve sahne süsleri. Yalnızca veridir, üç boyut kitaplığını yüklemez;
 * bir sayıyı değiştirmek yeterlidir. Oyuncunun seçimi useGame içinde `activeTheme` olarak saklanır.
 */
import type { Lang } from '../types';

export type MapThemeId = 'parchment' | 'war_room' | 'imperial_campaign' | 'night_siege';

export interface MapTheme {
  id: MapThemeId;
  name: Record<Lang, string>;
  info: Record<Lang, string>;
  swatch: [string, string, string]; // seçicideki küçük resim: deniz, toprak, ışık
  sea: string;
  shore: string; // kıyıdaki sığ su
  water: [lake: string, river: string];
  outside: string; // oynanmayan komşu topraklar
  closed: string; // bölümde kapalı bölgeler
  border: { idle: string; target: string; selected: string };
  sky: [top: string, ground: string, power: number];
  sun: { color: string; power: number; from: [number, number, number] };
  /** Boyalı haritanın bu temadaki görünüşü: ışıkla çarpılan renk, canlılık; `wash`: sahipli bölgenin içinde devlet renginin payı; `soft`: karanın karıştığı düz renk ve payı (gözü yoran karşıtlığı yumuşatır). */
  ground: { tone: [number, number, number]; sat: number; wash: number; soft: [color: string, share: number] };
  /** Yakın bakışta uzağın karıştığı renk. */
  haze: string;
  bloom: { power: number; threshold: number };
  vignette: { offset: number; darkness: number };
  /** Bölge levhalarının kalınlığı (1 = 9 birim). */
  tile: number;
  /** Harita bir masanın üstünde durur; yağmur ve şimşek olmaz. */
  table: boolean;
  /** Masadaki harita kâğıttır: mürekkep, sulu boya, yırtık kenar; kale ve ağaçlar oyma minyatür tonundadır. */
  paper: boolean;
  /** Yelkenliler. */
  lively: boolean;
  /** Denizin canlılığı: dalga, köpük ve ışıltı (masadaki boyalı haritada hafif). */
  waves: number;
  /** Süzülen bulutlar; masada yoktur. */
  clouds: { lit: string; shade: string; power: number } | null;
  /** Şehirlerde yanan meşalelerin gücü; 0 ise gündüz. */
  torches: number;
}

export const MAP_THEMES: Record<MapThemeId, MapTheme> = {
  parchment: {
    id: 'parchment',
    name: { tr: 'Parşömen', en: 'Parchment' },
    info: { tr: 'Mum ışığında masaya serili eski harita', en: 'An old map spread on a candlelit table' },
    swatch: ['#1f7f96', '#c99a4e', '#ffce7a'],
    sea: '#2b5a6e', shore: '#8fbfc0', water: ['#3f7d90', '#5a99a6'],
    outside: '#8f8778', closed: '#77705f',
    border: { idle: '#2c1f14', target: '#fff0cf', selected: '#fffbee' },
    sky: ['#f6ecdd', '#5c4c40', 1.5], sun: { color: '#ffe8cc', power: 2.2, from: [-800, 900, -350] },
    ground: { tone: [1.7, 1.77, 1.9], sat: 0.62, wash: 0.72, soft: ['#d8c4a2', 0.34] },
    haze: '#5a4a35', bloom: { power: 0.45, threshold: 0.86 }, vignette: { offset: 0.22, darkness: 0.74 },
    tile: 0.16, table: true, paper: true, lively: false, torches: 0,
    waves: 0.35, clouds: null,
  },
  war_room: {
    id: 'war_room',
    name: { tr: 'Savaş Odası', en: 'War Room' },
    info: { tr: 'Mum ışığında, masadaki ahşap harita', en: 'A wooden campaign table by candlelight' },
    swatch: ['#3f6a68', '#c9a86a', '#ffce7a'],
    sea: '#3d6764', shore: '#6a938a', water: ['#4d7d7a', '#5b8c86'],
    outside: '#8a7650', closed: '#7a6a49',
    border: { idle: '#5a3f22', target: '#ffe9b8', selected: '#fffaf0' },
    sky: ['#ffe3b8', '#6e4a2c', 1.75], sun: { color: '#ffd9a0', power: 2.2, from: [-800, 900, -350] },
    ground: { tone: [1.25, 1.35, 1.5], sat: 0.6, wash: 0.66, soft: ['#a98d62', 0.15] },
    haze: '#5a4a35', bloom: { power: 0.45, threshold: 0.86 }, vignette: { offset: 0.22, darkness: 0.72 },
    tile: 1.2, table: true, paper: false, lively: false, torches: 0,
    waves: 0.4, clouds: null,
  },
  imperial_campaign: {
    id: 'imperial_campaign',
    name: { tr: 'Sefere Çıkış', en: 'Imperial Campaign' },
    info: { tr: 'Gün ışığı, açık deniz, yelkenliler', en: 'Daylight, open seas and sails' },
    swatch: ['#2291a6', '#8fc05a', '#ffe9b0'],
    sea: '#0d536f', shore: '#5cc4c4', water: ['#3aa0b4', '#4cb2c4'],
    outside: '#74844f', closed: '#6f7358',
    border: { idle: '#4f5a33', target: '#ffd24a', selected: '#ffffff' },
    sky: ['#f3f9ff', '#8c9070', 2.1], sun: { color: '#fff1d2', power: 2.5, from: [-700, 1100, -500] },
    ground: { tone: [1.4, 1.42, 1.42], sat: 0.85, wash: 0.6, soft: ['#a5a878', 0.1] },
    haze: '#a9cfd0', bloom: { power: 0.35, threshold: 0.88 }, vignette: { offset: 0.28, darkness: 0.5 },
    tile: 0.55, table: false, paper: false, lively: true, torches: 0,
    waves: 1, clouds: { lit: '#ffffff', shade: '#a9bccb', power: 0.86 },
  },
  night_siege: {
    id: 'night_siege',
    name: { tr: 'Gece Kuşatması', en: 'Night Siege' },
    info: { tr: 'Ay ışığı, meşaleler, yanan ordugâhlar', en: 'Moonlight, torches and campfires' },
    swatch: ['#0c1a30', '#33405c', '#ffa23f'],
    sea: '#122b4c', shore: '#2a558a', water: ['#1c3f66', '#25507c'],
    outside: '#232a3b', closed: '#1f2432',
    border: { idle: '#20283c', target: '#ffb93d', selected: '#ffffff' },
    sky: ['#a9bdf0', '#3b3a55', 1.75], sun: { color: '#bccfff', power: 1.7, from: [650, 1000, -650] },
    ground: { tone: [0.62, 0.74, 1.05], sat: 0.6, wash: 0.58, soft: ['#6d7690', 0.08] },
    haze: '#0e1a2e', bloom: { power: 0.7, threshold: 0.76 }, vignette: { offset: 0.18, darkness: 0.8 },
    tile: 0.55, table: false, paper: false, lively: false, torches: 1,
    waves: 0.8, clouds: { lit: '#7f93bd', shade: '#1b2540', power: 0.6 },
  },
};
export const THEME_IDS = Object.keys(MAP_THEMES) as MapThemeId[];
export const DEFAULT_THEME: MapThemeId = 'parchment';
/** Kayıttan bozuk ya da eski bir ad gelirse varsayılana döner. */
export const mapTheme = (id: unknown): MapTheme => MAP_THEMES[id as MapThemeId] ?? MAP_THEMES[DEFAULT_THEME];
