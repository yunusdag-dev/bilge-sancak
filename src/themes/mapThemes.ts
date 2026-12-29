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
  shore: [wide: string, near: string];
  water: [lake: string, river: string];
  outside: string; // oynanmayan komşu topraklar
  closed: string; // bölümde kapalı bölgeler
  /** Sahipsiz bölgenin diyar rengi bu renge şu oranda karışır. */
  wash: [color: string, amount: number];
  border: { idle: string; target: string; selected: string };
  sky: [top: string, ground: string, power: number];
  sun: { color: string; power: number; from: [number, number, number] };
  /** Doğal toprağın renkleri (tam görünüm). `wash`: sahipli bölgenin içinde devlet renginin payı, `relief`: tepelerin ışığı kırışı. */
  ground: { grass: string; moss: string; steppe: string; desert: string; rock: string; snow: string; snowy: number; wash: number; relief: number };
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
    swatch: ['#8f978c', '#cfb17a', '#ffce7a'],
    sea: '#9aa097', shore: ['#83918e', '#55696f'], water: ['#7f8f8e', '#5f767c'],
    outside: '#a89878', closed: '#8d7750', wash: ['#d8bd86', 0.35],
    border: { idle: '#4a3018', target: '#ffd65c', selected: '#fffbee' },
    sky: ['#ffe0b4', '#6a4628', 1.5], sun: { color: '#ffd29a', power: 2.3, from: [-800, 900, -350] },
    ground: { grass: '#c9b48d', moss: '#b09b75', steppe: '#d0bd97', desert: '#dbcaa8', rock: '#6f5030', snow: '#e6d7b4', snowy: 0.5, wash: 0.74, relief: 0.35 },
    haze: '#5a4a35', bloom: { power: 0.45, threshold: 0.86 }, vignette: { offset: 0.22, darkness: 0.74 },
    tile: 0.16, table: true, paper: true, lively: false, torches: 0,
    waves: 0.12, clouds: null,
  },
  war_room: {
    id: 'war_room',
    name: { tr: 'Savaş Odası', en: 'War Room' },
    info: { tr: 'Mum ışığında, masadaki ahşap harita', en: 'A wooden campaign table by candlelight' },
    swatch: ['#3f6a68', '#c9a86a', '#ffce7a'],
    sea: '#3d6764', shore: ['#4b7873', '#6a938a'], water: ['#4d7d7a', '#5b8c86'],
    outside: '#8a7650', closed: '#7a6a49', wash: ['#d8bd86', 0.35],
    border: { idle: '#5a3f22', target: '#ffcf4a', selected: '#fffaf0' },
    sky: ['#ffe3b8', '#6e4a2c', 1.75], sun: { color: '#ffd9a0', power: 2.2, from: [-800, 900, -350] },
    ground: { grass: '#b39a5e', moss: '#96854c', steppe: '#c9a86a', desert: '#dcc08a', rock: '#8d7450', snow: '#efe3c6', snowy: 0.7, wash: 0.6, relief: 0.8 },
    haze: '#5a4a35', bloom: { power: 0.45, threshold: 0.86 }, vignette: { offset: 0.22, darkness: 0.72 },
    tile: 1.2, table: true, paper: false, lively: false, torches: 0,
    waves: 0.4, clouds: null,
  },
  imperial_campaign: {
    id: 'imperial_campaign',
    name: { tr: 'Sefere Çıkış', en: 'Imperial Campaign' },
    info: { tr: 'Gün ışığı, açık deniz, yelkenliler', en: 'Daylight, open seas and sails' },
    swatch: ['#2291a6', '#8fc05a', '#ffe9b0'],
    sea: '#1c7a90', shore: ['#2c96a8', '#5cc4c4'], water: ['#3aa0b4', '#4cb2c4'],
    outside: '#74844f', closed: '#6f7358', wash: ['#86bd55', 0.55],
    border: { idle: '#4f5a33', target: '#ffd24a', selected: '#ffffff' },
    sky: ['#f3f9ff', '#8c9070', 2.1], sun: { color: '#fff1d2', power: 2.5, from: [-700, 1100, -500] },
    ground: { grass: '#7ea24a', moss: '#4d7a37', steppe: '#b3a659', desert: '#dfbd7c', rock: '#8d8272', snow: '#f3f7fb', snowy: 1, wash: 0.6, relief: 1 },
    haze: '#a9cfd0', bloom: { power: 0.35, threshold: 0.88 }, vignette: { offset: 0.28, darkness: 0.5 },
    tile: 0.55, table: false, paper: false, lively: true, torches: 0,
    waves: 1, clouds: { lit: '#ffffff', shade: '#a9bccb', power: 0.86 },
  },
  night_siege: {
    id: 'night_siege',
    name: { tr: 'Gece Kuşatması', en: 'Night Siege' },
    info: { tr: 'Ay ışığı, meşaleler, yanan ordugâhlar', en: 'Moonlight, torches and campfires' },
    swatch: ['#0c1a30', '#33405c', '#ffa23f'],
    sea: '#122b4c', shore: ['#183860', '#2a558a'], water: ['#1c3f66', '#25507c'],
    outside: '#232a3b', closed: '#1f2432', wash: ['#5a6684', 0.45],
    border: { idle: '#20283c', target: '#ffb93d', selected: '#ffffff' },
    sky: ['#a9bdf0', '#3b3a55', 1.75], sun: { color: '#bccfff', power: 1.7, from: [650, 1000, -650] },
    ground: { grass: '#44567a', moss: '#33456a', steppe: '#5d6789', desert: '#7a7c98', rock: '#566082', snow: '#b9c9ee', snowy: 1, wash: 0.62, relief: 1 },
    haze: '#0e1a2e', bloom: { power: 0.7, threshold: 0.76 }, vignette: { offset: 0.18, darkness: 0.8 },
    tile: 0.55, table: false, paper: false, lively: false, torches: 1,
    waves: 0.8, clouds: { lit: '#7f93bd', shade: '#1b2540', power: 0.6 },
  },
};
export const THEME_IDS = Object.keys(MAP_THEMES) as MapThemeId[];
export const DEFAULT_THEME: MapThemeId = 'parchment';
/** Kayıttan bozuk ya da eski bir ad gelirse varsayılana döner. */
export const mapTheme = (id: unknown): MapTheme => MAP_THEMES[id as MapThemeId] ?? MAP_THEMES[DEFAULT_THEME];
