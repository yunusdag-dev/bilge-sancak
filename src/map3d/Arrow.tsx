/** Sefer oku: hedefe uzanan, devletin renginde, kenarı mürekkepli boyalı ok. Tek çizimdir; ordu yürürken onunla birlikte uzar. */
import { useEffect, useMemo, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial } from 'three';
import { REGION_MAP } from '../data/regions';
import { noiseTexture } from './Blast';
import { toX, toZ } from './geometry';
import { wind } from './paint';
import { wayAt } from './march';

const PARTS = 36;
const material = () => new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
  uniforms: { uNoise: { value: noiseTexture() }, uTide: wind, uColor: { value: new Color() }, uLong: { value: 1 }, uWide: { value: 9 }, uTip: { value: 1 }, uFade: { value: 1 } },
  vertexShader: /* glsl */ `
    attribute vec2 aSide; attribute vec2 aRun; // yana yön; [yolun payı, kenar -1..1]
    uniform float uWide; varying vec2 vRun; varying vec2 vAt;
    void main() { vRun = aRun; vec3 p = position; p.xz += aSide * aRun.y * uWide; vAt = p.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uNoise; uniform vec3 uColor; uniform float uTide, uLong, uWide, uTip, uFade;
    varying vec2 vRun; varying vec2 vAt;
    void main() {
      float back = (uTip - vRun.x) * uLong; // uçtan geriye uzaklık
      if (back < 0.) discard;
      float head = uWide * 1.75, away = abs(vRun.y) * uWide;
      float tail = smoothstep(0., uLong * .8, vRun.x * uLong);
      float body = mix(.26, .5, tail) * uWide + (texture2D(uNoise, vAt * .02).r - .5) * 1.6;
      float inside = back < head ? min((back / head) * uWide - away, 1e3) * .87 : body - away;
      if (back >= head) inside = max(inside, -1.);
      else inside = min(inside, max(body - away, (head - back) * .9)); // okun kanatları
      float soft = max(.35, fwidth(away));
      float shape = smoothstep(-soft, soft, inside);
      if (shape < .01) discard;
      float ink = 1. - smoothstep(uWide * .1, uWide * .1 + soft * 1.4, inside);
      float gild = smoothstep(uWide * .1, uWide * .12 + soft, inside) * (1. - smoothstep(uWide * .19, uWide * .21 + soft, inside));
      // Üstünde hedefe doğru akan ışıklı kıvrımlar
      float run = fract((back + away * .8) / (uWide * 1.9) + uTide * 1.1);
      float flow = smoothstep(0., .25, run) * smoothstep(.62, .3, run);
      vec3 c = uColor * (.62 + .22 * texture2D(uNoise, vAt * .05).r + flow * .3);
      c = mix(c, uColor * .45 + vec3(.42, .34, .2), gild * .7);
      c = mix(c, vec3(.07, .035, .02), ink);
      gl_FragColor = vec4(c, shape * uFade * mix(.5, 1., smoothstep(.0, .2, vRun.x)));
      #include <colorspace_fragment>
    }`,
});

/** `go`: yolun ne kadarı yüründü (0-1); verilmezse ok baştan sona görünür. `fade`: ordu dağılırken ok da silinir. */
export function Arrow({ fromId, toId, color, go, fade }: { fromId: string; toId: string; color: string; go?: RefObject<number>; fade?: RefObject<number> }) {
  const invalidate = useThree((s) => s.invalidate);
  const { geometry, paint, long } = useMemo(() => {
    const [a, b] = [REGION_MAP[fromId], REGION_MAP[toId]];
    const long = Math.max(1, Math.hypot(b.cx - a.cx, b.cy - a.cy) * 1.04);
    const [at, side, run, index]: number[][] = [[], [], [], []];
    for (let i = 0; i <= PARTS; i++) {
      const p = wayAt(a, b, i / PARTS);
      for (const s of [-1, 1]) { at.push(toX(p.x), 3.2, toZ(p.y)); side.push(-p.vy, p.vx); run.push(i / PARTS, s); }
      if (i < PARTS) { const n = i * 2; index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setAttribute('aSide', new Float32BufferAttribute(side, 2));
    geometry.setAttribute('aRun', new Float32BufferAttribute(run, 2));
    geometry.setIndex(index);
    const paint = material();
    paint.side = 2;
    paint.uniforms.uLong.value = long;
    return { geometry, paint, long };
  }, [fromId, toId]);
  useEffect(() => () => { geometry.dispose(); paint.dispose(); }, [geometry, paint]);
  useEffect(() => { paint.uniforms.uColor.value.set(color); invalidate(); }, [paint, color, invalidate]);
  useFrame(({ camera }) => {
    const u = paint.uniforms;
    const big = Math.min(2.3, Math.max(1, camera.position.y / 420));
    u.uWide.value = Math.min(13 * big, long * 0.24); // komşuya giden kısa ok şişmesin
    const end = Math.max(0.55, 1 - (13 * big) / long); // şehrin üstüne binmez
    u.uTip.value = end * (go ? Math.max(0.02, go.current) : 1);
    u.uFade.value = fade ? fade.current : 1;
  });
  return <mesh geometry={geometry} material={paint} frustumCulled={false} renderOrder={2} />;
}
