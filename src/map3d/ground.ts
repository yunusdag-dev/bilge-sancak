/**
 * Oynanan toprak: boyalı harita, üstünde devletin rengi. Renk sınır boyunca koyu, içeride hafiftir; dağ ve orman görünmeye devam eder.
 * Sınır çizgisi de burada çizilir. Performans modunda da aynısı kullanılır: bölge başına tek çizim, piksel başına dört okuma.
 */
import { Color, DataTexture, LinearFilter, MeshLambertMaterial, RedFormat } from 'three';
import { MAP_HEIGHT, MAP_WIDTH, REGIONS } from '../data/regions';
import type { MapTheme } from '../themes/mapThemes';
import { noiseTexture } from './Blast';
import { painted, PAINTED_GLSL } from './painted';
import { distances } from './shore';

const CELL = 1.25; // dokudaki bir noktanın haritadaki eni
const REACH = 32; // sınırdan bu kadar içeriye dek uzaklık bilinir

let kept: DataTexture | null = null;
/** Her noktanın en yakın sınıra uzaklığı. */
export function groundTexture(): DataTexture {
  if (kept) return kept;
  const [w, h] = [Math.round(MAP_WIDTH / CELL), Math.round(MAP_HEIGHT / CELL)];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const edges = canvas.getContext('2d', { willReadFrequently: true })!;
  edges.scale(w / MAP_WIDTH, h / MAP_HEIGHT);
  edges.lineWidth = CELL;
  for (const r of REGIONS) edges.stroke(new Path2D(r.d));
  const line = edges.getImageData(0, 0, w, h).data;
  const mark = new Uint8Array(w * h);
  for (let i = 0; i < mark.length; i++) mark[i] = line[i * 4 + 3] > 110 ? 1 : 0;
  const far = distances(mark, w, h);
  const data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, (far[i] * CELL * 255) / REACH);
  kept = new DataTexture(data, w, h, RedFormat);
  kept.minFilter = kept.magFilter = LinearFilter;
  kept.unpackAlignment = 1;
  kept.needsUpdate = true;
  return kept;
}

const GROUND = /* glsl */ `
  vec2 gp = vLand.xz;
  float top = step(.5, vUp);
  float edge = texture2D(uLay, (gp + vec2(${(MAP_WIDTH / 2).toFixed(1)}, ${(MAP_HEIGHT / 2).toFixed(1)})) / vec2(${MAP_WIDTH.toFixed(1)}, ${MAP_HEIGHT.toFixed(1)})).r * ${REACH.toFixed(1)};
  float px = length(fwidth(gp));
  float n1 = texture2D(uNoise, gp * .0083 + .37).r;
  float n3 = mix(.5, texture2D(uNoise, gp * .13 + .11).r, 1. - smoothstep(.35, 1.1, px)); // yakından bakınca toprağın ince dokusu
  vec3 land = landAt(gp) * (.84 + n3 * .32);
  float lum = dot(land, vec3(.3, .59, .11));
  // Devletin rengi: toprağın kendi sarısı ve yeşili önce söner ki renk ona karışmasın; sınırda dolu, içeride dağlar ve ormanlar görünür
  vec3 dyed = diffuse * (.78 + lum * 1.05);
  land = mix(land, vec3(lum), .7 * uBand);
  float hold = mix(uWash, .96, (1. - smoothstep(2., 12., edge + (n1 - .5) * 4.)) * uBand);
  land = mix(land, dyed, hold);
  // Sınır şeridi; saldırılabilen ve seçili yerin aydınlanması
  // Uzaktan bakınca da en az yarım piksel kalır; koyu çizginin içinde ince bir aydınlık, bölgeyi komşusundan ayırır
  float wide = max(uLine.x, px * .6);
  float rim = 1. - smoothstep(wide, wide + max(.35, px * .75), edge);
  land += land * .3 * (1. - smoothstep(wide * 1.6, wide * 3.2 + px, edge)) * (1. - rim);
  land = mix(land, uEdge, rim * uLine.y);
  float lit = step(.1, uLine.z);
  land = mix(land, land * 1.22 + .025, lit);
  land = mix(land, uEdge, min(.6, uLine.z * 1.7) * exp(-edge * .24));
  // Levhanın yanı: kat kat kaya, dibi koyu
  float bed = smoothstep(.3, .7, fract(vLand.y * .31 + n1 * 2.6));
  vec3 cliff = mix(vec3(.17, .11, .07), vec3(.36, .25, .15), bed * .6 + n1 * .3) * uTone * (.62 + .5 * smoothstep(-9., 0., vLand.y));
  diffuseColor.rgb = mix(mix(cliff, diffuse * .55, .25 * uBand), land, top) * uDim;`;

/** `band`: sahibi var mı. `line`: sınır çizgisinin [eni, gücü, ışıması]. */
export class GroundMaterial extends MeshLambertMaterial {
  private own;
  constructor(t: MapTheme) {
    super({ color: '#ffffff' });
    this.own = {
      ...painted(t), uLay: { value: groundTexture() }, uNoise: { value: noiseTexture() }, uEdge: { value: new Color() },
      uWash: { value: 0 }, uBand: { value: 0 }, uDim: { value: 1 }, uLine: { value: [1, 1, 0] },
    };
    this.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.own);
      s.vertexShader = `varying vec3 vLand; varying float vUp;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvLand = vec3((modelMatrix * vec4(transformed, 1.)).x, position.y, (modelMatrix * vec4(transformed, 1.)).z); vUp = normal.y;')}`;
      s.fragmentShader = `varying vec3 vLand; varying float vUp; uniform sampler2D uLay; uniform sampler2D uNoise;
        uniform vec3 uEdge; uniform vec3 uLine; uniform float uWash; uniform float uBand; uniform float uDim;\n${PAINTED_GLSL}\n${s.fragmentShader.replace('#include <map_fragment>', GROUND)}`;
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
