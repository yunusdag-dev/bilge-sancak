/**
 * Doğal toprak: çayır, bozkır, çöl, kaya ve kar tek malzemede karışır; devletin rengi sınır boyunca koyu, içeride hafif durur.
 * Tepeler gerçek üçgen değil, ışığın eğimidir: harita düz kaldığı için dokunma, yazılar ve kaleler yerinden oynamaz.
 * Yalnızca tam görünümde kullanılır; performans modunda eski düz boya kalır.
 */
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, RGBAFormat } from 'three';
import { MAP_HEIGHT, MAP_WIDTH, REGIONS } from '../data/regions';
import type { MapTheme } from '../themes/mapThemes';
import { heights } from './layout';
import { fbm } from './noise';
import { distances } from './shore';

const CELL = 1.25; // dokudaki bir noktanın haritadaki eni
const REACH = 32; // sınırdan bu kadar içeriye dek uzaklık bilinir

/** Diyarın iklimi: [kuraklık, soğuk, engebe] 0..1 */
const CLIMATE: Record<string, [number, number, number]> = {
  rus: [0.12, 0.55, 0.15], scandinavia: [0.05, 0.75, 0.75], germany: [0.1, 0.15, 0.3], lehistan: [0.15, 0.25, 0.15], britain: [0.02, 0.15, 0.35],
  france: [0.15, 0.08, 0.3], rumelia: [0.25, 0.1, 0.65], steppe: [0.5, 0.25, 0.12], anatolia: [0.42, 0.12, 0.8], caucasus: [0.3, 0.4, 1], italy: [0.28, 0.08, 0.6],
  iberia: [0.48, 0.05, 0.6], sham: [0.72, 0, 0.4], iraq: [0.75, 0, 0.2], arabia: [1, 0, 0.35], nile: [0.92, 0, 0.12], persia: [0.68, 0.12, 0.75], maghreb: [0.85, 0.02, 0.55],
};

let kept: DataTexture | null = null;
/** R: en yakın sınıra uzaklık, G: kuraklık, B: soğuk, A: engebe. */
export function groundTexture(): DataTexture {
  if (kept) return kept;
  const [w, h] = [Math.round(MAP_WIDTH / CELL), Math.round(MAP_HEIGHT / CELL)];
  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const edges = canvas().getContext('2d', { willReadFrequently: true })!;
  edges.scale(w / MAP_WIDTH, h / MAP_HEIGHT);
  edges.lineWidth = CELL;
  const paint = canvas();
  const p = paint.getContext('2d')!;
  p.fillStyle = 'rgb(90,40,60)';
  p.fillRect(0, 0, w, h);
  p.scale(w / MAP_WIDTH, h / MAP_HEIGHT);
  for (const r of REGIONS) {
    const path = new Path2D(r.d);
    edges.stroke(path);
    const [dry, cold, rough] = CLIMATE[r.realm] ?? [0.3, 0.1, 0.3];
    p.fillStyle = p.strokeStyle = `rgb(${dry * 255},${cold * 255},${rough * 255})`;
    p.lineWidth = 14; // iklim denizin rengine değil kendi kıyısına taşsın
    p.stroke(path);
    p.fill(path, 'evenodd');
  }
  // Dağların çevresi engebeli
  for (const m of heights()) {
    const g = p.createRadialGradient(m.x, m.y, 2, m.x, m.y, 30);
    g.addColorStop(0, 'rgba(120,120,255,.95)');
    g.addColorStop(1, 'rgba(120,120,255,0)');
    p.fillStyle = g;
    p.fillRect(m.x - 30, m.y - 30, 60, 60);
  }
  // Küçültüp büyütmek iklimleri birbirine yumuşatır; bulanıklık süzgeci her telefonda yoktur
  const small = document.createElement('canvas');
  small.width = Math.round(w / 14);
  small.height = Math.round(h / 14);
  const s = small.getContext('2d', { willReadFrequently: true })!;
  s.imageSmoothingQuality = 'high';
  s.drawImage(paint, 0, 0, small.width, small.height);
  const soft = canvas().getContext('2d', { willReadFrequently: true })!;
  soft.imageSmoothingQuality = 'high';
  soft.drawImage(small, 0, 0, w, h);
  const line = edges.getImageData(0, 0, w, h).data;
  const mark = new Uint8Array(w * h);
  for (let i = 0; i < mark.length; i++) mark[i] = line[i * 4 + 3] > 110 ? 1 : 0;
  const far = distances(mark, w, h);
  const climate = soft.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < mark.length; i++) {
    data[i * 4] = Math.min(255, (far[i] * CELL * 255) / REACH);
    data[i * 4 + 1] = climate[i * 4];
    data[i * 4 + 2] = climate[i * 4 + 1];
    data[i * 4 + 3] = climate[i * 4 + 2];
  }
  kept = new DataTexture(data, w, h, RGBAFormat);
  kept.minFilter = kept.magFilter = LinearFilter;
  kept.needsUpdate = true;
  return kept;
}

/** Gürültü ve eğimi tek dokuda (R: yükseklik, GB: eğim): her pikselde sekiz yerine dört okuma yeter. */
let relief: DataTexture | null = null;
function reliefTexture(): DataTexture {
  if (relief) return relief;
  const N = 512;
  const v = fbm(N, [[4, 0.485], [8, 0.262], [16, 0.145], [32, 0.068], [64, 0.027], [128, 0.013]], 11);
  const data = new Uint8Array(N * N * 4);
  const step = 6;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const byte = (d: number) => Math.max(0, Math.min(255, Math.round(127.5 + d * 510)));
    data[i * 4] = v[i] * 255;
    data[i * 4 + 1] = byte(v[y * N + ((x + step) % N)] - v[i]);
    data[i * 4 + 2] = byte(v[((y + step) % N) * N + x] - v[i]);
    data[i * 4 + 3] = 255;
  }
  relief = new DataTexture(data, N, N, RGBAFormat);
  relief.wrapS = relief.wrapT = RepeatWrapping;
  relief.magFilter = LinearFilter;
  relief.minFilter = LinearMipmapLinearFilter;
  relief.generateMipmaps = true;
  relief.anisotropy = 4;
  relief.needsUpdate = true;
  return relief;
}

/** Masadaki harita: eskimiş kâğıt, taranmış tepeler, sınır boyunca sulu boya. */
const PAPER = /* glsl */ `
  {
    float age = n0 * .55 + n1 * .3 + n2 * .15;
    float fibre = mix(.5, texture2D(uNoise, vec2(gp.x * .021, gp.y * .19)).r, .35 + .65 * near);
    vec3 sheet = mix(uDesert, uGrass, smoothstep(.3, .72, age + (.5 - dry) * .3));
    sheet = mix(sheet, uMoss, smoothstep(.56, .82, n1 * .6 + n0 * .5) * .45);
    sheet *= .86 + fibre * .2 + n3 * .1;
    sheet = mix(sheet, uSnow, smoothstep(.6, .9, cold * .8 + n1 * .4) * uSnowy);
    // Yamaçlar mürekkeple taranır: eğimin gölge yanında ince çizgiler
    float slopeInk = smoothstep(.10, .55, dot(tilt, normalize(vec2(.8, .6))) * (.45 + rough));
    float hatchAt = abs(fract((gp.x * .55 + gp.y * .83 + n2 * 9.) * .34) - .5) * 2.;
    float hatch = smoothstep(.42, .85, hatchAt) * near;
    sheet = mix(sheet, uRock, slopeInk * (.16 + hatch * .42));
    // Devletin rengi kâğıda sürülmüş boya: kenarda koyulaşır, içeride kâğıt görünür
    float pl = dot(sheet, vec3(.3, .59, .11));
    vec3 pig = diffuse * vec3(.86, .92, 1.12) * (.34 + pl * 1.05); // sıcak ışık kızılı turuncuya çevirmesin
    pig = max(vec3(0.), mix(vec3(dot(pig, vec3(.3, .59, .11))), pig, 1.28)); // sarı boya kâğıdın sarısından ayrılsın
    float pool = exp(-max(0., edge - 1.2) * .17) * .42 + smoothstep(.35, .75, n1 + (n2 - .5) * .5) * .16;
    sheet = mix(sheet, pig, clamp((uWash * .82 + pool) * uBand + uWash * (1. - uBand) * .7, 0., .94));
    // Kıyı ve sınır: titrek mürekkep çizgisi
    float ink = 1. - smoothstep(.55 + n2 * .7, 1.3 + n2 * .8 + length(fwidth(gp)) * .6, edge);
    sheet = mix(sheet, uEdge, max(ink * .82, (1. - smoothstep(uLine.x, uLine.x + max(.35, length(fwidth(gp)) * .75), edge)) * uLine.y * step(.001, uLine.z)));
    // Saldırılabilen yer: kâğıt mumla aydınlanmış gibi açılır, kenarında altın yaldız durur; boyalı topraklarla karışmaz
    float lit = step(.1, uLine.z) * (1. - step(.25, uLine.z));
    sheet = mix(sheet, sheet * vec3(1.16, 1.14, 1.02) + vec3(.07, .06, .03), lit);
    sheet = mix(sheet, uEdge, min(.5, uLine.z * 1.7) * exp(-edge * .34));
    land = sheet;
  }`;

const ground = (paper: boolean) => /* glsl */ `
  vec2 gp = vLand.xz;
  float top = step(.5, vUp);
  vec4 lay = texture2D(uLay, (gp + vec2(${(MAP_WIDTH / 2).toFixed(1)}, ${(MAP_HEIGHT / 2).toFixed(1)})) / vec2(${MAP_WIDTH.toFixed(1)}, ${MAP_HEIGHT.toFixed(1)}));
  float edge = lay.r * ${REACH.toFixed(1)};
  float n0 = texture2D(uNoise, gp * .0021).r, n1, n2;
  vec3 hill = texture2D(uNoise, gp * .0083 + .37).rgb, bump = texture2D(uNoise, gp * .031).rgb;
  n1 = hill.r; n2 = bump.r;
  float near = 1. - smoothstep(.35, 1.1, length(fwidth(gp)));
  float n3 = mix(.5, texture2D(uNoise, gp * .13 + .11).r, near);
  float dry = clamp(lay.g + (n0 - .5) * .7 + (n1 - .5) * .25, 0., 1.);
  float cold = clamp(lay.b + (n0 - .5) * .5, 0., 1.);
  float rough = clamp(lay.a + (n1 - .5) * .5, 0., 1.);
  vec3 land = mix(uGrass, uSteppe, smoothstep(.22, .58, dry));
  land = mix(land, uDesert, smoothstep(.56, .86, dry));
  land = mix(land, uMoss, smoothstep(.5, .72, n1 + (.4 - dry) * .35) * .75);
  // Yamaç: gürültünün eğimi hem ışığı kırar hem kayayı ortaya çıkarır
  vec2 tilt = (hill.gb - .5) * 3.2 * (.35 + rough) + (bump.gb - .5) * .8 * (.3 + rough);
  float steep = length(tilt);
  land = mix(land, uRock, smoothstep(.34, .8, steep * (.4 + rough)) * .7);
  land = mix(land, uSnow, smoothstep(.62, .84, cold * .75 + n1 * .42 + rough * .08) * uSnowy);
  land *= .8 + n2 * .26 + n3 * .2;
  // Kıyıda ve sınırda çıplak toprak
  land = mix(land, uDesert * .92, (1. - smoothstep(0., 3.2, edge + (n2 - .5) * 3.)) * .35);
  // Devletin rengi: sınırda dolu, içeride toprağın dokusunu boğmadan
  float lum = dot(land, vec3(.3, .59, .11));
  vec3 dyed = diffuse * (.5 + lum * 1.35);
  float hold = mix(uWash + smoothstep(.55, .9, dry) * .2 * uBand, 1., (1. - smoothstep(1.5, 13., edge + (n1 - .5) * 5.)) * uBand);
  land = mix(land, vec3(lum) * vec3(1.04, 1., .92), uBand * .55); // çayırın yeşili devletin rengini çamura çevirmesin
  land = mix(land, dyed, hold);
  // Sınır şeridi ve seçili bölgenin ışıyan kenarı
  float px = max(.35, length(fwidth(gp)) * .75);
  float rim = 1. - smoothstep(uLine.x, uLine.x + px, edge);
  land = mix(land, uEdge, rim * uLine.y);
  land = mix(land, uEdge, min(.6, uLine.z * 1.5) * exp(-edge * .2)); // eklemek yerine karıştırılır: çayırda sarı, fosforlu yeşile kaçmaz
  ${paper ? PAPER : ''}
  // Uçurum: kat kat kaya, dibi ıslak ve koyu
  float bed = smoothstep(.3, .7, fract(vLand.y * .31 + n1 * 2.6 + n2 * .9));
  vec3 cliff = mix(uRock * .82, uDesert * .72, bed * .34 + n2 * .34) * (.62 + .5 * smoothstep(-9., 0., vLand.y));
  cliff = mix(cliff, diffuse * .55, .25 * uBand);
  diffuseColor.rgb = mix(cliff, land, top) * uDim;`;

/** `band`: sahibi var mı. `line`: sınır çizgisinin [eni, gücü, ışıması]. */
export class GroundMaterial extends MeshLambertMaterial {
  private own;
  constructor(t: MapTheme) {
    super({ color: '#ffffff' });
    const g = t.ground;
    this.own = {
      uLay: { value: groundTexture() }, uNoise: { value: reliefTexture() }, uGrass: { value: new Color(g.grass) }, uMoss: { value: new Color(g.moss) }, uSteppe: { value: new Color(g.steppe) },
      uDesert: { value: new Color(g.desert) }, uRock: { value: new Color(g.rock) }, uSnow: { value: new Color(g.snow) }, uSnowy: { value: g.snowy }, uEdge: { value: new Color() },
      uWash: { value: 0 }, uBand: { value: 0 }, uDim: { value: 1 }, uLine: { value: [1, 1, 0] }, uRelief: { value: g.relief },
    };
    this.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.own);
      s.vertexShader = `varying vec3 vLand; varying float vUp;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvLand = vec3((modelMatrix * vec4(transformed, 1.)).x, position.y, (modelMatrix * vec4(transformed, 1.)).z); vUp = normal.y;')}`;
      s.fragmentShader = `varying vec3 vLand; varying float vUp; uniform sampler2D uLay; uniform sampler2D uNoise; uniform vec3 uGrass; uniform vec3 uMoss; uniform vec3 uSteppe; uniform vec3 uDesert; uniform vec3 uRock; uniform vec3 uSnow;
        uniform vec3 uEdge; uniform vec3 uLine; uniform float uSnowy; uniform float uWash; uniform float uBand; uniform float uDim; uniform float uRelief;\n${s.fragmentShader
        .replace('#include <map_fragment>', ground(t.paper))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, (viewMatrix * vec4(normalize(vec3(-tilt.x * uRelief, 1., -tilt.y * uRelief)), 0.)).xyz, top));')}`;
    };
    this.customProgramCacheKey = () => 'toprak';
  }
  dress(o: { color: string; wash: number; band: number; dim: number; edge: string; line: [number, number, number] }) {
    this.color.set(o.color);
    this.own.uEdge.value.set(o.edge);
    this.own.uWash.value = o.wash;
    this.own.uBand.value = o.band;
    this.own.uDim.value = o.dim;
    this.own.uLine.value = o.line;
    return this;
  }
}
