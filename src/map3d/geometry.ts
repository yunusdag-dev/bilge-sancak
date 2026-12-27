/**
 * SVG il sınırlarını 3D geometriye çevirir. Harita (x, y) -> dünya (x - genişlik/2, yükseklik, y - yükseklik/2);
 * bölgenin üst yüzü y = 0'dadır, kenar duvarları aşağı iner. Ekrandan bağımsızdır, test edilir.
 */
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { MAP_HEIGHT, MAP_WIDTH, REGIONS } from '../data/regions';

export type Pt = [number, number];
export type Ring = Pt[];

export const toX = (x: number) => x - MAP_WIDTH / 2;
export const toZ = (y: number) => y - MAP_HEIGHT / 2;

/** Yalnızca M, L ve Z içeren mutlak yolları okur (scripts/build-map.mjs bunu üretir). */
export function parsePath(d: string): Ring[] {
  return d.split('M').slice(1).map((part) => {
    const ring = part.replace('Z', '').split('L').map((p) => p.split(',').map(Number) as Pt);
    const [a, b] = [ring[0], ring[ring.length - 1]];
    if (part.includes('Z') && ring.length > 3 && a[0] === b[0] && a[1] === b[1]) ring.pop();
    return ring;
  });
}

export function signedArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [p, q] = [r[i], r[(i + 1) % r.length]];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function insideRing(r: Ring, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Dış halkaları (pozitif alan) içlerindeki deliklerle (negatif alan) eşler. */
export function polygons(rings: Ring[]): { outer: Ring; holes: Ring[] }[] {
  const usable = rings.filter((r) => r.length >= 3);
  const out = usable.filter((r) => signedArea(r) > 0).map((outer) => ({ outer, holes: [] as Ring[] }));
  for (const h of usable.filter((r) => signedArea(r) < 0)) {
    out.filter((p) => insideRing(p.outer, h[0][0], h[0][1]))
      .sort((a, b) => signedArea(a.outer) - signedArea(b.outer))[0]?.holes.push(h);
  }
  return out;
}

function geometry(pos: number[], normal?: number[], uv?: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  if (normal) g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  if (uv) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

/** Üst yüz ve (depth > 0 ise) dışa bakan yan duvarlar. */
export function solid(rings: Ring[], depth: number): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const put = (p: Pt, y: number, nx: number, ny: number, nz: number) => {
    pos.push(toX(p[0]), y, toZ(p[1]));
    nor.push(nx, ny, nz);
    uv.push(p[0] / 256, p[1] / 256);
  };
  for (const { outer, holes } of polygons(rings)) {
    const vec = (r: Ring) => r.map(([x, y]) => new Vector2(x, y));
    const all = [outer, ...holes].flat();
    for (const [i, j, k] of ShapeUtils.triangulateShape(vec(outer), holes.map(vec))) {
      const [a, b, c] = [all[i], all[j], all[k]];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      for (const p of cross > 0 ? [a, c, b] : [a, b, c]) put(p, 0, 0, 1, 0); // hepsi yukarı baksın
    }
    if (depth > 0) {
      for (const ring of [outer, ...holes]) {
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const nx = (q[1] - p[1]) / len;
          const nz = -(q[0] - p[0]) / len;
          for (const [v, y] of [[p, 0], [q, 0], [p, -depth], [q, 0], [q, -depth], [p, -depth]] as [Pt, number][]) put(v, y, nx, 0, nz);
        });
      }
    }
  }
  return geometry(pos, nor, uv);
}

/**
 * Halkanın iç (inward) ve dış (outward) yanında şerit. WebGL çizgileri her telefonda 1 piksel kaldığı için gerekir.
 * Köşelerde iki kenarın ortak yönü kullanılır; smooth, girintili kıyılarda yönü komşu noktalara yayarak dikenleri önler.
 */
export function ribbon(rings: Ring[], inward: number, outward = 0, { closed = true, smooth = 0 } = {}): BufferGeometry {
  const pos: number[] = [];
  for (const raw of rings) {
    const r = raw.filter((p, i) => i === 0 || p[0] !== raw[i - 1][0] || p[1] !== raw[i - 1][1]);
    const n = r.length;
    if (n < 2) continue;
    const at = (i: number) => (closed ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));
    const edge = r.map((p, i) => {
      const q = r[at(i + 1)];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return len ? [-(q[1] - p[1]) / len, (q[0] - p[0]) / len] : [0, 0];
    });
    const side = r.map((_, i) => {
      let x = 0;
      let y = 0;
      for (let k = -1 - smooth; k <= smooth; k++) { x += edge[at(i + k)][0]; y += edge[at(i + k)][1]; }
      const len = Math.hypot(x, y);
      if (len < 1e-6) return edge[i];
      // Sivri köşede şerit incelmesin, ama iğne gibi de uzamasın
      const miter = smooth ? 1 : Math.min(1.5, 2 / len);
      return [(x / len) * miter, (y / len) * miter];
    });
    const put = (i: number, w: number) => pos.push(toX(r[i][0] + side[i][0] * w), 0, toZ(r[i][1] + side[i][1] * w));
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = at(i + 1);
      put(i, -outward); put(j, -outward); put(j, inward);
      put(i, -outward); put(j, inward); put(i, inward);
    }
  }
  return geometry(pos);
}

/** Deniz geçişleri için kesik çizgi: her yol eşit parçalara bölünür, uçlarda çizgi kalır. */
export function dashes(routes: [Pt, Pt][], dash = 5, width = 1.3): BufferGeometry {
  return ribbon(routes.flatMap(([p, q]) => {
    const n = Math.max(1, Math.round((Math.hypot(q[0] - p[0], q[1] - p[1]) / dash + 1) / 2)) * 2 - 1;
    const at = (k: number): Pt => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n];
    return Array.from({ length: (n + 1) / 2 }, (_, i) => [at(i * 2), at(i * 2 + 1)]);
  }), width, width, { closed: false });
}

export interface Land { id: string; rings: Ring[]; box: [number, number, number, number]; area: number }

export const LANDS: Land[] = REGIONS.map((r) => {
  const rings = parsePath(r.d);
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  return {
    id: r.id, rings, area: rings.reduce((s, x) => s + Math.abs(signedArea(x)), 0),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
  };
});

const holds = (l: Land, x: number, y: number) =>
  x >= l.box[0] && y >= l.box[1] && x <= l.box[2] && y <= l.box[3] && l.rings.some((r) => insideRing(r, x, y));

/** Haritadaki bir noktanın bölgesi; deniz ya da oynanmayan toprak ise null. */
export const regionAt = (x: number, y: number): string | null => LANDS.find((l) => holds(l, x, y))?.id ?? null;

/** Oynanabilir toprakların çerçevesi: genel bakış buna göre ortalanır. */
export const BOUNDS = {
  x0: Math.min(...LANDS.map((l) => l.box[0])), y0: Math.min(...LANDS.map((l) => l.box[1])),
  x1: Math.max(...LANDS.map((l) => l.box[2])), y1: Math.max(...LANDS.map((l) => l.box[3])),
};

/** Ağaç ve dağların yerleri: her açılışta aynı, bölge merkezinden (yazı ve kale) ve sınırdan uzak. */
export function scatter(land: Land, center: Pt, count: number, gap = 5): Pt[] {
  let s = [...land.id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const out: Pt[] = [];
  const [x0, y0, x1, y1] = land.box;
  for (let i = 0; i < count * 14 && out.length < count; i++) {
    const [x, y] = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
    if (Math.abs(x - center[0]) < 26 && Math.abs(y - center[1]) < 20) continue;
    if ([[0, 0], [gap, 0], [-gap, 0], [0, gap], [0, -gap]].every(([a, b]) => holds(land, x + a, y + b))) out.push([x, y]);
  }
  return out;
}
