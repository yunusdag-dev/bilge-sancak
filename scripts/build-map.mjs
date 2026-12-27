/**
 * Natural Earth il/eyalet sınırlarından Avrupa, Rusya, Orta Doğu ve Kuzey Afrika haritasını üretir
 * -> src/data/mapPaths.json
 *
 * İlk çalıştırmada kaynak veriyi (yaklaşık 42 MB, kamu malı) node_modules/.cache altına indirir.
 * Bölge tanımları: scripts/map-regions.mjs
 */
import fs from 'node:fs';
import { geoConicConformal } from 'd3-geo';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { merge, mergeArcs, neighbors } from 'topojson-client';
import polylabel from 'polylabel';
import { REGION_DEFS, SEA_LINKS } from './map-regions.mjs';
import { seaRoutes } from './sea-routes.mjs';

const WIDTH = 1600;
const PAD = 40;
const CACHE = 'node_modules/.cache/natural-earth';
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';

async function load(name) {
  const file = `${CACHE}/${name}.geojson`;
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const res = await fetch(`${BASE}/${name}.geojson`);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')).features;
}

const [provinces, lakes, rivers] = await Promise.all(
  ['ne_10m_admin_1_states_provinces', 'ne_50m_lakes', 'ne_50m_rivers_lake_centerlines'].map(load),
);

// ---- il -> bölge eşlemesi ----
const GROUPED = ['ESP', 'FRA', 'ITA', 'GBR'];
const keyOf = (p) => (GROUPED.includes(p.adm0_a3) ? p.region : p.name);
const rules = REGION_DEFS.flatMap((def) =>
  def.pick.map((sel) => {
    const [a3, list] = Array.isArray(sel) ? sel : [sel, null];
    const not = list?.startsWith('!') ?? false;
    const names = list ? new Set(list.replace(/^!/, '').split(',')) : null;
    return { id: def.id, a3, not, names, seen: new Set() };
  }),
);
function regionOf(p) {
  for (const rule of rules) {
    if (rule.a3 !== p.adm0_a3) continue;
    if (!rule.names) return rule.id;
    const hit = rule.names.has(keyOf(p)) || rule.names.has(p.name);
    if (hit) rule.seen.add(rule.names.has(keyOf(p)) ? keyOf(p) : p.name);
    if (hit !== rule.not) return rule.id;
  }
  return null;
}
// Listede olup oyuna alınmayan denizaşırı topraklar çizilmesin.
const OVERSEAS = /Guyane|Martinique|Guadeloupe|Réunion|Mayotte|Canary|Azores|Madeira|Svalbard|Bouvet/;

const polygonsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const inWindow = (poly) => {
  let minX = 999, maxX = -999, minY = 999, maxY = -999;
  for (const [x, y] of poly[0]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return minX > -30 && maxX < 100 && maxY > -5 && minY < 82;
};

const source = [];
for (const f of provinces) {
  const p = f.properties;
  if (OVERSEAS.test(`${p.region} ${p.name}`)) continue;
  const polys = polygonsOf(f.geometry).filter(inWindow);
  if (polys.length) source.push({ region: regionOf(p), polys });
}
for (const rule of rules) {
  const missing = [...(rule.names ?? [])].filter((n) => !rule.seen.has(n));
  // Sevastopol/Kırım veri setinde tek ülkeye yazılı olduğu için diğerinde bulunmaması normal.
  if (missing.length && rule.id !== 'crimea') console.warn(`! ${rule.id} (${rule.a3}) bulunamadı:`, missing.join(', '));
}

// ---- projeksiyon (oynanabilir topraklara göre ölçeklenir) ----
const playPoints = source.filter((s) => s.region).flatMap((s) => s.polys.flatMap((poly) => poly[0]));
const projection = geoConicConformal().rotate([-25, 0]).parallels([28, 58]).scale(1000).translate([0, 0]);
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (const c of playPoints) {
  const [x, y] = projection(c);
  minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
}
const k = (WIDTH - PAD * 2) / (maxX - minX);
const HEIGHT = Math.round((maxY - minY) * k + PAD * 2);
projection.scale(1000 * k).translate([PAD - minX * k, PAD - minY * k]);

const projectPoly = (poly) => poly.map((ring) => ring.map((c) => projection(c)));
const collection = {
  type: 'FeatureCollection',
  features: source.map((s) => ({
    type: 'Feature',
    properties: { region: s.region },
    geometry: { type: 'MultiPolygon', coordinates: s.polys.map(projectPoly) },
  })),
};

// ---- ortak sınırları koruyan sadeleştirme ----
let topo = presimplify(topology({ all: collection }, 1e5));
topo = simplify(topo, 0.6);
const geoms = topo.objects.all.geometries;
const byRegion = (id) => geoms.filter((g) => g.properties.region === id);

const num = (v) => Math.round(v * 10) / 10;
const ringArea = (ring) => Math.abs(ring.reduce((a, [x, y], i) => {
  const [px, py] = ring[(i || ring.length) - 1];
  return a + (px * y - x * py);
}, 0) / 2);
const ringPath = (ring) => {
  const pts = ring.map(([x, y]) => `${num(x)},${num(y)}`).filter((s, i, a) => s !== a[i - 1]);
  return pts.length < 3 ? '' : `M${pts.join('L')}Z`;
};
const pathOf = (polys, minArea) =>
  polys.filter((p) => ringArea(p[0]) >= minArea).flatMap((p) => p.map(ringPath)).join('');

const regions = REGION_DEFS.map((def) => {
  const own = byRegion(def.id);
  if (!own.length) throw new Error(`Bölge boş: ${def.id}`);
  const polys = merge(topo, own).coordinates;
  const main = polys.reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
  const [cx, cy] = polylabel(main, 1);
  const biggest = ringArea(main[0]);
  return {
    id: def.id, realm: def.realm, tr: def.tr, en: def.en,
    cx: num(cx), cy: num(cy),
    d: pathOf(polys, Math.min(6, biggest)),
  };
});

// ---- komşuluk: ortak sınırlar + deniz geçişleri ----
const merged = REGION_DEFS.map((def) => mergeArcs(topo, byRegion(def.id)));
const links = new Set();
neighbors(merged).forEach((list, i) => list.forEach((j) => {
  if (i < j) links.add(`${REGION_DEFS[i].id}|${REGION_DEFS[j].id}`);
}));
const ids = new Set(REGION_DEFS.map((d) => d.id));
for (const [a, b] of SEA_LINKS) {
  if (!ids.has(a) || !ids.has(b)) throw new Error(`Bilinmeyen deniz geçişi: ${a}-${b}`);
  if (!links.has(`${a}|${b}`) && !links.has(`${b}|${a}`)) links.add(`${a}|${b}`);
}

// ---- dekor: oynanmayan kara, göller, büyük nehirler ----
const rest = geoms.filter((g) => !g.properties.region);
const backdrop = pathOf(merge(topo, rest).coordinates, 8);

const nearMap = ([x, y]) => x > -100 && x < WIDTH + 100 && y > -100 && y < HEIGHT + 100;
const lakePaths = lakes
  .flatMap((f) => polygonsOf(f.geometry))
  .filter(inWindow)
  .map(projectPoly)
  .filter((p) => p[0].some(nearMap) && ringArea(p[0]) > 25);
const riverPaths = rivers
  .filter((f) => f.geometry && f.properties.scalerank <= 4)
  .flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates))
  .map((line) => line.filter(([x, y]) => x > -30 && x < 100 && y > 0 && y < 80).map((c) => projection(c)))
  .filter((line) => line.length > 1 && line.some(nearMap))
  .map((line) => `M${line.map(([x, y]) => `${num(x)},${num(y)}`).join('L')}`);

const out = {
  width: WIDTH,
  height: HEIGHT,
  backdrop,
  lakes: pathOf(lakePaths, 25),
  rivers: riverPaths.join(''),
  links: [...links].map((l) => l.split('|')),
  sea: seaRoutes(regions, SEA_LINKS),
  regions,
};
fs.writeFileSync('src/data/mapPaths.json', JSON.stringify(out));

const degree = Object.fromEntries(regions.map((r) => [r.id, out.links.filter((l) => l.includes(r.id)).length]));
console.log(`${regions.length} bölge, ${out.links.length} komşuluk, ${WIDTH}x${HEIGHT}, ${(fs.statSync('src/data/mapPaths.json').size / 1024).toFixed(0)} KB`);
console.log('Az komşulu:', Object.entries(degree).filter(([, n]) => n < 2).map(([id, n]) => `${id}(${n})`).join(', ') || 'yok');
