/** Ağaçlar ve dağlar: kodla üretilir, indirilen dosya yoktur. Boyları model dosyasındaki parçalarla aynı birimdedir (1 = 4 birim). */
import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, PlaneGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { join } from './paint';

const random = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const [a, b, v] = [new Color(), new Color(), new Vector3()];

/** Alttan üste iki renk arasında boyar; alfa her zaman 0: ağaç sancak rengi almaz. */
function shade(g: BufferGeometry, low: string, high: string, y0: number, y1: number, alpha = 0): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.attributes.position;
  a.set(low);
  b.set(high);
  const out: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    out.push(a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k, alpha);
  }
  flat.setAttribute('color', new Float32BufferAttribute(out, 4));
  flat.deleteAttribute('uv');
  return flat;
}

/** Çam: etekleri yamuk dört kat; her katın altı gölgeli, ucu açık. */
export function pine(): BufferGeometry {
  const rnd = random(4);
  const parts = [shade(new CylinderGeometry(0.02, 0.032, 0.14, 5, 1, true).translate(0, 0.05, 0), '#3d2a1b', '#6b4a2e', 0, 0.12)];
  for (let i = 0; i < 4; i++) {
    const [r, h, y] = [0.17 - i * 0.036, 0.2 - i * 0.018, 0.1 + i * 0.105];
    const g = new ConeGeometry(r, h, 9, 1, true);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const j = 0.84 + ((k % 9) % 2) * 0.24 + rnd() * 0.05; p.setXYZ(k, p.getX(k) * (k % 10 === 9 ? 0.84 : j), p.getY(k) - ((k % 9) % 2) * 0.022, p.getZ(k) * (k % 10 === 9 ? 0.84 : j)); }
    g.computeVertexNormals();
    parts.push(shade(g.rotateY(i * 0.9).translate((rnd() - 0.5) * 0.012, y + h / 2, (rnd() - 0.5) * 0.012), '#17351f', i > 2 ? '#6f9a4c' : '#4f8242', y - 0.01, y + h));
  }
  return join(parts);
}

/** Yapraklı ağaç: üst üste binen topak topak taç; ışık tepeden vurmuş gibi boyanır. */
export function oak(detail = 1, tall = 1, seed = 9): BufferGeometry {
  const rnd = random(seed);
  const parts = [shade(new CylinderGeometry(0.018, 0.034, 0.2, 5, 1, true).translate(0, 0.08, 0), '#46311f', '#7a5a3a', 0, 0.16)];
  for (const [x, y, z, r] of [[0, 0.3, 0, 0.13], [0.09, 0.22, 0.03, 0.095], [-0.08, 0.22, 0.055, 0.105], [0.01, 0.22, -0.09, 0.095]]) {
    const g = mergeVertices(new IcosahedronGeometry(detail ? r : r * 1.12, detail).deleteAttribute('uv').deleteAttribute('normal'));
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const j = 0.86 + rnd() * 0.3; p.setXYZ(k, p.getX(k) * j + x, p.getY(k) * j * 0.86 * tall + y * tall, p.getZ(k) * j + z); }
    g.computeVertexNormals();
    parts.push(shade(g, '#234218', '#86ad4b', 0.13 * tall, 0.42 * tall));
  }
  return join(parts);
}

/** Servi: ince, uzun; Akdeniz kıyıları. */
export function cypress(): BufferGeometry {
  const g = new CylinderGeometry(0.008, 0.05, 0.44, 7, 5, true);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const t = p.getY(k) / 0.44 + 0.5; const w = (0.35 + Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI) * 1.15) * (1 + ((k * 7) % 3) * 0.07); p.setXYZ(k, (p.getX(k) / (0.05 - 0.042 * t)) * 0.05 * w * (1 - t * 0.55), p.getY(k), (p.getZ(k) / (0.05 - 0.042 * t)) * 0.05 * w * (1 - t * 0.55)); }
  g.computeVertexNormals();
  return join([shade(new CylinderGeometry(0.014, 0.018, 0.08, 5, 1, true).translate(0, 0.03, 0), '#46311f', '#6d4e31', 0, 0.08), shade(g.translate(0, 0.28, 0), '#1d3a20', '#5c8444', 0.06, 0.5)]);
}

/** Hurma: eğik gövde, aşağı kıvrılan yapraklar. */
export function palm(): BufferGeometry {
  const trunk = new CylinderGeometry(0.014, 0.024, 0.34, 6, 4, true).translate(0, 0.17, 0);
  const t = trunk.attributes.position;
  for (let k = 0; k < t.count; k++) t.setX(k, t.getX(k) + (t.getY(k) / 0.34) ** 2 * 0.06);
  trunk.computeVertexNormals();
  const parts = [shade(trunk, '#5b4227', '#a07a4b', 0, 0.34)];
  for (let i = 0; i < 9; i++) {
    const leaf = new PlaneGeometry(0.2, 0.062, 4, 1).rotateX(-Math.PI / 2).translate(0.1, 0, 0);
    const p = leaf.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k) / 0.2; p.setY(k, 0.05 * Math.sin(x * 2.4) - x * x * 0.115 - Math.abs(p.getZ(k)) * 0.5); p.setZ(k, p.getZ(k) * (0.35 + Math.sin(Math.min(1, x + 0.18) * Math.PI))); }
    leaf.computeVertexNormals();
    parts.push(shade(leaf.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.2).translate(0.06, 0.34 + (i % 3) * 0.008, 0), '#39602a', '#93b552', 0.24, 0.38));
  }
  return join(parts);
}

/** Dağ: sırtları ve oyukları olan bir yükselti; eteği toprağa karışır, dik yüzü kaya, tepesi kar. */
export function mountain(seed: number, snow: number, dry = false, N = 18): BufferGeometry {
  const rnd = random(seed);
  const R = 0.3;
  const g = new PlaneGeometry(R * 2, R * 2, N, N).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const peaks = Array.from({ length: 4 }, (_, i) => ({ x: i ? (rnd() - 0.5) * 0.3 : 0, z: i ? (rnd() - 0.5) * 0.3 : 0, h: i ? 0.16 + rnd() * 0.14 : 0.4, w: i ? 0.13 : 0.2 }));
  const wave = Array.from({ length: 6 }, () => [rnd() * 6, rnd() * 6]);
  const height = (x: number, z: number) => {
    const d = Math.hypot(x, z) / R;
    let y = 0;
    for (const q of peaks) { const e = Math.hypot(x - q.x, z - q.z) / q.w; const spin = Math.atan2(z - q.z, x - q.x); y = Math.max(y, q.h * Math.max(0, 1 - e * (0.8 + 0.2 * Math.sin(spin * 5 + wave[0][0]) + 0.1 * Math.sin(spin * 11 + wave[1][0])))); }
    y += (Math.sin(x * 34 + wave[2][0]) * Math.cos(z * 31 + wave[2][1]) + Math.sin(x * 71 + z * 23 + wave[3][0]) * 0.55) * 0.022 * Math.min(1, y * 9);
    return y * Math.max(0, 1 - d ** 5) - 0.012 * (d > 0.93 ? 1 : 0);
  };
  for (let k = 0; k < p.count; k++) { const jx = p.getX(k) + (rnd() - 0.5) * 0.014; const jz = p.getZ(k) + (rnd() - 0.5) * 0.014; p.setXYZ(k, jx, height(jx, jz), jz); }
  const flat = g.toNonIndexed();
  // Haritaya değmeyen düz üçgenler atılır: eteğin kenarı kare görünmez
  const q = flat.attributes.position;
  const keep: number[] = [];
  for (let k = 0; k < q.count; k += 3) if (Math.max(q.getY(k), q.getY(k + 1), q.getY(k + 2)) > 0.004) for (let i = 0; i < 3; i++) keep.push(q.getX(k + i), q.getY(k + i), q.getZ(k + i));
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(keep, 3));
  out.computeVertexNormals();
  const n = out.attributes.normal;
  const colors: number[] = [];
  const [rockLow, rockHigh, moss, white] = (dry ? ['#8a6a48', '#c9a578', '#b9945f', '#f4f8fc'] : ['#6b6258', '#a59a8a', '#66743f', '#f4f8fc']).map((c) => new Color(c));
  for (let k = 0; k < n.count; k += 3) {
    v.set(n.getX(k), n.getY(k), n.getZ(k));
    const y = (keep[k * 3 + 1] + keep[k * 3 + 4] + keep[k * 3 + 7]) / 3;
    a.copy(rockLow).lerp(rockHigh, Math.min(1, y * 2.6 + rnd() * 0.25));
    if (y < 0.12) a.lerp(moss, Math.max(0, 1 - y / 0.12) * (v.y > 0.45 ? 0.95 : 0.6));
    if (y > snow + (rnd() - 0.5) * 0.05 && v.y > 0.34) a.lerp(white, 0.94);
    for (let i = 0; i < 3; i++) colors.push(a.r, a.g, a.b, 0);
  }
  out.setAttribute('color', new Float32BufferAttribute(colors, 4));
  return out;
}
