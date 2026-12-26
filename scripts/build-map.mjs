/**
 * Natural Earth (world-atlas/countries-50m.json) verisinden Avrupa & Anadolu
 * gerçek kıyı şeritli SVG yollarını (path) üretir -> src/data/mapPaths.json
 */
import fs from 'node:fs';
import { geoConicConformal, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';

const WIDTH = 1040;
const HEIGHT = 740;

const topo = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8'));
const countriesObj = topo.objects.countries;
const allFeatures = feature(topo, countriesObj).features;

// Avrupa & Anadolu için en az bozulma veren Konik Konformal projeksiyon
const projection = geoConicConformal()
  .center([18, 48.5])
  .parallels([36, 60])
  .scale(1080)
  .translate([WIDTH * 0.49, HEIGHT * 0.47]);

const pathGen = geoPath(projection);

// Çok küçük adaları veya Avrupa/Anadolu kutusu dışındaki denizaşırı toprakları ayıkla
const inBox = ([lon, lat]) => lon >= -14 && lon <= 50 && lat >= 32 && lat <= 69;

function filterCoords(geom) {
  if (geom.type === 'Polygon') {
    const outer = geom.coordinates[0];
    if (!outer.some(inBox)) return null;
    return geom;
  }
  if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates.filter((p) => p[0].some(inBox));
    if (!polys.length) return null;
    return { type: 'MultiPolygon', coordinates: polys };
  }
  return geom;
}

// Sutherland-Hodgman 2D yarı düzlem kesimi: a*x + b*y <= c (lon/lat uzayında)
function clipRing(ring, a, b, c) {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const dp = a * p[0] + b * p[1] - c;
    const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  if (out.length >= 3) {
    const first = out[0], last = out[out.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) out.push(first);
  }
  return out.length >= 4 ? out : null;
}

function clipGeom(geom, planes) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const result = [];
  for (const poly of polys) {
    let ring = poly[0];
    for (const [a, b, c] of planes) {
      ring = clipRing(ring, a, b, c);
      if (!ring) break;
    }
    if (ring) result.push([ring]);
  }
  if (!result.length) return null;
  return { type: 'MultiPolygon', coordinates: result };
}

function roundPath(d) {
  if (!d) return '';
  return d.replace(/(\d+\.\d{2,})/g, (m) => Number(m).toFixed(1));
}

function getMergedGeom(ids) {
  const geoms = countriesObj.geometries.filter((g) => ids.includes(String(g.id)));
  return merge(topo, geoms);
}

// Bölge tanımları: id, isimler, ISO kodları veya özel kesim
const REGION_DEFS = [
  { id: 'portugal', tr: 'Portekiz', en: 'Portugal', iso: ['620'], label: [-8.1, 39.6] },
  { id: 'spain', tr: 'İspanya', en: 'Spain', iso: ['724'], label: [-3.7, 40.2] },
  { id: 'france', tr: 'Fransa', en: 'France', iso: ['250'], label: [2.2, 46.8] },
  { id: 'britain', tr: 'Britanya', en: 'Britain', iso: ['826'], label: [-1.8, 53.3] },
  { id: 'ireland', tr: 'İrlanda', en: 'Ireland', iso: ['372'], label: [-8.0, 53.3] },
  { id: 'benelux', tr: 'Alçak Ülkeler', en: 'Low Countries', iso: ['528', '056'], label: [5.0, 51.6] },
  { id: 'germany', tr: 'Almanya', en: 'Germany', iso: ['276'], label: [10.3, 51.1] },
  { id: 'denmark', tr: 'Danimarka', en: 'Denmark', iso: ['208'], label: [9.5, 56.0] },
  { id: 'norway', tr: 'Norveç', en: 'Norway', iso: ['578'], label: [9.0, 61.2], clip: [[0, 1, 66.5]] },
  { id: 'sweden', tr: 'İsveç', en: 'Sweden', iso: ['752'], label: [15.2, 60.2], clip: [[0, 1, 66.5]] },
  { id: 'finland', tr: 'Finlandiya', en: 'Finland', iso: ['246'], label: [25.5, 62.5], clip: [[0, 1, 66.5]] },
  { id: 'switzerland', tr: 'Alpler', en: 'The Alps', iso: ['756'], label: [8.2, 46.8] },
  { id: 'italy', tr: 'İtalya', en: 'Italy', iso: ['380'], label: [12.5, 42.6] },
  { id: 'austria', tr: 'Avusturya', en: 'Austria', iso: ['040'], label: [14.2, 47.6] },
  { id: 'czechia', tr: 'Bohemya', en: 'Bohemia', iso: ['203'], label: [15.4, 49.8] },
  { id: 'poland', tr: 'Polonya', en: 'Poland', iso: ['616'], label: [19.2, 52.1] },
  { id: 'baltics', tr: 'Baltık', en: 'Baltics', iso: ['440', '428', '233'], label: [24.8, 56.8] },
  { id: 'belarus', tr: 'Belarus', en: 'Belarus', iso: ['112'], label: [27.9, 53.7] },
  { id: 'ukraine', tr: 'Kiev & Ukrayna', en: 'Kyiv & Ukraine', iso: ['804'], label: [31.2, 49.0] },
  { id: 'russia', tr: 'Moskova', en: 'Moscow', iso: ['643'], label: [38.2, 56.2], clip: [[1, 0, 44.5], [0, 1, 65.5], [-1, 0, -27], [0, -1, -43.5]] },
  { id: 'slovakia', tr: 'Slovakya', en: 'Slovakia', iso: ['703'], label: [19.5, 48.7] },
  { id: 'hungary', tr: 'Macaristan', en: 'Hungary', iso: ['348'], label: [19.4, 47.2] },
  { id: 'romania', tr: 'Eflak-Boğdan', en: 'Wallachia', iso: ['642', '498'], label: [25.0, 45.9] },
  { id: 'croatia', tr: 'Dalmaçya', en: 'Dalmatia', iso: ['191'], label: [16.2, 45.1] },
  { id: 'bosnia', tr: 'Bosna', en: 'Bosnia', iso: ['070'], label: [17.7, 44.1] },
  { id: 'serbia', tr: 'Sırbistan', en: 'Serbia', iso: ['688'], label: [20.9, 44.0] },
  { id: 'bulgaria', tr: 'Bulgaristan', en: 'Bulgaria', iso: ['100'], label: [25.3, 42.7] },
  { id: 'greece', tr: 'Yunanistan', en: 'Greece', iso: ['300'], label: [22.2, 39.2] },
  { id: 'georgia', tr: 'Kafkasya', en: 'Caucasus', iso: ['268'], label: [43.3, 42.1] },
  // Anadolu'nun gerçek Türkiye (792) 50m kıyı şeridinden kesilmiş 5 stratejik bölgesi
  { id: 'marmara', tr: 'İstanbul & Marmara', en: 'Istanbul & Marmara', iso: ['792'], label: [28.7, 40.5], clip: [[1, 0, 30.8], [0, -1, -39.4]] },
  { id: 'aegean', tr: 'Ege & Akdeniz', en: 'Aegean & Lycia', iso: ['792'], label: [28.6, 37.9], clip: [[1, 0, 30.8], [0, 1, 39.4]] },
  { id: 'anatolia', tr: 'İç Anadolu', en: 'Central Anatolia', iso: ['792'], label: [33.6, 38.6], clip: [[-1, 0, -30.8], [1, 0, 36.8], [0, 1, 40.3]] },
  { id: 'blacksea', tr: 'Karadeniz', en: 'Black Sea', iso: ['792'], label: [36.2, 41.0], clip: [[-1, 0, -30.8], [0, -1, -40.3]] },
  { id: 'east_anatolia', tr: 'Doğu Anadolu', en: 'Eastern Anatolia', iso: ['792'], label: [40.5, 38.9], clip: [[-1, 0, -36.8], [0, 1, 40.3]] },
];

const regions = [];
for (const def of REGION_DEFS) {
  let geom = getMergedGeom(def.iso);
  geom = filterCoords(geom);
  if (def.clip && geom) geom = clipGeom(geom, def.clip);
  const feat = { type: 'Feature', properties: {}, geometry: geom };
  const d = roundPath(pathGen(feat));
  const [cx, cy] = projection(def.label);
  regions.push({
    id: def.id,
    tr: def.tr,
    en: def.en,
    cx: Number(cx.toFixed(1)),
    cy: Number(cy.toFixed(1)),
    d,
  });
}

// Arka plan dekoratif kıyı şeridi (harita dışı çevre kara parçaları: Kuzey Afrika, Ortadoğu, küçük ülkeler vb.)
const backdropParts = [];
for (const f of allFeatures) {
  const g = filterCoords(f.geometry);
  if (!g) continue;
  const clipped = clipGeom(g, [[1, 0, 48], [-1, 0, -13], [0, 1, 67], [0, -1, -32]]);
  if (!clipped) continue;
  const d = roundPath(pathGen({ type: 'Feature', properties: {}, geometry: clipped }));
  if (d) backdropParts.push(d);
}

const out = {
  width: WIDTH,
  height: HEIGHT,
  backdrop: backdropParts.join(' '),
  regions,
};

fs.writeFileSync('src/data/mapPaths.json', JSON.stringify(out));
console.log(`Generated ${regions.length} regions. Size: ${(fs.statSync('src/data/mapPaths.json').size / 1024).toFixed(1)} KB`);
