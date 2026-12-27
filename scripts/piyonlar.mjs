/**
 * Altı devletin askerini kurar: public/models/piyonlar.glb
 *   node scripts/piyonlar.mjs <Knight/Rogue/Barbarian/Mage.glb klasörü>
 * Gövde ve hareketler KayKit Adventurers 1.0'dan (CC0); börk, sarık, taç, şapka ve silahlar burada çizilir.
 * Altı asker tek iskeleti ve dört hareketi paylaşır. Renkler köşelerdedir; alfası 1 olan köşe sancağın rengini alır.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as T from 'three';
import { png } from './png.mjs';

const dir = process.argv[2];
const OUT = 'public/models/piyonlar.glb';
const CLIPS = { Walking_A: 'yuru', Idle: 'dur', '1H_Melee_Attack_Chop': 'vur', Cheer: 'sevin' };
const BONES = 23; // sonrakiler yalnızca Blender'da işe yarayan yardımcı eklemler
const SCALE = 4; // köşeler [-1, 1] aralığına sığsın

const linear = (c) => (c <= 10.3 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function hsv([r, g, b]) {
  const m = Math.max(r, g, b);
  const d = m - Math.min(r, g, b);
  const h = !d ? 0 : m === r ? ((g - b) / d + 6) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, m ? d / m : 0, m / 255];
}

function load(name) {
  const b = fs.readFileSync(path.join(dir, `${name}.glb`));
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n));
  const bin = b.subarray(28 + n);
  const acc = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const [size, get] = { 5126: [4, 'readFloatLE'], 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'] }[a.componentType];
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: w }, (_, c) => bin[get](at + k * (v.byteStride ?? w * size) + c * size)));
  };
  const img = g.bufferViews[g.images[0].bufferView];
  return { g, acc, color: png(bin.subarray(img.byteOffset ?? 0, (img.byteOffset ?? 0) + img.byteLength)) };
}
const packs = Object.fromEntries(['Knight', 'Rogue', 'Barbarian', 'Mage'].map((n) => [n, load(n)]));
const rig = packs.Knight;
const joints = rig.g.skins[0].joints.slice(0, BONES);
const bone = (name) => joints.findIndex((j) => rig.g.nodes[j].name === name);
const inverse = rig.acc(rig.g.skins[0].inverseBindMatrices).slice(0, BONES);
const bind = (name) => new T.Matrix4().fromArray(inverse[bone(name)]).invert();

// ---------- parçalar: { p, n, c: [r, g, b] | 'team', j, w } köşeleri ve üçgenler ----------
const part = () => ({ V: [], F: [] });
function append(out, m) { const k = out.V.length; out.V.push(...m.V); out.F.push(...m.F.map((i) => i + k)); }

/** Paketten bir parça. `paint(renk)` yeni rengi ya da 'team' döndürür. */
function take(pack, mesh, paint) {
  const { g, acc, color } = packs[pack];
  const i = g.nodes.findIndex((n) => n.name === mesh);
  const node = g.nodes[i];
  const out = part();
  // Kemiğe asılı parçalar (miğfer, kılıç) bağlanma duruşuna taşınır
  let holder = null;
  let m = null;
  if (node.skin === undefined) {
    holder = g.nodes.find((n) => n.children?.includes(i)).name;
    m = bind(holder).multiply(new T.Matrix4().compose(new T.Vector3(...(node.translation ?? [0, 0, 0])), new T.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new T.Vector3(1, 1, 1)));
  }
  for (const q of g.meshes[node.mesh].primitives) {
    const [pos, nor, uv] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => acc(q.attributes[k]));
    const [J, W] = m ? [null, null] : [acc(q.attributes.JOINTS_0), acc(q.attributes.WEIGHTS_0)];
    const base = out.V.length;
    pos.forEach((p, k) => {
      const v = new T.Vector3(...p);
      const d = new T.Vector3(...nor[k]);
      if (m) { v.applyMatrix4(m); d.transformDirection(m); }
      out.V.push({ p: v.toArray(), n: d.toArray(), c: paint(color(...uv[k])), j: m ? [bone(holder), 0, 0, 0] : J[k], w: m ? [1, 0, 0, 0] : W[k] });
    });
    out.F.push(...acc(q.indices).flat().map((x) => x + base));
  }
  return out;
}
/** Kodla çizilen parça, bir kemiğin kendi eksenlerinde. */
function made(holder, geometry, color) {
  const g = geometry.clone().applyMatrix4(bind(holder));
  const [p, n] = [g.attributes.position, g.attributes.normal];
  const V = Array.from({ length: p.count }, (_, i) => ({
    p: [p.getX(i), p.getY(i), p.getZ(i)], n: [n.getX(i), n.getY(i), n.getZ(i)], c: color === 'team' ? { team: 0.75 } : hex(color), j: [bone(holder), 0, 0, 0], w: [1, 0, 0, 0],
  }));
  return { V, F: g.index ? [...g.index.array] : V.map((_, i) => i) };
}
/** Bir eğri boyunca yassı ya da yuvarlak boru: börkün arkası, tüy, eğri kılıç. */
function sweep(points, rx, rz, { sides = 8, steps = 12 } = {}) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const at = (r, t) => (typeof r === 'function' ? r(t) : r);
  const pos = [];
  const ix = [];
  const X = new T.Vector3(1, 0, 0);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPoint(t);
    const side = new T.Vector3().crossVectors(curve.getTangent(t), X).normalize();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const q = c.clone().addScaledVector(X, Math.cos(a) * at(rx, t)).addScaledVector(side, Math.sin(a) * at(rz, t));
      pos.push(q.x, q.y, q.z);
      if (i < steps) { const [a0, a1] = [i * sides + k, i * sides + ((k + 1) % sides)]; ix.push(a0, a1, a0 + sides, a1, a1 + sides, a0 + sides); }
    }
  }
  for (const end of [0, steps * sides]) for (let k = 1; k < sides - 1; k++) ix.push(...(end ? [end, end + k, end + k + 1] : [0, k + 1, k]));
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  // Yüzler dışa baksın
  const probe = g.toNonIndexed().attributes.position;
  let vol = 0;
  const [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < probe.count; i += 3) vol += a.fromBufferAttribute(probe, i).dot(b.fromBufferAttribute(probe, i + 1).cross(c.fromBufferAttribute(probe, i + 2)));
  if (vol < 0) { const f = g.index.array; for (let i = 0; i < f.length; i += 3) [f[i], f[i + 1]] = [f[i + 1], f[i]]; }
  g.computeVertexNormals();
  return g;
}
const cyl = (top, bottom, h, y, seg = 16) => new T.CylinderGeometry(top, bottom, h, seg).translate(0, y, 0);
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new T.SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(x, y, z);
const ring = (r, tube, y, flat = 1) => new T.TorusGeometry(r, tube, 8, 20).rotateX(Math.PI / 2).scale(1, flat, 1).translate(0, y, 0);

// ---------- renkler ----------
const keep = (c) => c;
const GOLD = '#e2b23c';
/** Kumaş rengini sancağa, istenirse gri süsleri altına çevirir. */
const cloth = (hues, trim) => (c) => {
  const [h, s, v] = hsv(c);
  if (s > 0.22 && hues.some(([a, b]) => h >= a && h <= b)) return { team: v };
  if (trim && s < 0.2 && v > 0.35) return hex(trim).map((x) => x * Math.min(1, v * 1.25));
  return c;
};
const purple = [[215, 345]];
const green = [[95, 185]];
const blue = [[185, 255]];
const red = [[340, 360], [0, 8]];
/** Saç, sakal ve kaş: gri ya da sarı tonlar verilen renge döner; ten ve göz kalır. */
const hair = (to, test) => (c) => { const [h, s, v] = hsv(c); return test(h, s, v) ? hex(to).map((x) => Math.min(255, x * (0.55 + v * 0.75))) : c; };
const grey = (h, s, v) => s < 0.2 && v > 0.25 && v < 0.8;
const blond = (h, s, v) => h > 28 && h < 50 && s > 0.3 && v > 0.45;

const limbs = (out, pack, paint, body = true) => { for (const p of [...(body ? ['Body'] : []), 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight']) append(out, take(pack, `${pack}_${p}`, paint)); };
const moustache = (out, color, w = 0.17) => { for (const s of [-1, 1]) append(out, made('head', sweep([[0.02 * s, 0.3, 0.55], [w * 0.6 * s, 0.28, 0.55], [w * 1.35 * s, 0.34, 0.49]], (t) => 0.05 * (1 - t * 0.75), (t) => 0.06 * (1 - t * 0.75), { sides: 6, steps: 5 }), color)); };
/** Eğri kılıç: kabza, balçak ve yay gibi çelik. */
function sabre(out, length = 1.3) {
  append(out, made('handslot.r', cyl(0.05, 0.05, 0.42, -0.08, 8), '#3a2417'));
  append(out, made('handslot.r', new T.BoxGeometry(0.1, 0.07, 0.42).translate(0, 0.14, 0), GOLD));
  append(out, made('handslot.r', sweep([[0, 0.15, 0], [0, 0.15 + length * 0.45, 0.03], [0, 0.15 + length * 0.8, -0.13], [0, 0.15 + length, -0.36]], 0.028, (t) => (t < 0.7 ? 0.085 + t * 0.03 : 0.106 * (1 - (t - 0.7) / 0.32)), { sides: 6, steps: 10 }), '#dfe5ea'));
}
function roundShield(out, boss = GOLD) {
  append(out, take('Knight', 'Round_Shield', (c) => { const [, s, v] = hsv(c); return s < 0.25 ? (v > 0.6 ? hex(boss) : c) : c; }));
  append(out, made('handslot.l', new T.CylinderGeometry(0.36, 0.36, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0.02, 0.27), 'team'));
  append(out, made('handslot.l', ball(0.11, 0, 0.02, 0.3, 1, 1, 0.6), boss));
}

// ---------- askerler ----------
const PAWNS = {
  /** Yeniçeri: keçe börk (yatırtması arkaya düşer), altın kaşıklık, kaftan, kılıç. */
  ottoman(o) {
    limbs(o, 'Mage', cloth(purple, GOLD));
    append(o, take('Knight', 'Knight_Head', hair('#33231a', blond)));
    moustache(o, '#2a1c14', 0.2);
    append(o, made('head', cyl(0.565, 0.575, 0.2, 0.74, 20), GOLD));
    append(o, made('head', cyl(0.5, 0.555, 0.5, 1.07, 20), '#f4efe2'));
    append(o, made('head', sweep([[0, 1.18, 0.02], [0, 1.5, -0.08], [0, 1.52, -0.42], [0, 1.1, -0.68], [0, 0.55, -0.76], [0, 0.18, -0.74]], (t) => 0.5 - t * 0.1, (t) => (t < 0.3 ? 0.42 - t * 0.9 : 0.15 - (t - 0.3) * 0.06), { sides: 12, steps: 14 }), '#f4efe2'));
    append(o, made('head', cyl(0.07, 0.05, 0.42, 1.02, 8).translate(0, 0, 0.56), GOLD));
    append(o, made('head', sweep([[0, 1.2, 0.56], [0, 1.6, 0.6], [0, 1.85, 0.45]], (t) => 0.07 * Math.sin(0.5 + t * 2.4), 0.03, { sides: 6, steps: 8 }), '#b3202c'));
    sabre(o);
    roundShield(o);
  },
  /** Memlük süvarisi: sarıklı sivri miğfer, mızrak ve kalkan. */
  mamluk(o) {
    limbs(o, 'Barbarian', cloth(blue, GOLD));
    append(o, take('Barbarian', 'Barbarian_Head', hair('#2b1d14', grey)));
    append(o, made('head', ring(0.45, 0.17, 0.78, 0.95), '#f6f1e4'));
    append(o, made('head', ring(0.36, 0.16, 0.95, 0.9), '#ece4d0'));
    append(o, made('head', cyl(0.05, 0.4, 0.55, 1.2, 14), '#c9d0d6'));
    append(o, made('head', cyl(0.02, 0.05, 0.3, 1.6, 8), GOLD));
    append(o, made('head', ball(0.08, 0, 0.92, 0.52), '#b3202c'));
    append(o, take('Rogue', 'Rogue_Cape', cloth(green)));
    append(o, made('handslot.r', cyl(0.04, 0.045, 3, 0.45, 8), '#6b4426'));
    append(o, made('handslot.r', new T.ConeGeometry(0.11, 0.42, 6).scale(1, 1, 0.45).translate(0, 2.12, 0), '#dfe5ea'));
    append(o, made('handslot.r', new T.BoxGeometry(0.03, 0.3, 0.62).translate(0, 1.66, -0.33), 'team'));
    roundShield(o);
  },
  /** Kızılbaş: beyaz sarıktan yükselen on iki dilimli kırmızı taç. */
  safavid(o) {
    limbs(o, 'Rogue', cloth(green, GOLD));
    append(o, take('Barbarian', 'Barbarian_Head', hair('#1f1713', grey)));
    append(o, made('head', ring(0.43, 0.2, 0.8, 0.95), '#f6f1e4'));
    append(o, made('head', ring(0.3, 0.2, 0.98, 0.9), '#ebe3cf'));
    append(o, made('head', cyl(0.13, 0.2, 0.95, 1.5, 12), '#c01f2e'));
    append(o, made('head', ball(0.13, 0, 1.98, 0), '#c01f2e'));
    append(o, made('head', sweep([[0.2, 1.0, 0.46], [0.3, 1.45, 0.5], [0.45, 1.7, 0.36]], (t) => 0.09 * Math.sin(0.4 + t * 2.5), 0.03, { sides: 6, steps: 8 }), '#f7f7f2'));
    append(o, made('head', ball(0.07, 0.2, 0.98, 0.54), '#3fb6c9'));
    sabre(o, 1.45);
    roundShield(o);
  },
  /** Şövalye: tam zırh, sorguçlu miğfer, pelerin. */
  habsburg(o) {
    limbs(o, 'Knight', cloth(red));
    append(o, take('Knight', 'Knight_Head', keep));
    append(o, take('Knight', 'Knight_Helmet', keep));
    append(o, take('Knight', 'Knight_Cape', cloth(red)));
    append(o, made('head', sweep([[0, 1.15, 0.1], [0, 1.65, 0], [0, 1.75, -0.45], [0, 1.35, -0.85]], (t) => 0.13 * Math.sin(0.5 + t * 2.3), (t) => 0.17 * Math.sin(0.5 + t * 2.3), { sides: 8, steps: 12 }), '#c3202e'));
    append(o, take('Knight', '1H_Sword', keep));
    append(o, take('Knight', 'Badge_Shield', (c) => { const [h, s, v] = hsv(c); return s > 0.3 && (h < 40 || h > 330) ? { team: v } : c; }));
  },
  /** Silahşor: geniş kenarlı tüylü şapka, pelerin, ince kılıç. */
  france(o) {
    limbs(o, 'Mage', cloth(purple, '#f3ecd8'));
    append(o, take('Rogue', 'Rogue_Head', hair('#4a2d1a', (h, s, v) => h > 5 && h < 22 && s > 0.45 && v < 0.75)));
    append(o, take('Mage', 'Mage_Cape', cloth(purple)));
    moustache(o, '#3a2214', 0.17);
    const brim = new T.CylinderGeometry(0.98, 0.98, 0.06, 24, 1);
    const b = brim.attributes.position;
    for (let i = 0; i < b.count; i++) { const x = b.getX(i); const z = b.getZ(i); b.setY(i, b.getY(i) + (x > 0.3 ? (x - 0.3) ** 2 * 0.75 : 0) - Math.max(0, z) * 0.06); }
    brim.computeVertexNormals();
    append(o, made('head', brim.translate(0, 0.8, 0), '#2a2430'));
    append(o, made('head', cyl(0.46, 0.53, 0.42, 1.02, 18), '#2a2430'));
    append(o, made('head', cyl(0.545, 0.555, 0.1, 0.88, 18), GOLD));
    append(o, made('head', sweep([[0.5, 0.95, 0.2], [0.62, 1.4, 0.05], [0.55, 1.5, -0.45], [0.45, 1.15, -0.95]], (t) => 0.13 * Math.sin(0.4 + t * 2.5), (t) => 0.14 * Math.sin(0.4 + t * 2.5), { sides: 7, steps: 12 }), '#fbfaf5'));
    append(o, made('handslot.r', cyl(0.04, 0.04, 0.36, -0.06, 8), '#3a2417'));
    append(o, made('handslot.r', new T.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI).translate(0, 0.22, 0), GOLD));
    append(o, made('handslot.r', new T.ConeGeometry(0.045, 1.5, 6).translate(0, 0.9, 0), '#e6ebef'));
  },
  /** Strelets: kürklü başlık, uzun kaftan, hilal ağızlı baltası (berdiş). */
  russia(o) {
    limbs(o, 'Mage', cloth(purple, '#7a5a3d'));
    append(o, take('Barbarian', 'Barbarian_Head', hair('#8a5a30', grey)));
    append(o, made('head', ring(0.48, 0.16, 0.76, 1.1), '#5b3d28'));
    append(o, made('head', cyl(0.3, 0.52, 0.5, 1.06, 16), 'team'));
    append(o, made('head', ball(0.3, 0, 1.3, 0, 1, 0.55, 1), 'team'));
    append(o, made('head', ball(0.09, 0, 1.48, 0), '#5b3d28'));
    append(o, made('chest', ring(0.33, 0.11, 0.24, 0.9), '#5b3d28'));
    append(o, take('Mage', 'Mage_Cape', cloth(purple)));
    append(o, made('handslot.r', cyl(0.045, 0.05, 2.7, 0.35, 8), '#6b4426'));
    const s = new T.Shape();
    s.moveTo(-0.02, 0); s.quadraticCurveTo(0.42, 0.1, 0.34, 0.95); s.quadraticCurveTo(0.2, 0.62, -0.02, 0.62);
    append(o, made('handslot.r', new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 6 }).rotateY(-Math.PI / 2).translate(0.025, 0.95, 0), '#dfe5ea'));
  },
};

// ---------- dosya ----------
const chunks = [];
let size = 0;
const views = [];
const accessors = [];
function push(buf, target, stride) {
  const pad = (4 - (buf.length % 4)) % 4;
  chunks.push(buf, Buffer.alloc(pad));
  views.push({ buffer: 0, byteOffset: size, byteLength: buf.length, ...(target ? { target } : {}), ...(stride ? { byteStride: stride } : {}) });
  size += buf.length + pad;
  return views.length - 1;
}
const meshes = [];
for (const [name, build] of Object.entries(PAWNS)) {
  const o = part();
  build(o);
  const team = o.V.filter((v) => v.c.team !== undefined);
  const mean = team.reduce((s, v) => s + v.c.team ** 2.2, 0) / team.length;
  const index = new Map();
  const list = [];
  const ix = o.F.map((i) => {
    const v = o.V[i];
    const l = v.c.team === undefined ? 0 : Math.min(1, Math.max(0.35, (0.75 * v.c.team ** 2.2) / mean));
    const c = l ? [l, l, l, 1] : [...v.c.map(linear), 0];
    // Ağırlıklar bayta yuvarlanınca toplamı 255 kalmalı
    const w = v.w.map((x) => Math.round(x * 255));
    w[w.indexOf(Math.max(...w))] += 255 - w.reduce((a, b) => a + b, 0);
    const j = v.j.map((x, k) => (w[k] ? x : 0));
    if (j.some((x) => x >= BONES)) throw new Error(`${name}: atılan ekleme bağlı köşe`);
    const row = [...v.p.map((x) => Math.round((x / SCALE) * 32767)), ...v.n.map((x) => Math.round(x * 127)), ...c.map((x) => Math.round(x * 255)), ...j, ...w];
    const k = row.join();
    if (!index.has(k)) { index.set(k, list.length); list.push(row); }
    return index.get(k);
  });
  const buf = Buffer.alloc(list.length * 24);
  list.forEach((r, i) => {
    for (let a = 0; a < 3; a++) { buf.writeInt16LE(r[a], i * 24 + a * 2); buf.writeInt8(r[3 + a], i * 24 + 8 + a); }
    for (let a = 0; a < 12; a++) buf.writeUInt8(r[6 + a], i * 24 + 12 + a);
  });
  const vb = push(buf, 34962, 24);
  const ib = push(Buffer.from(new Uint16Array(ix).buffer), 34963);
  const at = accessors.length;
  const ends = (f) => [0, 1, 2].map((a) => list.reduce((m, r) => f(m, r[a]), list[0][a]));
  accessors.push(
    { bufferView: vb, byteOffset: 0, componentType: 5122, normalized: true, count: list.length, type: 'VEC3', min: ends(Math.min), max: ends(Math.max) },
    { bufferView: vb, byteOffset: 8, componentType: 5120, normalized: true, count: list.length, type: 'VEC3' },
    { bufferView: vb, byteOffset: 12, componentType: 5121, normalized: true, count: list.length, type: 'VEC4' },
    { bufferView: vb, byteOffset: 16, componentType: 5121, count: list.length, type: 'VEC4' },
    { bufferView: vb, byteOffset: 20, componentType: 5121, normalized: true, count: list.length, type: 'VEC4' },
    { bufferView: ib, componentType: 5123, count: ix.length, type: 'SCALAR' },
  );
  meshes.push({ name, primitives: [{ attributes: { POSITION: at, NORMAL: at + 1, COLOR_0: at + 2, JOINTS_0: at + 3, WEIGHTS_0: at + 4 }, indices: at + 5 }] });
  console.log(name.padEnd(10), ix.length / 3, 'üçgen', list.length, 'köşe');
}
// İskelet: kemikler 0..22, askerler 23..28
const nodes = joints.map((j) => {
  const { name, translation, rotation, children } = rig.g.nodes[j];
  const kids = (children ?? []).map((c) => joints.indexOf(c)).filter((c) => c >= 0);
  return { name, ...(translation ? { translation } : {}), ...(rotation ? { rotation } : {}), ...(kids.length ? { children: kids } : {}) };
});
meshes.forEach((m, i) => nodes.push({ name: m.name, mesh: i, skin: 0 }));
const grow = new T.Matrix4().makeScale(SCALE, SCALE, SCALE);
const ibm = Buffer.from(new Float32Array(inverse.flatMap((m) => new T.Matrix4().fromArray(m).multiply(grow).toArray())).buffer);
accessors.push({ bufferView: push(ibm), componentType: 5126, count: BONES, type: 'MAT4' });
const skin = { inverseBindMatrices: accessors.length - 1, joints: joints.map((_, i) => i), skeleton: 0 };

const times = new Map();
const animations = Object.entries(CLIPS).map(([from, name]) => {
  const a = rig.g.animations.find((x) => x.name === from);
  const samplers = [];
  const channels = [];
  for (const c of a.channels) {
    const node = joints.indexOf(c.target.node);
    if (node < 0 || c.target.path === 'scale') continue;
    const s = a.samplers[c.sampler];
    const v = rig.acc(s.output);
    const still = v.every((q) => q.every((x, k) => Math.abs(x - v[0][k]) < 1e-3));
    const rest = nodes[node][c.target.path] ?? (c.target.path === 'rotation' ? [0, 0, 0, 1] : [0, 0, 0]);
    if (still && v[0].every((x, k) => Math.abs(x - rest[k]) < 1e-3)) continue;
    const t = rig.acc(s.input).flat();
    const pick = still ? [0] : t.map((_, i) => i).filter((i) => i % 2 === 0 || i === t.length - 1); // 15 kare/sn yeter, arası yumuşatılır
    const key = pick.map((i) => t[i]).join();
    if (!times.has(key)) {
      const T0 = pick.map((i) => t[i]);
      accessors.push({ bufferView: push(Buffer.from(new Float32Array(T0).buffer)), componentType: 5126, count: T0.length, type: 'SCALAR', min: [T0[0]], max: [T0.at(-1)] });
      times.set(key, accessors.length - 1);
    }
    const rows = pick.map((i) => v[i]).flat();
    const rot = c.target.path === 'rotation';
    accessors.push({ bufferView: push(rot ? Buffer.from(new Int16Array(rows.map((x) => Math.round(x * 32767))).buffer) : Buffer.from(new Float32Array(rows).buffer)), componentType: rot ? 5122 : 5126, ...(rot ? { normalized: true } : {}), count: pick.length, type: rot ? 'VEC4' : 'VEC3' });
    samplers.push({ input: times.get(key), output: accessors.length - 1, interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node, path: c.target.path } });
  }
  return { name, samplers, channels };
});
const json = {
  asset: { version: '2.0', generator: 'scripts/piyonlar.mjs', copyright: 'KayKit Adventurers Character Pack 1.0, Kay Lousberg, CC0' },
  extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
  scene: 0, scenes: [{ nodes: [0, ...meshes.map((_, i) => BONES + i)] }], nodes, meshes, skins: [skin], animations, accessors, bufferViews: views, buffers: [{ byteLength: size }],
};
let j = Buffer.from(JSON.stringify(json));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
const head = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(t, 4, 'latin1'); return b; };
const top = Buffer.alloc(12);
top.write('glTF', 0, 'latin1'); top.writeUInt32LE(2, 4); top.writeUInt32LE(12 + 8 + j.length + 8 + size, 8);
fs.writeFileSync(OUT, Buffer.concat([top, head(j.length, 'JSON'), j, head(size, 'BIN\0'), ...chunks]));
console.log(OUT, Math.round(fs.statSync(OUT).size / 1024), 'KB');
