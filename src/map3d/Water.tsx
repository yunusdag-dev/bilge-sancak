/**
 * Canlı deniz ve bulutlar. Kıyıya uzaklık bir kez hesaplanıp dokuya yazılır; derinlik rengi, kıyıya vuran köpük
 * ve ışıltı ondan çıkar. Yalnızca tam görünümde kullanılır; performans modunda eski durağan deniz kalır.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color, CustomBlending, DataTexture, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, MeshLambertMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry,
  RedFormat, ShaderMaterial, Vector3,
} from 'three';
import { MAP_BACKDROP, MAP_HEIGHT, MAP_WIDTH, REGIONS } from '../data/regions';
import type { MapTheme } from '../themes/mapThemes';
import { noiseTexture } from './Blast';
import { wind } from './paint';
import { Pace } from './quality';
import { distances } from './shore';

const REACH = 96; // bundan uzağı açık denizdir
const MARGIN = 120;
const FULL = [MAP_WIDTH + MARGIN * 2, MAP_HEIGHT + MARGIN * 2];
const CELL = 2.2; // dokudaki bir noktanın haritadaki eni

let shore: DataTexture | null = null;
export function shoreTexture(): DataTexture {
  if (shore) return shore;
  const [w, h] = [Math.round(FULL[0] / CELL), Math.round(FULL[1] / CELL)];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.scale(w / FULL[0], h / FULL[1]);
  x.translate(MARGIN, MARGIN);
  x.fill(new Path2D(MAP_BACKDROP), 'evenodd');
  for (const r of REGIONS) x.fill(new Path2D(r.d), 'evenodd');
  const pixels = x.getImageData(0, 0, w, h).data;
  const land = new Uint8Array(w * h);
  for (let i = 0; i < land.length; i++) land[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
  const far = distances(land, w, h);
  const data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, (far[i] * CELL * 255) / REACH);
  shore = new DataTexture(data, w, h, RedFormat);
  shore.minFilter = shore.magFilter = LinearFilter;
  shore.unpackAlignment = 1;
  shore.needsUpdate = true;
  return shore;
}

/** Suyun ve bulutların ortak saati (sn). Çizim durunca o da durur; yeniden başlayınca su sıçramaz. */
export const tide = wind;

const SHORE_GLSL = /* glsl */ `
uniform sampler2D uShore; uniform sampler2D uNoise; uniform float uTide;
float shoreAt(vec2 p) { return texture2D(uShore, (p + vec2(${(FULL[0] / 2).toFixed(1)}, ${(FULL[1] / 2).toFixed(1)})) / vec2(${FULL[0].toFixed(1)}, ${FULL[1].toFixed(1)})).r * ${REACH.toFixed(1)}; }
`;

/** Parşömendeki deniz: soluk mürekkep, kıyıya koşut çizgiler, enlem boylam ağı, iki çizgili bordür ve yırtık kenar. */
const SHEET = /* glsl */ `  {
    float mark = texture2D(uNoise, sp * .0021).r, fib = texture2D(uNoise, vec2(sp.x * .021, sp.y * .19)).r;
    float rd = d + (n1 - .5) * 3.;
    water = mix(uDeep, uMid, smoothstep(.35, .8, mark) * .5);
    water = mix(water, uNear, exp(-max(0., rd) * .13) * .85);
    water *= .88 + fib * .16 + (n2 - .5) * .1;
    // Kıyıya koşut gravür çizgileri
    float rings = abs(fract(d / 5.2) - .5) * 2.;
    water = mix(water, uNear * .72, smoothstep(.72, .95, rings) * smoothstep(17., 4., d) * (.5 + .5 * fine) * .45);
    vec2 cellLine = abs(fract(sp / 148. + .5) - .5) * 148.;
    float grat = 1. - smoothstep(.35, .35 + length(fwidth(sp)) * .9, min(cellLine.x, cellLine.y));
    water = mix(water, vec3(.16, .09, .04), grat * .34);
    float coast = 1. - smoothstep(.9, 2.2, d);
    water = mix(water, vec3(.13, .10, .07), coast * .7);
    // Kâğıdın yıpranmış, yanık kenarı ve iki çizgili bordürü
    vec2 rest = uSheet - abs(sp);
    float torn = min(rest.x, rest.y) - texture2D(uNoise, sp * .0031).r * 26. - texture2D(uNoise, sp * .017).r * 9.;
    if (torn < 0.) discard;
    float rim = min(rest.x, rest.y) - 62.;
    float lw = .7 + length(fwidth(sp)) * .5;
    float along = rest.x < rest.y ? sp.y : sp.x;
    float frame = max(1. - smoothstep(lw, lw * 2., abs(rim)), 1. - smoothstep(lw, lw * 2., abs(rim - 11.)));
    float bars = step(0., rim) * step(rim, 11.) * step(.5, fract(along / 118.));
    water = mix(water, mix(uDeep, vec3(.72, .56, .33), .5), smoothstep(10., -4., rim));
    water = mix(water, vec3(.10, .055, .028), max(frame * .85, bars * .72));
    water *= mix(.34, 1., smoothstep(0., 26., torn));
    diffuseColor.rgb = water; foam = 1.;
  }`;

/** Denizin malzemesi: ışığı, gölgeyi ve sisi öteki yüzeylerle aynı alır, yalnız rengi ve parıltısı kendinindir. */
export function seaMaterial(t: MapTheme, lake = false): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: '#ffffff' });
  const uniforms = {
    uShore: { value: shoreTexture() }, uNoise: { value: noiseTexture() }, uTide: tide,
    uDeep: { value: new Color(lake ? t.water[0] : t.sea) }, uMid: { value: new Color(lake ? t.water[0] : t.shore[0]) }, uNear: { value: new Color(lake ? t.water[1] : t.shore[1]) },
    uSun: { value: new Vector3(...t.sun.from).normalize() }, uGlint: { value: new Color(t.sun.color).multiplyScalar(t.waves) }, uWaves: { value: t.waves }, uSheet: { value: [MAP_WIDTH * 0.6, MAP_HEIGHT * 0.58] },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `varying vec3 vSea;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.)).xyz;')}`;
    s.fragmentShader = `varying vec3 vSea; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uNear; uniform vec3 uSun; uniform vec3 uGlint; uniform float uWaves; uniform vec2 uSheet;\n${SHORE_GLSL}\n${s.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 sp = vSea.xz;
        vec2 swell = vec2(uTide * .0042, uTide * .0031);
        vec2 q1 = sp * .0052 + swell, q2 = sp * .0137 - swell.yx * 1.7;
        float n0 = texture2D(uNoise, sp * .00113 + swell * .2).r;
        float n1 = texture2D(uNoise, q1).r;
        // Uzaktan bakınca küçük dalgalar birbirine girip pul pul görünmesin: ayrıntı ekrandaki boyuna göre silinir
        float fine = 1. - smoothstep(1.1, 2.6, length(fwidth(sp)));
        float n2 = mix(.5, texture2D(uNoise, q2).r, .25 + .75 * fine);
        // Yüzeyin eğimi: iki dalga katmanının farkından
        vec2 slope = vec2(texture2D(uNoise, q1 + vec2(.012, 0.)).r - n1, texture2D(uNoise, q1 + vec2(0., .012)).r - n1) * 1.2
          + vec2(texture2D(uNoise, q2 + vec2(.014, 0.)).r - n2, texture2D(uNoise, q2 + vec2(0., .014)).r - n2) * fine;
        float open = 1. - smoothstep(.62, .9, length(sp - vec2(0., ${(MAP_HEIGHT * 0.08).toFixed(1)})) / ${(MAP_WIDTH * 0.76).toFixed(1)}); // kıyı, haritanın kenarında silinir
        float d = ${lake ? '3. + n2 * 14.' : 'shoreAt(sp)'};
        float s = d + (n1 - .5) * 13. + (n2 - .5) * 5.;
        vec3 water = mix(uNear, uMid, smoothstep(2., 13., s));
        water = mix(water, uDeep, max(smoothstep(11., 40., s), 1. - open));
        water *= 1. + ((n0 - .5) * .5 + (n1 - .5) * .32 + (n2 - .5) * .22) * uWaves * open;
        // Kıyıya yürüyen köpük çizgileri ve kıyıyı yalayan ince dudak
        float roll = fract(d * .052 + uTide * .085 + n1 * .55);
        float line = smoothstep(.0, .035, roll) * smoothstep(.2, .05, roll) * smoothstep(24., 7., d) * smoothstep(.36, .62, n2 + n0 * .25);
        float lip = smoothstep(3.6 + sin(uTide * .9 + n0 * 22.) * 1.1, 1.6, d + (n2 - .5) * 3.);
        // Açık denizde kısa dalga sırtları
        float crest = smoothstep(.055, .0, abs(n2 - .56 - (n1 - .5) * .35)) * smoothstep(.54, .72, n1) * smoothstep(14., 34., d);
        float foam = clamp(${lake ? 'lip * .0' : 'line * .8 + lip * .75 + crest * .34 * fine'}, 0., 1.) * open * min(1., uWaves * 1.2);
        diffuseColor.rgb = mix(water, vec3(.93, .98, 1.), foam * .82);
        vec3 seaN = normalize(vec3(-slope.x * 2.6, 1., -slope.y * 2.6));
        vec3 seaV = normalize(cameraPosition - vSea);
        float shine = max(0., dot(seaN, normalize(uSun + seaV)));
        // Güneş, küçük dalgaların sırtında kıvılcım gibi kırılır
        float spark = smoothstep(.56, .8, texture2D(uNoise, sp * .061 + swell * 5.).r * .55 + texture2D(uNoise, sp * .037 - swell.yx * 6.).r * .55);
        ${t.paper ? SHEET : ''}
        vec3 glint = uGlint * (pow(shine, 60.) * spark * .9 * fine + pow(shine, 10.) * .05) * (1. - foam) * open;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glint;')
      // Haritanın kenarında deniz, silinen kara ve arka planla tam aynı renkte biter
      .replace('#include <opaque_fragment>', `${t.paper ? '' : 'outgoingLight = mix(uDeep, outgoingLight, open);\n'}#include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => `deniz${lake ? '-gol' : ''}${t.paper ? '-kagit' : ''}`;
  return m;
}

const SPAN = [MAP_WIDTH + 500, MAP_HEIGHT * 0.96];
const CLOUDS = 13;

const CLOUD_VERT = /* glsl */ `
attribute vec2 aHome; attribute vec3 aOff; attribute vec3 aInfo; // boy, tohum, hız
varying vec2 vUv; varying float vSeed; varying float vFade; varying float vHigh;
${SHORE_GLSL}
void main() {
  vUv = uv; vSeed = aInfo.y; vHigh = aOff.y;
  float x = mod(aHome.x + uTide * aInfo.z, ${SPAN[0].toFixed(1)}) - ${(SPAN[0] / 2).toFixed(1)};
  vec3 at = vec3(x, 96., aHome.y);
  // Karanın üstünde incelir, kenarda ve yakın bakışta silinir: haritayı hiç örtmez
  float sea = smoothstep(4., 46., shoreAt(at.xz));
  vFade = mix(.28, 1., sea) * smoothstep(${(SPAN[0] / 2).toFixed(1)}, ${(SPAN[0] / 2 - 170).toFixed(1)}, abs(x)) * smoothstep(330., 620., cameraPosition.y);
  float breathe = 1. + sin(uTide * .22 + aInfo.y * 40.) * .05;
#ifdef SHADE
  vec4 mv = viewMatrix * vec4(at.x + 46. + aOff.x + position.x * aInfo.x * 1.1, 2.4, at.z + 34. + aOff.z - position.y * aInfo.x * 1.1, 1.);
#else
  vec4 mv = viewMatrix * vec4(at + aOff * breathe, 1.);
  mv.xy += position.xy * aInfo.x * breathe;
#endif
  gl_Position = vFade < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; // görünmeyen bulut hiç boyanmaz
}`;

const CLOUD_FRAG = /* glsl */ `
varying vec2 vUv; varying float vSeed; varying float vFade; varying float vHigh;
uniform sampler2D uNoise; uniform float uTide; uniform vec3 uLit; uniform vec3 uShade; uniform float uPower;
void main() {
  vec2 c = vUv * 2. - 1.;
  float r = length(c);
#ifdef SHADE
  float a = smoothstep(1., .1, r) * vFade * uPower * .1;
  gl_FragColor = vec4(uShade * .12 * a, a);
#else
  vec2 at = vUv * .34 + vec2(vSeed * 7.1, vSeed * 3.7) + uTide * .0035;
  float n = texture2D(uNoise, at).r * .68 + texture2D(uNoise, at * 2.7 + .3).r * .32;
  float up = texture2D(uNoise, at + vec2(-.03, .045)).r;
  float a = smoothstep(.98, .28, r + (n - .5) * 1.5) * smoothstep(1., .7, r) * vFade * uPower;
  float lit = clamp(.6 + c.y * .34 + (n - up) * 1.7 + vHigh * .012, 0., 1.);
  gl_FragColor = vec4(mix(uShade, uLit, lit) * a, a);
#endif
  if (a < .004) discard;
  #include <colorspace_fragment>
}`;

export const Clouds = memo(function Clouds({ theme }: { theme: MapTheme }) {
  const sky = theme.clouds;
  const parts = useMemo(() => {
    let s = 77;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const make = (per: number, shade: boolean) => {
      s = 77;
      const [home, off, info]: number[][] = [[], [], []];
      for (let i = 0; i < CLOUDS; i++) {
        const [x, z] = [((i * 0.618) % 1) * SPAN[0], (((i * 0.38) % 1) - 0.5) * SPAN[1]];
        const [big, speed] = [0.75 + rnd() * 0.75, 5 + (i % 4) * 1.1];
        for (let k = 0; k < per; k++) {
          const a = k * 2.4 + rnd();
          const out = Math.sqrt(k / per) * 78 * big;
          home.push(x, z);
          off.push(shade ? 0 : Math.cos(a) * out * 1.25, shade ? 0 : (1 - k / per) * 24 * big + rnd() * 8, shade ? 0 : Math.sin(a) * out * 0.62);
          info.push((shade ? 210 : 92 - (k / per) * 34) * big, (i * 0.37 + k * 0.618) % 1, speed);
        }
      }
      const quad = new PlaneGeometry(1, 1);
      const g = new InstancedBufferGeometry();
      g.index = quad.index;
      g.setAttribute('position', quad.attributes.position);
      g.setAttribute('uv', quad.attributes.uv);
      g.setAttribute('aHome', new InstancedBufferAttribute(new Float32Array(home), 2));
      g.setAttribute('aOff', new InstancedBufferAttribute(new Float32Array(off), 3));
      g.setAttribute('aInfo', new InstancedBufferAttribute(new Float32Array(info), 3));
      g.instanceCount = CLOUDS * per;
      return g;
    };
    const mat = (shade: boolean) => new ShaderMaterial({
      vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, defines: shade ? { SHADE: 1 } : {}, transparent: true, depthWrite: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uShore: { value: shoreTexture() }, uNoise: { value: noiseTexture() }, uTide: tide, uLit: { value: new Color(sky?.lit) }, uShade: { value: new Color(sky?.shade) }, uPower: { value: sky?.power ?? 0 } },
    });
    return { puffs: make(18, false), shades: make(1, true), puff: mat(false), shade: mat(true) };
  }, [sky]);
  useEffect(() => () => { parts.puffs.dispose(); parts.shades.dispose(); parts.puff.dispose(); parts.shade.dispose(); }, [parts]);
  if (!sky) return null;
  return (
    <>
      <mesh geometry={parts.shades} material={parts.shade} frustumCulled={false} renderOrder={3} />
      <mesh geometry={parts.puffs} material={parts.puff} frustumCulled={false} renderOrder={8} />
    </>
  );
});

const VEIL_VERT = /* glsl */ `
attribute vec4 aPuff; // ekrandaki yer, boy, tohum
uniform float uOpen; uniform float uAspect;
varying vec2 vUv; varying float vSeed; varying float vHide;
void main() {
  vUv = uv; vSeed = aPuff.w;
  if (vSeed < 0.) { gl_Position = vec4(position.xy * 2., 0., 1.); vHide = 1. - smoothstep(.05, .34, uOpen); return; }
  float go = uOpen * uOpen * (3. - 2. * uOpen);
  vec2 at = aPuff.xy + normalize(aPuff.xy) * go * (1.5 + vSeed * .5);
  float size = aPuff.z * (1. + go * .7);
  vHide = 1. - smoothstep(.55, 1., uOpen);
  gl_Position = vec4(at + position.xy * size * vec2(max(1., 1. / uAspect), max(1., uAspect)), 0., 1.);
}`;
const VEIL_FRAG = /* glsl */ `
varying vec2 vUv; varying float vSeed; varying float vHide;
uniform sampler2D uNoise; uniform float uOpen; uniform vec3 uLit; uniform vec3 uShade;
void main() {
  vec2 c = vUv * 2. - 1.;
  vec2 at = vUv * .7 + vSeed * vec2(7.1, 3.7) + uOpen * .05;
  float n = texture2D(uNoise, at).r * .7 + texture2D(uNoise, at * 2.6 + .3).r * .3;
  float a = vSeed < 0. ? vHide : smoothstep(.96, .46, length(c) + (n - .5) * 1.5) * smoothstep(1., .75, length(c)) * vHide;
  float lit = vSeed < 0. ? .62 : clamp(.6 + c.y * .34 + (n - texture2D(uNoise, at + vec2(-.03, .045)).r) * 1.8, 0., 1.);
  gl_FragColor = vec4(mix(uShade, uLit, lit) * a, a);
  if (a < .004) discard;
  #include <colorspace_fragment>
}`;
const OPEN_S = 1.9;
/** Perdenin bir karede ne kadar ilerleyeceği (sn). İlk ağır karelerde atlamaz; yavaş telefonda ise harita bulutun altında kalmaz. */
export const veilStep = (delta: number, sinceMs: number) => Math.min(delta, sinceMs > 2500 ? 0.5 : 0.05) / OPEN_S;

/** Harita açılırken ekranı kaplayan bulutlar iki yana çekilir; `onOpen` yarısında haber verir (yazılar o zaman belirsin). */
export function Veil({ theme, onOpen }: { theme: MapTheme; onOpen: () => void }) {
  const [gone, setGone] = useState(false);
  const invalidate = useThree((s) => s.invalidate);
  const { width, height } = useThree((s) => s.size);
  const told = useRef(false);
  const born = useRef(0);
  const mesh = useMemo(() => {
    const puffs = [0, 0, 1, -1];
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = Math.sqrt((i + 0.6) / 26) * 1.2;
      puffs.push(Math.cos(a) * r, Math.sin(a) * r, 0.62 + ((i * 0.37) % 1) * 0.3, (i * 0.618) % 1);
    }
    const quad = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aPuff', new InstancedBufferAttribute(new Float32Array(puffs), 4));
    g.instanceCount = puffs.length / 4;
    const m = new ShaderMaterial({
      vertexShader: VEIL_VERT, fragmentShader: VEIL_FRAG, transparent: true, depthWrite: false, depthTest: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uNoise: { value: noiseTexture() }, uOpen: { value: 0 }, uAspect: { value: 1 }, uLit: { value: new Color(theme.clouds?.lit) }, uShade: { value: new Color(theme.clouds?.shade) } },
    });
    return { g, m };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { mesh.g.dispose(); mesh.m.dispose(); }, [mesh]);
  useFrame((_, delta) => {
    if (gone) return;
    const u = mesh.m.uniforms;
    u.uAspect.value = width / Math.max(1, height);
    born.current ||= performance.now();
    u.uOpen.value = Math.min(1, u.uOpen.value + veilStep(delta, performance.now() - born.current));
    if (u.uOpen.value > 0.4 && !told.current) { told.current = true; onOpen(); }
    if (u.uOpen.value >= 1) setGone(true);
    invalidate();
  });
  return gone ? null : <mesh geometry={mesh.g} material={mesh.m} frustumCulled={false} renderOrder={50} />;
}

const BUSY_MS = 2500; // dokunuştan sonra bu süre boyunca tam hız
const IDLE_MS = 60_000;
let tooSlow = false; // en sade basamakta bile akmadı: deniz durur, görüntüsü aynı kalır

/**
 * Haritanın saati. Dokunurken ve savaşta telefonun verebildiği kadar (saniyede 60) kare ister, kimse dokunmazken 30.
 * Soru açıkken, uygulama arkadayken ve bir dakika dokunulmayınca durur; telefon ısınmasın.
 * Tam hızda akarken ölçer: telefon yetişemiyorsa `onSlow` ile görüntü bir basamak sadeleşir (quality.ts).
 */
export function Tide({ paused, busy, lowest, onSlow }: { paused: boolean; busy: boolean; lowest: boolean; onSlow: (steps: number) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const last = useRef(0);
  const fast = useRef(false);
  const [pace] = useState(() => new Pace());
  const latest = useRef({ busy, lowest, onSlow });
  latest.current = { busy, lowest, onSlow };
  const [calm] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => pace.rest(performance.now(), 4000), [pace]);
  useFrame(() => {
    const now = performance.now();
    if (!calm && !tooSlow) tide.value += Math.min(0.1, Math.max(0, (now - last.current) / 1000));
    last.current = now;
    if (!fast.current) return pace.pause();
    const [verdict, steps] = pace.frame(now, latest.current.lowest);
    if (verdict === 'down') { pace.rest(now, 1200); latest.current.onSlow(steps); }
    if (verdict === 'stuck') tooSlow = true;
  });
  useEffect(() => {
    fast.current = false;
    if (paused || tooSlow) return;
    let touched = performance.now();
    let asked = 0;
    let raf = 0;
    const loop = () => {
      if (tooSlow) { fast.current = false; return; }
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const still = now - touched;
      const quick = latest.current.busy || still < BUSY_MS;
      // 120 Hz ekranda iki karede bir çizilir; 60 ve 90 Hz ekranda her kare
      if (document.hidden || still > IDLE_MS || (calm && !quick) || now - asked < (quick ? 10 : 30)) { if (!quick || document.hidden) fast.current = false; return; }
      fast.current = quick;
      asked = now;
      invalidate();
    };
    raf = requestAnimationFrame(loop);
    const wake = () => { touched = performance.now(); };
    const events = ['pointerdown', 'pointermove', 'wheel'] as const;
    for (const e of events) window.addEventListener(e, wake, { passive: true });
    return () => { cancelAnimationFrame(raf); fast.current = false; for (const e of events) window.removeEventListener(e, wake); };
  }, [paused, calm, invalidate]);
  return null;
}
