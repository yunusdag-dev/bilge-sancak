/** Harita süslerinin ve binaların yerleri. Çizimden bağımsızdır, test edilir. */
import { Object3D, type InstancedMesh } from 'three';
import type { GameState } from '../types';
import { GREAT_CITIES } from '../data/realms';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { inPlay } from '../utils/engine';
import { LANDS, regionAt, scatter, toX, toZ } from './geometry';

export const SELECT_LIFT = 2.5;
/** Model dosyasındaki köşeler [-1, 1] aralığına sığsın diye 4'e bölünmüştür. */
export const UNIT = 4;

const FOREST: Record<string, number> = { rus: 1, scandinavia: 1, germany: 0.8, lehistan: 0.8, britain: 0.6, france: 0.6, rumelia: 0.5, steppe: 0.15, anatolia: 0.3, caucasus: 0.4, italy: 0.3, iberia: 0.25 };
const MOUNTAIN: Record<string, number> = { caucasus: 1, anatolia: 0.7, persia: 0.8, iberia: 0.5, scandinavia: 0.5, maghreb: 0.4, rumelia: 0.4, italy: 0.4, arabia: 0.2 };
/** Şehirlerinde kilise yerine kubbeli cami duran diyarlar. */
const DOMES = new Set(['anatolia', 'caucasus', 'sham', 'iraq', 'arabia', 'nile', 'persia', 'maghreb']);

export type Tree = 'pine' | 'oak' | 'cypress' | 'palm';
export interface Spot { x: number; y: number; s: number; kind?: Tree; tone?: number }
const spots = (table: Record<string, number>, per: number, max: number, gap: number): Spot[] => LANDS.flatMap((l) => {
  const r = REGION_MAP[l.id];
  const n = Math.min(max, Math.round((l.area / per) * (table[r.realm] ?? 0)));
  return scatter(l, [r.cx, r.cy], n, gap).map(([x, y], i) => ({ x, y, s: 0.75 + ((i * 37) % 10) / 18 }));
});
/** Çöl diyarları: dağları kumtaşıdır, kar tutmaz. */
const ARID = new Set(['maghreb', 'arabia', 'nile', 'sham', 'iraq']);
export const arid = (m: Spot) => ARID.has(REGION_MAP[regionAt(m.x, m.y) ?? '']?.realm);
const once = (make: () => Spot[]) => { let kept: Spot[] | null = null; return () => (kept ??= make()); };
export const woods = once(() => spots(FOREST, 280, 40, 3.4));
/** Hangi diyarda hangi ağaçlar: [tür, pay]. */
const TREES: Record<string, [Tree, number][]> = {
  rus: [['pine', 0.75], ['oak', 1]], scandinavia: [['pine', 1]], germany: [['pine', 0.4], ['oak', 1]], lehistan: [['pine', 0.4], ['oak', 1]], britain: [['pine', 0.15], ['oak', 1]], france: [['oak', 0.85], ['cypress', 1]],
  rumelia: [['pine', 0.4], ['oak', 0.85], ['cypress', 1]], steppe: [['oak', 1]], anatolia: [['pine', 0.35], ['oak', 0.7], ['cypress', 1]], caucasus: [['pine', 0.7], ['oak', 1]], italy: [['oak', 0.45], ['cypress', 1]], iberia: [['oak', 0.6], ['cypress', 1]],
  maghreb: [['palm', 1]], arabia: [['palm', 1]], nile: [['palm', 1]], sham: [['palm', 0.5], ['cypress', 1]], iraq: [['palm', 1]], persia: [['cypress', 0.6], ['palm', 1]],
};
const GROVES: Record<string, number> = { ...FOREST, maghreb: 0.1, arabia: 0.07, nile: 0.14, sham: 0.2, iraq: 0.18, persia: 0.12 };
/** Koru koru orman: her korunun ağaçları birbirine sokulur, kıyıya ve sınıra taşmaz, şehrin yerini açık bırakır. */
export const groves = once(() => LANDS.flatMap((l) => {
  const r = REGION_MAP[l.id];
  const kinds = TREES[r.realm] ?? [['oak', 1]];
  const n = Math.min(17, Math.ceil((l.area / 900) * (GROVES[r.realm] ?? 0.1)));
  return scatter(l, [r.cx, r.cy], n, 6).flatMap(([x, y], g) => {
    const size = kinds[0][0] === 'palm' ? 3 + (g % 3) : 6 + ((g * 5) % 8);
    return Array.from({ length: size }, (_, i): Spot => {
      const [a, d, pick] = [i * 2.4 + g, Math.sqrt(i) * 3.5, ((g * 37 + i * 61) % 100) / 100];
      return { x: x + Math.cos(a) * d * 1.25, y: y + Math.sin(a) * d, s: 0.72 + ((i * 37 + g * 11) % 10) / 17, kind: (kinds.find(([, k]) => pick < k) ?? kinds[0])[0], tone: ((i * 29 + g * 53) % 100) / 100 };
    }).filter((t) => (Math.abs(t.x - r.cx) > 27 || Math.abs(t.y - r.cy) > 21) && [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].every(([a, b]) => regionAt(t.x + a, t.y + b) === l.id));
  });
}));
export const heights = once(() => spots(MOUNTAIN, 1300, 7, 8.5));

const temp = new Object3D();
export function place(mesh: InstancedMesh | null, list: Spot[], scale = 1) {
  if (!mesh) return;
  list.forEach((p, i) => {
    temp.position.set(toX(p.x), 0, toZ(p.y));
    temp.rotation.set(0, i * 1.7, 0);
    temp.scale.setScalar(p.s * scale);
    temp.updateMatrix();
    mesh.setMatrixAt(i, temp.matrix);
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export type Piece = 'castle' | 'tower' | 'homeA' | 'homeB' | 'church' | 'mosque' | 'market' | 'windmill' | 'ruin' | 'tent' | 'catapult';
export interface Built { piece: Piece; x: number; y: number; s: number; turn: number; tint: string; region: string }

const NEUTRAL = '#b9623a';
/** [parça, x, y, ölçek, dönüş]: bölge merkezine göre; adın yazıldığı yer (0, 0) boş kalır. */
type Row = [Piece, number, number, number, number?];
const hash = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Şu anki duruma göre haritada duracak bütün binalar. `sparse`: her bölgede yalnızca ana yapı (performans modu). */
export function buildings(game: GameState, sparse = false): Built[] {
  const color = (id: string | null | undefined, roof = false) => {
    const p = game.players.find((x) => x.id === id);
    return p ? getBanner(p.bannerId)[roof ? 'accent' : 'color'] : NEUTRAL;
  };
  return LANDS.flatMap(({ id }) => {
    if (!inPlay(game, id)) return [];
    const s = game.regions[id];
    const r = REGION_MAP[id];
    const h = hash(id);
    const temple: Piece = DOMES.has(r.realm) ? 'mosque' : 'church';
    const rows: Row[] = s.isCapital ? [['castle', 0, -12, 11.5, 0.35], ['homeA', -21, -7, 9, 0.6], ['homeB', 21, -9, 9, -0.4]]
      : GREAT_CITIES.has(id) ? [[temple, 0, -13, 11, 0.3], ['homeA', -15, -8, 9, 0.5], ['homeB', 14, -9, 9, -0.5], ['market', 3, -24, 9, 0.2]]
        : [[h % 2 ? 'homeA' : 'homeB', -5, -11, 8.5, (h % 7) / 7], [h % 5 === 0 ? 'windmill' : h % 2 ? 'homeB' : 'homeA', 8, -13, h % 5 ? 7.5 : 10, -0.4]];
    if (s.hasFortress && !s.isCapital) {
      if (GREAT_CITIES.has(id)) rows.push(['tower', 25, -18, 14, 0.3]);
      else rows.splice(0, 2, ['tower', 0, -11, 16, 0.3], ['homeA', -14, -8, 8, 0.5]);
    }
    if (sparse) rows.length = 1;
    const own = color(s.owner);
    const roof = color(s.owner, true); // ev çatısı toprakla aynı renk olursa görünmez
    const out: Built[] = rows.map(([piece, x, y, scale, turn = 0]) => ({ piece, x: r.cx + x, y: r.cy + y, s: scale, turn, tint: piece === 'castle' || piece === 'tower' ? own : roof, region: id }));
    if (s.breach) {
      // Gedik: yıkık sur ve kuşatanın ordugâhı
      const camp = color(s.breach);
      out.push({ piece: 'ruin', x: r.cx + 12, y: r.cy + 12, s: 9, turn: 0.4, tint: own, region: id },
        { piece: 'catapult', x: r.cx - 20, y: r.cy + 12, s: 9, turn: 0.9, tint: camp, region: id },
        { piece: 'tent', x: r.cx - 9, y: r.cy + 15, s: 13, turn: 0.2, tint: camp, region: id });
    }
    // Ana yapı hep durur; yanındakiler küçük bölgede denize ya da komşuya taşıyorsa atlanır
    return out.filter((b, i) => i === 0 || regionAt(b.x, b.y) === id);
  });
}
