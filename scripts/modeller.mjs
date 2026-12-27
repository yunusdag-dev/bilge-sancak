/**
 * KayKit modellerini oyunun tek model dosyasına çevirir: public/models/harita.glb
 *   node scripts/modeller.mjs <indirilen .gltf/.bin/.png klasörü>
 * Kaynak ve lisans: ASSETS_LICENSES.md. Yapılanlar:
 * - Doku atılır, rengi köşelere yazılır (telefonda doku okuması ve ikinci malzeme olmaz).
 * - Mavi parçalar "sancak rengi" sayılır: köşe renginin alfa değeri 1 olur, oyunda sahibinin rengine boyanır.
 * - Her binanın uzaktan bakış için az üçgenli ikinci hali (-uzak) üretilir.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = process.argv[2];
const OUT = 'public/models/harita.glb';
// ad: [dosya, uzak hali için ızgara (0: üretme), yalnızca uzak hali mi]
const MODELS = {
  castle: ['building_castle_blue', 0.13], tower: ['building_tower_A_blue', 0.12], catapult: ['building_tower_catapult_blue', 0],
  homeA: ['building_home_A_blue', 0.09], homeB: ['building_home_B_blue', 0.09], church: ['building_church_blue', 0.09],
  market: ['building_market_blue', 0.09], windmill: ['building_windmill_blue', 0.09], ruin: ['building_destroyed', 0], tent: ['tent', 0],
  mountainA: ['mountain_A', 0], mountainB: ['mountain_B', 0], mountainC: ['mountain_C', 0],
  treeA: ['tree_single_A', 0], treeB: ['tree_single_B', 0.16, true], rock: ['rock_single_E', 0],
};

/** 8 bit, geçmeli olmayan PNG'yi okur. */
function png(file) {
  const b = fs.readFileSync(file);
  let w, h, type, plte;
  const idat = [];
  for (let p = 8; p < b.length;) {
    const n = b.readUInt32BE(p);
    const t = b.toString('latin1', p + 4, p + 8);
    const d = b.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error('desteklenmeyen PNG'); }
    if (t === 'PLTE') plte = d;
    if (t === 'IDAT') idat.push(d);
    p += n + 12;
  }
  const ch = { 2: 3, 3: 1, 6: 4 }[type];
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(w * h * ch);
  const row = w * ch;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const a = i >= ch ? px[y * row + i - ch] : 0;
      const u = y ? px[(y - 1) * row + i] : 0;
      const c = y && i >= ch ? px[(y - 1) * row + i - ch] : 0;
      const q = a + u - c;
      const [pa, pb, pc] = [Math.abs(q - a), Math.abs(q - u), Math.abs(q - c)];
      const add = [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f];
      px[y * row + i] = raw[y * (row + 1) + 1 + i] + add;
    }
  }
  return (u, v) => {
    const x = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * h)));
    const o = (y * w + x) * ch;
    return type === 3 ? [...plte.subarray(px[o] * 3, px[o] * 3 + 3)] : [px[o], px[o + 1], px[o + 2]];
  };
}
const color = png(path.join(dir, 'hexagons_medieval.png'));
const linear = (c) => (c <= 10.3 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
/** Paletteki mavi: sancak rengi. */
const isTeam = ([r, g, b]) => b > 90 && b - r > 40 && b >= g;

function read(name) {
  const g = JSON.parse(fs.readFileSync(path.join(dir, `${name}.gltf`)));
  const bin = fs.readFileSync(path.join(dir, `${name}.bin`));
  const acc = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const [size, get] = { 5126: [4, 'readFloatLE'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'] }[a.componentType];
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: n }, (_, c) => bin[get](at + k * (v.byteStride ?? n * size) + c * size)));
  };
  const V = [];
  const T = [];
  const parent = new Map(g.nodes.flatMap((n, i) => (n.children ?? []).map((c) => [c, i])));
  g.nodes.forEach((node, i) => {
    if (node.mesh === undefined) return;
    const off = [0, 0, 0];
    for (let k = i; k !== undefined; k = parent.get(k)) {
      if (g.nodes[k].rotation || g.nodes[k].scale || g.nodes[k].matrix) throw new Error(`${name}: dönüşlü düğüm`);
      (g.nodes[k].translation ?? []).forEach((t, a) => { off[a] += t; });
    }
    for (const p of g.meshes[node.mesh].primitives) {
      const base = V.length;
      const [pos, nor, uv] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => acc(p.attributes[k]));
      pos.forEach((q, k) => V.push({ p: q.map((x, a) => x + off[a]), n: nor[k], c: color(...uv[k]) }));
      const ix = acc(p.indices).flat();
      for (let k = 0; k < ix.length; k += 3) T.push([ix[k] + base, ix[k + 1] + base, ix[k + 2] + base]);
    }
  });
  return { V, T };
}

/** Köşeleri ızgara hücrelerinde birleştirir; yassılan üçgenler düşer. Uzaktan bakış için yeterli. */
function reduce({ V, T }, cell) {
  const key = (p) => p.map((x) => Math.round(x / cell)).join();
  const sum = new Map();
  for (const v of V) {
    const s = sum.get(key(v.p)) ?? [0, 0, 0, 0];
    v.p.forEach((x, a) => { s[a] += x; });
    s[3]++;
    sum.set(key(v.p), s);
  }
  const out = { V: V.map((v) => { const s = sum.get(key(v.p)); return { ...v, p: [s[0] / s[3], s[1] / s[3], s[2] / s[3]] }; }), T: [] };
  const seen = new Set();
  for (const t of T) {
    const k = t.map((i) => key(V[i].p));
    const id = [...k].sort().join('|');
    if (new Set(k).size < 3 || seen.has(id)) continue;
    seen.add(id);
    out.T.push(t);
  }
  return out;
}

const chunks = [];
let size = 0;
const views = [];
const accessors = [];
function push(buf, target, stride) {
  const pad = (4 - (buf.length % 4)) % 4;
  chunks.push(buf, Buffer.alloc(pad));
  views.push({ buffer: 0, byteOffset: size, byteLength: buf.length, target, ...(stride ? { byteStride: stride } : {}) });
  size += buf.length + pad;
  return views.length - 1;
}
const meshes = [];
function add(name, { V, T }) {
  const index = new Map();
  const list = [];
  const team = V.filter((v) => isTeam(v.c));
  const lum = (c) => 0.3 * linear(c[0]) + 0.59 * linear(c[1]) + 0.11 * linear(c[2]);
  const mean = team.reduce((s, v) => s + lum(v.c), 0) / (team.length || 1);
  const ix = T.flat().map((i) => {
    const v = V[i];
    const t = isTeam(v.c);
    const l = Math.min(1, Math.max(0.35, (0.72 * lum(v.c)) / mean)); // sancak renginin açık-koyu tonu kalır
    const c = t ? [l, l, l, 1] : [...v.c.map(linear), 0];
    const row = [...v.p.map((x) => Math.round((x / 4) * 32767)), ...v.n.map((x) => Math.round(x * 127)), ...c.map((x) => Math.round(x * 255))];
    const k = row.join();
    if (!index.has(k)) { index.set(k, list.length); list.push(row); }
    return index.get(k);
  });
  const buf = Buffer.alloc(list.length * 16);
  list.forEach((r, i) => {
    for (let a = 0; a < 3; a++) { buf.writeInt16LE(r[a], i * 16 + a * 2); buf.writeInt8(r[3 + a], i * 16 + 8 + a); }
    for (let a = 0; a < 4; a++) buf.writeUInt8(r[6 + a], i * 16 + 12 + a);
  });
  const vb = push(buf, 34962, 16);
  const ib = push(Buffer.from(new Uint16Array(ix).buffer), 34963);
  const at = accessors.length;
  const ends = (f) => [0, 1, 2].map((a) => list.reduce((m, r) => f(m, r[a]), list[0][a]));
  accessors.push(
    { bufferView: vb, byteOffset: 0, componentType: 5122, normalized: true, count: list.length, type: 'VEC3', min: ends(Math.min), max: ends(Math.max) },
    { bufferView: vb, byteOffset: 8, componentType: 5120, normalized: true, count: list.length, type: 'VEC3' },
    { bufferView: vb, byteOffset: 12, componentType: 5121, normalized: true, count: list.length, type: 'VEC4' },
    { bufferView: ib, componentType: 5123, count: ix.length, type: 'SCALAR' },
  );
  meshes.push({ name, primitives: [{ attributes: { POSITION: at, NORMAL: at + 1, COLOR_0: at + 2 }, indices: at + 3 }] });
  console.log(name.padEnd(16), String(T.length).padStart(5), 'üçgen', String(list.length).padStart(5), 'köşe', team.length ? 'sancaklı' : '');
}
for (const [name, [file, cell, farOnly]] of Object.entries(MODELS)) {
  const m = read(file);
  add(name, farOnly ? reduce(m, cell) : m);
  if (cell && !farOnly) add(`${name}-uzak`, reduce(m, cell));
}
const json = {
  asset: { version: '2.0', generator: 'scripts/modeller.mjs', copyright: 'KayKit Medieval Hexagon Pack 1.0, Kay Lousberg, CC0' },
  extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
  scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map((m, i) => ({ name: m.name, mesh: i, scale: [4, 4, 4] })),
  meshes, accessors, bufferViews: views, buffers: [{ byteLength: size }],
};
let j = Buffer.from(JSON.stringify(json));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
const head = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(t, 4, 'latin1'); return b; };
const top = Buffer.alloc(12);
top.write('glTF', 0, 'latin1'); top.writeUInt32LE(2, 4); top.writeUInt32LE(12 + 8 + j.length + 8 + size, 8);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([top, head(j.length, 'JSON'), j, head(size, 'BIN\0'), ...chunks]));
console.log(OUT, Math.round(fs.statSync(OUT).size / 1024), 'KB');
