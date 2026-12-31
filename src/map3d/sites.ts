/**
 * Haritanın boyalı resimleri: saray, kale, asker, köy, ağaç, dağ. Hepsi tek resim dosyasındadır (public/map/resimler.webp) ve
 * kameraya dönük kartlar olarak tek seferde çizilir. Burada kartların ne olduğu ve nerede durduğu vardır; çizim Cards.tsx'te.
 */
import type { GameState } from '../types';
import { GREAT_CITIES } from '../data/realms';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { inPlay } from '../utils/engine';
import atlas from './atlas.json';
import { LANDS, regionAt, scatter } from './geometry';

type Rect = [number, number, number, number, number];
export type Art = keyof typeof atlas.at;
export const SHEET = { w: atlas.w, h: atlas.h };
export const artOf = (name: Art) => atlas.at[name] as Rect;

/** `x`, `y`: resmin yere değdiği harita noktası. `h`: yüksekliği (harita birimi). `region`: yapı ise dokununca seçilecek bölge. */
export interface Card { art: Art; x: number; y: number; h: number; region?: string; flip?: boolean; tone?: number }

const hash = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
/** Küçük toprakta yapı da küçülür: komşusunun üstünü örtmez. */
const FIT = new Map(LANDS.map((l) => [l.id, Math.min(1.12, Math.max(0.66, Math.sqrt(l.area) / 58))]));
export const fitOf = (id: string) => FIT.get(id) ?? 1;

/** Sahipsiz köyün görünüşü: kuzeyde ahşap evler, Akdeniz'de kiremitli taş evler, çölde kerpiç. */
const DESERT = new Set(['maghreb', 'arabia', 'nile', 'sham', 'iraq', 'persia']);
const STONE = new Set(['anatolia', 'rumelia', 'italy', 'iberia', 'caucasus', 'steppe']);
/** Büyük şehirlerinde katedral yerine kubbeli cami duran diyarlar. */
const DOMES = new Set(['anatolia', 'caucasus', 'sham', 'iraq', 'arabia', 'nile', 'persia', 'maghreb']);

/** Bölgenin ana yapısı: başkentte o devletin sarayı, kalede büyük kalesi, öteki topraklarında küçük kalesi; sahipsiz yerde köy ya da şehir. */
export function seatOf(game: Pick<GameState, 'regions' | 'players'>, id: string): { art: Art; h: number } {
  const s = game.regions[id];
  const owner = game.players.find((p) => p.id === s.owner);
  const k = fitOf(id);
  if (owner) {
    const b = getBanner(owner.bannerId).id;
    if (s.isCapital) return { art: `saray-${b}` as Art, h: 58 * Math.max(0.85, k) };
    return s.hasFortress ? { art: `kale-${b}` as Art, h: 47 * k } : { art: `kule-${b}` as Art, h: 40 * k };
  }
  const { realm } = REGION_MAP[id];
  if (s.hasFortress) return { art: 'hisar', h: 42 * k };
  if (GREAT_CITIES.has(id)) return { art: DOMES.has(realm) ? 'cami' : 'katedral', h: 42 * k };
  return { art: DESERT.has(realm) ? 'colkoy' : STONE.has(realm) ? 'kasaba' : 'koy', h: 24 * k };
}

/** Şu anki duruma göre haritada duran yapılar. */
export function buildings(game: GameState): Card[] {
  return LANDS.flatMap(({ id }) => {
    if (!inPlay(game, id)) return [];
    const s = game.regions[id];
    const r = REGION_MAP[id];
    const k = fitOf(id);
    const out: Card[] = [{ ...seatOf(game, id), x: r.cx, y: r.cy - 2, region: id }];
    const extra: Card[] = [];
    const owner = game.players.find((p) => p.id === s.owner);
    // Başkentin önünde o devletin askeri nöbet tutar
    if (owner?.alive && s.isCapital) extra.push({ art: `asker-${getBanner(owner.bannerId).id}` as Art, x: r.cx + 38 * Math.max(0.8, k), y: r.cy + 7, h: 36 * Math.max(0.8, k) });
    // Gedik: yıkık sur ve kuşatanın ordugâhı
    if (s.breach) extra.push({ art: 'yikinti', x: r.cx + 25 * k, y: r.cy + 15 * k, h: 24 * k }, { art: 'ordugah', x: r.cx - 25 * k, y: r.cy + 18 * k, h: 24 * k });
    // Ana yapı hep durur; yanındakiler küçük bölgede denize ya da komşuya taşıyorsa atlanır. Gedik oyunu ilgilendirir, o da hep görünür.
    return [...out, ...extra.filter((c) => s.breach && c.art !== `asker-${owner?.bannerId}` || regionAt(c.x, c.y) === id)];
  });
}

type Mix = [Art, number][];
const NORTH: Mix = [['ladin', 0.6], ['cam', 0.85], ['tekcam', 1]];
const MIXED: Mix = [['mese', 0.45], ['ladin', 0.65], ['ulumese', 0.85], ['guz', 1]];
/** Diyarın ağaçları [resim, pay] ve ne kadar sık oldukları. */
const TREES: Record<string, [number, Mix]> = {
  rus: [1, [['ladin', 0.5], ['cam', 0.7], ['mese', 0.86], ['guz', 1]]], scandinavia: [1, NORTH], germany: [0.85, MIXED], lehistan: [0.85, MIXED],
  britain: [0.7, [['mese', 0.5], ['ulumese', 0.8], ['guz', 1]]], france: [0.7, [['mese', 0.5], ['ulumese', 0.75], ['guz', 0.9], ['servi', 1]]],
  rumelia: [0.6, [['mese', 0.4], ['cam', 0.7], ['ulumese', 0.88], ['servi', 1]]], steppe: [0.25, [['ulumese', 0.6], ['mese', 1]]],
  anatolia: [0.5, [['cam', 0.35], ['servi', 0.6], ['ulumese', 0.85], ['mese', 1]]], caucasus: [0.55, [['ladin', 0.5], ['mese', 1]]],
  italy: [0.45, [['servi', 0.6], ['ulumese', 1]]], iberia: [0.4, [['servi', 0.5], ['ulumese', 1]]],
  maghreb: [0.16, [['hurma', 0.65], ['vaha', 1]]], arabia: [0.11, [['hurma', 0.6], ['vaha', 1]]], nile: [0.2, [['hurma', 0.5], ['vaha', 1]]],
  sham: [0.3, [['hurma', 0.4], ['servi', 1]]], iraq: [0.26, [['hurma', 0.6], ['vaha', 1]]], persia: [0.2, [['servi', 0.6], ['hurma', 1]]],
};
const pickOf = (mix: Mix, k: number) => (mix.find(([, to]) => k < to) ?? mix[mix.length - 1])[0];

/** Yapının ve adının yeri boş kalır; yukarı doğru uzayan kaleye öndeki ağaç binmez. */
const clear = (id: string, x: number, y: number, h: number) => {
  const { cx, cy } = REGION_MAP[id];
  const k = fitOf(id);
  return Math.abs(x - cx) > 35 * k + h * 0.3 || y < cy - 30 * k || y - h * 0.75 > cy + 13;
};

let wild: Card[] | null = null;
/** Tek tük ağaçlar: dağlar ve ormanlar zaten boyalı zemindedir, bunlar ona derinlik katar. Her açılışta aynı yerde; kıyıya, sınıra ve şehrin üstüne taşmaz. */
export function nature(): Card[] {
  return (wild ??= LANDS.flatMap((l) => {
    const r = REGION_MAP[l.id];
    const seed = hash(l.id);
    const [treeRate, trees] = TREES[r.realm] ?? [0.2, MIXED];
    const out: Card[] = [];
    const free = (x: number, y: number, h: number, near: number) => clear(l.id, x, y, h) && out.every((c) => Math.abs(c.x - x) > (c.h + h) * near * 1.15 || Math.abs(c.y - y) > (c.h + h) * near * 0.62);
    const wanted = Math.min(6, Math.round((l.area / 2400) * treeRate + 0.4));
    for (const [i, [x, y]] of scatter(l, [r.cx, r.cy], wanted * 3, 5.5).entries()) {
      const h = 14.5 + ((i * 29 + seed) % 10) * 0.62;
      if (out.length < wanted && free(x, y, h, 0.42)) out.push({ art: pickOf(trees, ((seed + i * 37) % 100) / 100), x, y, h, flip: (seed + i * 3) % 2 === 1, tone: 0.9 + ((i * 53 + seed) % 100) / 550 });
    }
    return out;
  }));
}

/** Çizim sırası: arkadaki önce. */
export const sorted = (list: Card[]) => [...list].sort((a, b) => a.y - b.y);
