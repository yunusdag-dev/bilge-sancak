/**
 * Haritanın boyalı zemini: kara ve deniz iki resimdir (public/map/arazi.webp, deniz.webp; kuruluşu scripts/harita-zemini).
 * Resimde kıyı yoktur, kesin kıyıyı ve sınırı oyun kendi çizer. Resimler gelene dek (ya da hiç gelmezse) düz renk görünür.
 */
import { Color, DataTexture, LinearMipmapLinearFilter, MeshLambertMaterial, SRGBColorSpace, TextureLoader, Vector3, Vector4, type IUniform, type Texture } from 'three';
import { MAP_HEIGHT, MAP_WIDTH } from '../data/regions';
import type { MapTheme } from '../themes/mapThemes';

const plain = (r: number, g: number, b: number): Texture => {
  const t = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const LAND: IUniform<Texture> = { value: plain(186, 150, 84) };
const SEA: IUniform<Texture> = { value: plain(14, 84, 110) };

let asked: Promise<unknown> | null = null;
/** İki resmi bir kez yükler; yükleniyor ekranında çağrılır. */
export function loadGround(): Promise<unknown> {
  const load = (file: string, into: IUniform<Texture>) => new TextureLoader().loadAsync(`${import.meta.env.BASE_URL}map/${file}`).then((t) => {
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 4;
    into.value = t;
  });
  return (asked ??= Promise.all([load('arazi.webp', LAND), load('deniz.webp', SEA)]).catch((e) => { asked = null; console.warn('Boyalı zemin yüklenemedi', e); }));
}

/** Resmin kapladığı yer (harita birimi): sol, üst, en, boy. kur.mjs'teki kırpmayla aynıdır. */
export const PAINTED = [-156, -132.7, 1912, 1974.4] as const;

export const painted = (t: MapTheme) => ({ uLand: LAND, uSea: SEA, uTone: { value: new Vector3(...t.ground.tone) }, uSat: { value: t.ground.sat }, uSoft: { value: new Vector4(...new Color(t.ground.soft[0]).toArray(), t.ground.soft[1]) } });
export const PAINTED_GLSL = /* glsl */ `
  uniform sampler2D uLand; uniform sampler2D uSea; uniform vec3 uTone; uniform float uSat; uniform vec4 uSoft;
  vec2 paintAt(vec2 p) { vec2 k = (p + vec2(${(MAP_WIDTH / 2 - PAINTED[0]).toFixed(2)}, ${(MAP_HEIGHT / 2 - PAINTED[1]).toFixed(2)})) / vec2(${PAINTED[2].toFixed(1)}, ${PAINTED[3].toFixed(1)}); return vec2(k.x, 1. - k.y); }
  vec3 toned(vec3 c) { return mix(vec3(dot(c, vec3(.3, .59, .11))), c, uSat) * uTone; }
  vec3 landAt(vec2 p) { return mix(toned(texture2D(uLand, paintAt(p)).rgb), uSoft.rgb, uSoft.a); }
`;

/** Oynanmayan komşu topraklar: aynı resim, biraz soluk. Masada bordürün içinde biter, açık havada denize karışır. */
export function outsideLand(t: MapTheme, board: [number, number]) {
  const m = new MeshLambertMaterial({ color: t.outside });
  const own = { ...painted(t), uFar: { value: new Color(t.sea) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = `varying vec3 vOut;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvOut = (modelMatrix * vec4(transformed, 1.)).xyz;')}`;
    s.fragmentShader = `varying vec3 vOut; uniform vec3 uFar;\n${PAINTED_GLSL}\n${s.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        ${t.table ? `vec2 inside = vec2(${board[0].toFixed(1)}, ${board[1].toFixed(1)}) - abs(vOut.xz); if (min(inside.x, inside.y) < ${t.paper ? '74.' : '0.'}) discard;` : ''}
        vec3 art = landAt(vOut.xz);
        diffuseColor.rgb = mix(art, diffuse * (.4 + dot(art, vec3(.3, .59, .11))), .38) * .84;`)
      .replace('#include <opaque_fragment>', `${t.table ? '' : `vec2 rim = abs(paintAt(vOut.xz) - .5); // resmin bittiği yerde de denize karışır
      outgoingLight = mix(outgoingLight, uFar, max(smoothstep(.40, .47, max(rim.x, rim.y)), smoothstep(.62, .9, length(vOut.xz - vec2(0., ${(MAP_HEIGHT * 0.08).toFixed(1)})) / ${(MAP_WIDTH * 0.76).toFixed(1)})));\n`}#include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => `komsu-${t.table ? (t.paper ? 'kagit' : 'masa') : 'acik'}`;
  return m;
}
