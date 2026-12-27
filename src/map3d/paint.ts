/** Bütün modellerin ortak malzemesi: renk köşelerden gelir, alfası 1 olan köşeler sancağın rengini alır. */
import { BufferGeometry, Color, Float32BufferAttribute, MeshLambertMaterial } from 'three';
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
