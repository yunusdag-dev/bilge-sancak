/**
 * Patlama, kılıç kıvılcımı ve çatlayan zemin. Bütün hareket gölgelendiricide hesaplanır:
 * işlemci her karede yalnızca saati yazar, iki çizim çağrısı yapılır.
 */
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CanvasTexture, Color, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RepeatWrapping, ShaderMaterial,
  type Curve, type Group, type Texture, type Vector3,
} from 'three';
import { fbm } from './noise';

const FIRE = 0; // alevle doğar, dumana döner
const EMBER = 1; // yerçekimiyle düşen kor
const DUST = 2;
const FLASH = 3;
const CLOD = 4; // sıçrayan toprak, kar topağı ya da su damlası

/** Hep aynı diziyi veren sayaç: iki telefonda aynı patlama görünür, testte de aynı kare çıkar */
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

let noise: Texture | null = null;
export function noiseTexture(): Texture {
  if (noise) return noise;
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  const data = x.createImageData(N, N);
  // İlk dört katman dumanın ve dalganın biçimi, son ikisi yakından görünen ince dokusudur
  const v = fbm(N, [[4, 0.485], [8, 0.262], [16, 0.145], [32, 0.068], [64, 0.027], [128, 0.013]], 11);
  for (let i = 0; i < v.length; i++) data.data.set([v[i] * 255, v[i] * 255, v[i] * 255, 255], i * 4);
  x.putImageData(data, 0, 0);
  noise = new CanvasTexture(c);
  noise.wrapS = noise.wrapT = RepeatWrapping;
  noise.anisotropy = 4;
  return noise;
}

let cracks: Texture | null = null;
/** Ortadan dallanarak açılan yarıklar */
export function crackTexture(): Texture {
  if (cracks) return cracks;
  const N = 512; // çizim birimi; doku iki kat sık
  const c = document.createElement('canvas');
  c.width = c.height = N * 2;
  const x = c.getContext('2d')!;
  x.scale(2, 2);
  x.fillStyle = '#000';
  x.fillRect(0, 0, N, N);
  x.strokeStyle = '#fff';
  x.lineCap = 'round';
  const rnd = dice(5);
  const split = (px: number, py: number, angle: number, width: number, left: number) => {
    while (left > 0 && width > 0.7) {
      const step = 12 + rnd() * 20;
      angle += (rnd() - 0.5) * 1.15;
      const [nx, ny] = [px + Math.cos(angle) * step, py + Math.sin(angle) * step];
      x.lineWidth = width;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(nx, ny);
      x.stroke();
      if (width > 2.4 && rnd() < 0.28) split(nx, ny, angle + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.6), width * 0.5, left * 0.42);
      [px, py] = [nx, ny];
      width *= 0.92;
      left -= step;
    }
  };
  for (let i = 0; i < 9; i++) split(N / 2, N / 2, (i / 9) * Math.PI * 2 + rnd() * 0.45, 7.5, N * (0.36 + rnd() * 0.13));
  cracks = new CanvasTexture(c);
  cracks.anisotropy = 8;
  return cracks;
}

const shade = new Color();
const blend = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

const PARTICLE_VERT = /* glsl */ `
attribute vec3 aFrom; attribute vec3 aVel; attribute vec4 aInfo; attribute float aSeed; attribute vec3 aTint;
uniform float uTime; uniform float uBig;
varying vec2 vUv; varying float vK; varying float vKind; varying float vSeed; varying vec3 vTint;
void main() {
  vTint = aTint;
  float age = uTime - aInfo.x;
  vK = age / aInfo.y; vKind = aInfo.w; vSeed = aSeed; vUv = uv;
  if (vK <= 0. || vK >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  bool ember = vKind > .5 && vKind < 1.5;
  bool clod = vKind > 3.5;
  float drag = ember || clod ? .9 : 3.4;
  float run = (1. - exp(-drag * age)) / drag;
  float pull = ember || clod ? -58. : 5.;
  vec3 p = aFrom + (aVel * run + vec3(0., pull * age * age, 0.)) * uBig;
  p.y = max(p.y, .8);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec2 q = position.xy;
  if (ember) {
    vec3 now = aVel * exp(-drag * age) + vec3(0., 2. * pull * age, 0.);
    vec2 d = (modelViewMatrix * vec4(now, 0.)).xy;
    float speed = length(d);
    d = speed > .001 ? d / speed : vec2(0., 1.);
    float w = aInfo.z * uBig * (1. - vK * .6);
    mv.xy += d * q.x * (w + speed * .055 * uBig) + vec2(-d.y, d.x) * q.y * w;
  } else {
    float a = aSeed * 6.28 + (aSeed - .5) * age * 1.6;
    float s = aInfo.z * uBig * (clod ? 1. - vK * .35 : vKind > 2.5 ? 1. - vK * .5 : .4 + 1.15 * (1. - exp(-vK * 4.5)));
    mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * q * s;
  }
  gl_Position = projectionMatrix * mv;
}`;

const PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uSpark; uniform float uThick;
varying vec2 vUv; varying float vK; varying float vKind; varying float vSeed; varying vec3 vTint;
void main() {
  vec2 c = vUv * 2. - 1.;
  float r = length(c);
  vec4 o;
  if (vKind > 3.5) {
    float a = smoothstep(1., .7, r + (vSeed - .5) * .3) * (1. - smoothstep(.75, 1., vK));
    o = vec4(vTint * (.72 + c.y * .28) * a, a);
  } else if (vKind > 2.5) {
    float star = max(0., 1. - r) * .55 + max(0., 1. - abs(c.x) * 13.) * max(0., 1. - abs(c.y)) + max(0., 1. - abs(c.y) * 13.) * max(0., 1. - abs(c.x));
    float f = star * star * (1. - vK) * (1. - vK);
    o = vec4((uSpark + .7) * 2.2 * f, f * .25);
  } else if (vKind > .5 && vKind < 1.5) {
    float f = smoothstep(1., .15, abs(c.y)) * smoothstep(1., .3, abs(c.x)) * (1. - vK * vK);
    o = vec4(mix(uSpark * 2.6, vec3(1.5, .28, .03), vK) * f, f * .35);
  } else {
    vec2 at = vUv * .42 + vec2(vSeed * 7.3, vSeed * 3.1 - vK * .16);
    float n = texture2D(uNoise, at).r;
    float up = texture2D(uNoise, at + vec2(-.035, .05)).r;
    float body = smoothstep(1., .35, r + (n - .5) * 1.7) * smoothstep(1., .66, r); // karenin kenarı hiç görünmez
    float alpha = body * smoothstep(0., .06, vK) * (1. - smoothstep(.45, 1., vK + (.5 - n) * .5));
    float light = clamp(.62 + (n - up) * 3.2 + c.y * .22, .2, 1.25);
    if (vKind > 1.5) o = vec4(vTint * light * alpha * uThick, alpha * uThick);
    else {
      float heat = clamp((1. - vK * 2.7) * 1.25 + (n - .5) * 2.1 - r * .35, 0., 1.);
      vec3 fire = mix(vec3(.75, .06, .01), vec3(1.9, .62, .07), smoothstep(.08, .5, heat));
      fire = mix(fire, vec3(2.9, 2.2, 1.15), smoothstep(.55, .95, heat));
      float lit = smoothstep(0., .22, heat);
      o = vec4(mix(vec3(.17, .145, .13) * light, fire, lit) * alpha, alpha * mix(.86, .55, lit));
    }
  }
  if (o.a < .003) discard;
  gl_FragColor = o;
  #include <colorspace_fragment>
}`;

const GROUND_FRAG = /* glsl */ `
uniform sampler2D uCracks; uniform float uTime; uniform float uEnd; uniform float uHeat; uniform vec3 uGlow;
varying vec2 vUv;
void main() {
  float d = length(vUv - .5) * 2.;
  float open = 1. - exp(-uTime * 8.);
  float fade = 1. - smoothstep(uEnd - .55, uEnd, uTime);
  float shown = smoothstep(open + .04, open - .1, d) * smoothstep(1., .72, d) * fade;
  float gap = texture2D(uCracks, vUv).r * shown;
  float lip = clamp(texture2D(uCracks, vUv + vec2(-.007, .009)).r * shown - gap, 0., 1.);
  float scorch = smoothstep(.62, 0., d) * .5 * uHeat * fade;
  float hot = exp(-uTime * 1.5) * uHeat * smoothstep(.95, .1, d);
  float wave = uTime * 2.6;
  float ring = exp(-pow((d - wave) / .06, 2.)) * max(0., 1. - wave);
  float flash = max(0., 1. - d) * exp(-uTime * 11.);
  vec3 rgb = mix(vec3(.05, .03, .02), uGlow * 2.6, hot) * gap + vec3(.95, .86, .7) * lip * .45 + vec3(.04, .025, .015) * scorch * (1. - gap);
  float a = clamp(gap + scorch * (1. - gap) + lip * .45, 0., 1.);
  gl_FragColor = vec4(rgb + (uGlow + .35) * (ring * .8 + flash * .8), clamp(a + ring * .25, 0., 1.));
  #include <colorspace_fragment>
}`;

/** `march` yürüyen ordunun tozu (taneleri `extra` ile gelir), `blast` surda patlayan gülle, `fall` düşen başkent, `plant` yere saplanan sancak, `clash` kılıç kılıca */
export type BlastKind = 'blast' | 'fall' | 'plant' | 'clash' | 'march';

export interface Grain { from: [number, number, number]; vel: [number, number, number]; at: number; life: number; size: number; kind: number; tint?: string }
export const GRAIN = { DUST, CLOD };

function grains(kind: BlastKind, few: boolean, trail: Curve<Vector3> | null, home: Vector3, flight: number): Grain[] {
  const rnd = dice(kind.length * 97 + 3);
  const list: Grain[] = [];
  const many = (n: number) => Math.ceil(n * (few ? 0.28 : 1));
  const burst = (n: number, k: number, make: (a: number, i: number) => Omit<Grain, 'from' | 'kind'> & { from?: Grain['from'] }) => {
    for (let i = 0; i < many(n); i++) list.push({ from: [0, 3, 0], kind: k, ...make(rnd() * Math.PI * 2, i) });
  };
  const out = (a: number, v: number, up: number): [number, number, number] => [Math.cos(a) * v, up, Math.sin(a) * v];
  if (kind === 'blast' || kind === 'fall') {
    const big = kind === 'fall';
    // Büyük patlamada ana gövdenin ardından iki küçük patlama daha
    const booms: [number, number, number, number][] = big ? [[0, 0, 0, 1.35], [0.2, -17, 6, 0.8], [0.36, 16, -4, 0.9]] : [[0, 0, 0, 1], [0.13, 9, 4, 0.65]];
    for (const [at, x, z, s] of booms) {
      const from: [number, number, number] = [x, 5, z];
      list.push({ from, vel: [0, 0, 0], at, life: 0.2, size: 60 * s, kind: FLASH });
      burst(24 * s, FIRE, (a) => ({ from, vel: out(a, (12 + rnd() * 62) * s, (22 + rnd() * 78) * s), at: at + rnd() * 0.05, life: (big ? 0.6 : 0.8) + rnd() * 0.6, size: (15 + rnd() * 14) * s }));
      burst(40 * s, EMBER, (a) => ({ from, vel: out(a, 18 + rnd() * 66, 34 + rnd() * 62), at, life: 0.6 + rnd() * 0.8, size: 1 + rnd() * 1.1 }));
    }
    burst(big ? 24 : 18, DUST, (a) => ({ vel: out(a, 78 + rnd() * 50, 3 + rnd() * 7), at: 0.03, life: 0.7 + rnd() * 0.45, size: 12 + rnd() * 8 }));
  } else if (kind === 'plant') {
    list.push({ from: [0, 4, 0], vel: [0, 0, 0], at: 0, life: 0.2, size: 46, kind: FLASH });
    burst(20, DUST, (a) => ({ vel: out(a, 48 + rnd() * 32, 3 + rnd() * 8), at: 0, life: 0.8 + rnd() * 0.5, size: 11 + rnd() * 7 }));
    burst(46, EMBER, (a) => ({ vel: out(a, 16 + rnd() * 50, 36 + rnd() * 50), at: 0, life: 0.6 + rnd() * 0.7, size: 1 + rnd() * 0.8 }));
  } else if (kind === 'clash') {
    // Üç vuruş: her birinde çakan ışık ve saçılan kıvılcım
    for (const [at, x, y] of [[0.1, -6, 8], [0.27, 5, 10], [0.46, 0, 7]]) {
      list.push({ from: [x, y, 0], vel: [0, 0, 0], at, life: 0.16, size: 22, kind: FLASH });
      burst(20, EMBER, (a) => ({ from: [x, y, 0], vel: out(a, 14 + rnd() * 42, 8 + rnd() * 38), at, life: 0.25 + rnd() * 0.35, size: 0.7 + rnd() * 0.6 }));
    }
  }
  if (trail) {
    // Güllenin ardında yanan iz; saat çarpma anına göre işler, o yüzden eksiden başlar
    const n = many(34);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const p = trail.getPoint(k).sub(home);
      list.push({ from: [p.x + (rnd() - 0.5) * 3, p.y, p.z], vel: out(rnd() * 6.28, 5, 6), at: (k - 1) * flight, life: 0.3 + rnd() * 0.35, size: 7 + rnd() * 5, kind: FIRE });
    }
    const p = trail.getPoint(0).sub(home);
    for (let i = 0; i < many(10); i++) list.push({ from: [p.x, 3, p.z], vel: out(rnd() * 6.28, 26 + rnd() * 20, 8), at: -flight, life: 0.6 + rnd() * 0.3, size: 11 + rnd() * 5, kind: DUST });
  }
  return list;
}

const GROUND: Record<BlastKind, { size: number; heat: number } | null> = { blast: { size: 92, heat: 1 }, fall: { size: 122, heat: 1 }, plant: { size: 64, heat: 0.3 }, clash: null, march: null };

export function Blast({ kind, start, at, end, position, color, few, trail = null, flight = 0, loop = 0, extra, dust = '#d3c2a0' }: {
  kind: BlastKind;
  start: RefObject<number>; // savaşın başladığı an (performance.now)
  at: number; // çarpma anı (sn)
  end: number; // olayın bittiği an (sn)
  position: Vector3;
  color: string;
  few: boolean;
  trail?: Curve<Vector3> | null;
  flight?: number;
  extra?: Grain[];
  dust?: string; // havalanan tozun rengi: toprağa göre
  loop?: number; // bekleyen birlik bu aralıkla yeniden vurur
}) {
  const group = useRef<Group>(null);
  const ground = GROUND[kind];
  const { geometry, puffs, plane, floor } = useMemo(() => {
    const list = extra ? extra.filter((_, i) => !few || i % 4 === 0) : grains(kind, few, trail, position, flight);
    const quad = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    const put = (name: string, n: number, get: (p: Grain, i: number) => number[]) => g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list.flatMap(get)), n));
    put('aFrom', 3, (p) => p.from);
    put('aVel', 3, (p) => p.vel);
    put('aInfo', 4, (p) => [p.at, p.life, p.size, p.kind]);
    put('aSeed', 1, (_, i) => [(i * 0.618) % 1]);
    put('aTint', 3, (p) => shade.set(p.tint ?? dust).toArray());
    g.instanceCount = list.length;
    const spark = new Color(kind === 'plant' ? color : '#ffc25a');
    return {
      geometry: g,
      puffs: new ShaderMaterial({ ...blend, vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, depthTest: kind !== 'march', uniforms: { uThick: { value: kind === 'march' ? 0.5 : 0.8 }, uTime: { value: -9 }, uBig: { value: 1 }, uNoise: { value: noiseTexture() }, uSpark: { value: spark } } }),
      plane: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      floor: new ShaderMaterial({
        ...blend, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: GROUND_FRAG,
        uniforms: { uTime: { value: 0 }, uEnd: { value: end - at }, uHeat: { value: ground?.heat ?? 0 }, uGlow: { value: new Color(kind === 'plant' ? color : '#ff7a1e') }, uCracks: { value: crackTexture() } },
      }),
    };
  }, [kind, few, trail, position, flight, color, end, at, ground, extra, dust]);
  useEffect(() => () => { geometry.dispose(); puffs.dispose(); plane.dispose(); floor.dispose(); }, [geometry, puffs, plane, floor]);

  useFrame(({ camera }) => {
    const g = group.current;
    if (!g) return;
    const big = Math.min(2.6, Math.max(1, camera.position.y / 380));
    let t = (performance.now() - start.current) / 1000 - at;
    if (loop && t > 0) t %= loop;
    puffs.uniforms.uTime.value = t;
    puffs.uniforms.uBig.value = big;
    floor.uniforms.uTime.value = Math.max(0, t);
    const [, mark] = g.children;
    if (mark && ground) {
      mark.visible = t > 0;
      mark.scale.setScalar(ground.size * big);
    }
  });

  return (
    <group ref={group} position={position}>
      <mesh geometry={geometry} material={puffs} frustumCulled={false} renderOrder={kind === 'march' ? 4 : 6} />
      {ground && <mesh geometry={plane} material={floor} position-y={2.6} frustumCulled={false} renderOrder={4} visible={false} />}
    </group>
  );
}
