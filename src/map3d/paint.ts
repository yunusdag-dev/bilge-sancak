/** Bütün modellerin ortak malzemesi: renk köşelerden gelir, alfası 1 olan köşeler sancağın rengini alır. */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshLambertMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const modelMaterial = new MeshLambertMaterial({ vertexColors: true });
modelMaterial.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `
    vColor = vec4(color.rgb, 1.);
    #ifdef USE_INSTANCING_COLOR
      vColor.rgb *= mix(vec3(1.), instanceColor.rgb, color.a);
    #endif`);
};
modelMaterial.customProgramCacheKey = () => 'sancak';

/** Kenar ışığı: gövdenin göğe bakan kıyısı parlar, model arka plandan ayrılır. */
export const RIM = /* glsl */ `
  float rimAt = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.);
  outgoingLight += outgoingLight * rimAt * .9 + vec3(.05, .055, .06) * rimAt;
  #include <opaque_fragment>`;
/** Şehir ve kaleler: gri yüzeylere taş sırası, çatılara kiremit, dibe temas karanlığı işlenir. Doku dosyası yoktur. */
export const stoneMaterial = new MeshLambertMaterial({ vertexColors: true });
stoneMaterial.onBeforeCompile = (s) => {
  s.vertexShader = `varying vec3 vSelf; varying vec3 vFace; varying float vTeam;\n${s.vertexShader.replace('#include <color_vertex>', `
    vColor = vec4(color.rgb, 1.);
    #ifdef USE_INSTANCING_COLOR
      vColor.rgb *= mix(vec3(1.), instanceColor.rgb, color.a);
    #endif
    vSelf = position; vFace = normal; vTeam = color.a;`)}`;
  s.fragmentShader = `varying vec3 vSelf; varying vec3 vFace; varying float vTeam;
    float speck(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }\n${s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 face = abs(vFace);
      float side = face.x > face.z ? vSelf.z : vSelf.x;
      float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
      float stony = (1. - smoothstep(.12, .3, (hi - lo) / max(hi, .001))) * (1. - vTeam) * (1. - smoothstep(.55, .8, hi));
      vec2 cell = vec2(side * 30., vSelf.y * 44.);
      cell.x += mod(floor(cell.y), 2.) * .5;
      float sharp = 1. - smoothstep(.3, .9, length(fwidth(cell)));
      vec2 in2 = abs(fract(cell) - .5);
      float joint = max(smoothstep(.4, .47, in2.x), smoothstep(.36, .46, in2.y)) * step(face.y, .7);
      vec3 stone = diffuseColor.rgb * vec3(1.2, 1.1, .95) * (1. + (speck(floor(cell)) - .5) * .34 * sharp) * (1. - joint * .3 * sharp);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone, stony);
      vec2 tile = vec2(side * 46. , vSelf.y * 60.);
      tile.x += mod(floor(tile.y), 2.) * .5;
      float fineTile = (1. - smoothstep(.3, .9, length(fwidth(tile)))) * vTeam * step(.25, vFace.y) ;
      diffuseColor.rgb *= 1. + ((speck(floor(tile)) - .5) * .22 - smoothstep(.62, 1., fract(tile.y)) * .22) * fineTile;
      diffuseColor.rgb *= mix(.58, 1., smoothstep(-.005, .075, vSelf.y));`)
    .replace('#include <opaque_fragment>', RIM)}`;
};
stoneMaterial.customProgramCacheKey = () => 'tas';

/** Rüzgârın saati (sn): Water.tsx'teki deniz saatiyle aynı nesnedir. */
export const wind = { value: 0 };
/** Ağaç ve dağ: örnek rengi bütün gövdeyi boyar, tepeler rüzgârda salınır. */
export const natureMaterial = new MeshLambertMaterial({ vertexColors: true });
/** Hurma yaprağı tek kattır, iki yüzü de görünür. */
export const leafMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
natureMaterial.onBeforeCompile = leafMaterial.onBeforeCompile = (s) => {
  s.uniforms.uWind = wind;
  s.vertexShader = `uniform float uWind;\n${s.vertexShader
    .replace('#include <color_vertex>', 'vColor = vec4(color.rgb, 1.);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= instanceColor.rgb;\n#endif')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #if defined(USE_INSTANCING) && defined(USE_INSTANCING_COLOR)
        float sway = max(0., position.y - .06) * max(0., position.y - .06);
        float own = instanceMatrix[3][0] * .045 + instanceMatrix[3][2] * .03;
        transformed.x += sway * (sin(uWind * 1.5 + own) + sin(uWind * 3.7 + own * 3.) * .35) * .22;
      #endif`)}`;
};
natureMaterial.customProgramCacheKey = leafMaterial.customProgramCacheKey = () => 'doga';

const c = new Color();
/** Kodla üretilen parçayı boyar; 'team' sancak rengidir. */
export function paint(g: BufferGeometry, color: string): BufferGeometry {
  const team = color === 'team';
  c.set(team ? '#dddddd' : color);
  const flat = g.index ? g.toNonIndexed() : g;
  const n = flat.attributes.position.count;
  flat.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b, team ? 1 : 0]).flat(), 4));
  flat.deleteAttribute('uv');
  return flat;
}
export const join = (parts: BufferGeometry[]) => mergeGeometries(parts);
