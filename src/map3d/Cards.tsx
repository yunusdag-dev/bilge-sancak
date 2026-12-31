/** Boyalı resimlerin çizimi: bütün yapılar, ağaçlar ve dağlar tek çizim çağrısıdır; altlarına yumuşak temas gölgesi düşer. */
import { memo, use, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry,
  ShaderMaterial, TextureLoader, Vector3, type PerspectiveCamera, type Texture,
} from 'three';
import type { GameState } from '../types';
import type { MapTheme } from '../themes/mapThemes';
import { seaSpots } from './Decor';
import { artOf, buildings, nature, SHEET, sorted, type Art, type Card } from './sites';
import { toX, toZ } from './geometry';

export const SELECT_LIFT = 2.5;
const FILE = `${import.meta.env.BASE_URL}map/resimler.webp`;

let sheet: Promise<Texture> | null = null;
let ready = false;
/** Resimler yüklendi mi? Yüklenmediyse harita eski üç boyutlu modellerle çizilir. */
export const cardsReady = () => ready;
/** Resim dosyası bir kez yüklenir; yükleniyor ekranında hazırlanır. */
export function loadSheet(): Promise<Texture> {
  return (sheet ??= new TextureLoader().loadAsync(FILE).then((t) => {
    t.premultiplyAlpha = true; // kenarda koyu çizgi kalmasın
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    uniforms.uSheet.value = t;
    ready = true;
    return t;
  }));
}

const uniforms = {
  uSheet: { value: null as Texture | null },
  uTint: { value: new Vector3(1, 1, 1) },
  uFar: { value: 1 }, // uzaktan bakınca yapılar biraz büyür
  uNow: { value: 0 },
};
const SHARED = /* glsl */ `
  attribute vec4 aSpot; // dünya x, z, boy, yerden yükseklik
  attribute vec4 aMore; // en/boy, yere değen pay, uzakta büyüme, yükselme (+) ya da yıkılma (-) anı
  attribute vec4 aLook; // parlaklık, görünürlük, eğim, ezilme
  uniform float uFar, uNow;
  float grown() { return aSpot.z * mix(1., uFar, aMore.z); }
  float rising() {
    if (aMore.w == 0.) return 1.;
    float age = clamp((uNow - abs(aMore.w)) / .55, 0., 1.);
    float k = age * age * (3. - 2. * age);
    return aMore.w > 0. ? k + sin(age * 3.1416) * .13 : 1. - k;
  }`;
/** Kart ekrana dönüktür; derinliği ise ayakta duran bir levhanınkidir: toprağa gömülmez, mumların arkasında kalır. */
const cardMaterial = new ShaderMaterial({
  transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms,
  vertexShader: /* glsl */ `${SHARED}
    attribute vec4 aCut;
    varying vec2 vAt; varying vec2 vLook;
    void main() {
      float h = grown(), rise = rising(), foot = aMore.y;
      vAt = aCut.xy + uv * aCut.zw;
      vLook = vec2(aLook.x, aLook.y * smoothstep(0., .25, rise));
      vec2 o = vec2((uv.x - .5) * aMore.x * (2. - aLook.w), (uv.y - foot) * rise * aLook.w) * h;
      float c = cos(aLook.z), s = sin(aLook.z);
      o = vec2(c * o.x + s * o.y, c * o.y - s * o.x);
      vec4 p = viewMatrix * vec4(aSpot.x, aSpot.w + .6, aSpot.y, 1.);
      p.xy += o;
      gl_Position = projectionMatrix * p;
      vec4 d = projectionMatrix * viewMatrix * vec4(aSpot.x, aSpot.w + 4. + max(0., uv.y - foot) * h, aSpot.y + max(0., foot - uv.y) * h * 1.8, 1.);
      gl_Position.z = d.z / d.w * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uSheet; uniform vec3 uTint;
    varying vec2 vAt; varying vec2 vLook;
    void main() {
      vec4 t = texture2D(uSheet, vAt);
      if (t.a < .012) discard;
      gl_FragColor = vec4(pow(t.rgb / t.a, vec3(2.2)) * uTint * vLook.x, 1.);
      #include <colorspace_fragment>
      gl_FragColor *= t.a * vLook.y;
    }`,
});
const shadeMaterial = new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms,
  vertexShader: /* glsl */ `${SHARED}
    varying vec2 vUv; varying float vDark;
    void main() {
      vUv = uv - .5;
      float h = grown() * rising(), w = h * aMore.x;
      vDark = aLook.y / (1. + aSpot.w * .035);
      // Işık sol üstten: gölge sağa ve öne uzar
      vec3 p = vec3(aSpot.x + w * .06 + aSpot.w * .3 + vUv.x * w * 1.24, 1.1 + min(aSpot.w, 2.5), aSpot.y - h * .045 + aSpot.w * .12 - vUv.y * w * .74);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: 'varying vec2 vUv; varying float vDark; void main() { float r = length(vUv) * 2.; gl_FragColor = vec4(.055, .028, .012, (1. - smoothstep(.25, 1., r)) * .62 * vDark); }',
});

export interface Look { x: number; z: number; h: number; lift?: number; grow?: number; at?: number; tone?: number; alpha?: number; lean?: number; squash?: number; flip?: boolean }

/** Bir avuç kart: `set` ile yazılır, `count` kadarı çizilir. */
export class Deck {
  readonly cards: Mesh;
  readonly shades: Mesh;
  private readonly geo = new InstancedBufferGeometry();
  private readonly data: Record<'aSpot' | 'aCut' | 'aMore' | 'aLook', InstancedBufferAttribute>;
  constructor(room: number, order = 3) {
    const quad = new PlaneGeometry(1, 1);
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.attributes.position);
    this.geo.setAttribute('uv', quad.attributes.uv);
    const attr = () => new InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.data = { aSpot: attr(), aCut: attr(), aMore: attr(), aLook: attr() };
    for (const [k, a] of Object.entries(this.data)) this.geo.setAttribute(k, a);
    this.geo.instanceCount = 0;
    this.cards = new Mesh(this.geo, cardMaterial);
    this.shades = new Mesh(this.geo, shadeMaterial);
    this.cards.frustumCulled = this.shades.frustumCulled = false;
    this.shades.renderOrder = order - 0.5;
    this.cards.renderOrder = order;
  }
  set count(n: number) { this.geo.instanceCount = n; }
  set(i: number, art: Art, l: Look) {
    const [u, v, w, h, foot] = artOf(art);
    const { aSpot, aCut, aMore, aLook } = this.data;
    aSpot.setXYZW(i, l.x, l.z, l.h, l.lift ?? 0);
    aCut.setXYZW(i, (u + (l.flip ? w : 0)) / SHEET.w, 1 - (v + h) / SHEET.h, (l.flip ? -w : w) / SHEET.w, h / SHEET.h);
    aMore.setXYZW(i, w / h, foot, l.grow ?? 0, l.at ?? 0);
    aLook.setXYZW(i, l.tone ?? 1, l.alpha ?? 1, l.lean ?? 0, l.squash ?? 1);
  }
  send() { for (const a of Object.values(this.data)) a.needsUpdate = true; }
  dispose() { this.geo.dispose(); }
}

/** Temanın ışığı resimlere de vurur. */
const TINTS: Partial<Record<MapTheme['id'], [number, number, number]>> = { parchment: [1.24, 1.16, 1.06], war_room: [1.08, 0.98, 0.86], imperial_campaign: [1.34, 1.32, 1.28], night_siege: [0.58, 0.68, 1.02] };

/** Dokununca seçilecek yapılar; önde duran önce. */
let touchable: { region: string; x: number; z: number; h: number; art: Art; grow: number }[] = [];
const v = new Vector3();
/** Ekrandaki bu noktada (tuvalin sol üstünden piksel) hangi bölgenin yapısı duruyor? */
export function seatAt(camera: PerspectiveCamera, px: number, py: number, w: number, h: number): string | null {
  const scale = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  for (const t of touchable) {
    v.set(t.x, 0, t.z).applyMatrix4(camera.matrixWorldInverse);
    const k = (scale / -v.z) * t.h * (1 + (uniforms.uFar.value - 1) * t.grow);
    const [, , aw, ah, foot] = artOf(t.art);
    const x = px - (w / 2 + (v.x * scale) / -v.z);
    const y = h / 2 - (v.y * scale) / -v.z - py; // ayak noktasından yukarı
    if (Math.abs(x) < (k * aw * 0.4) / ah && y > -foot * k * 0.8 && y < k * 0.72) return t.region;
  }
  return null;
}

const growOf = (c: Card) => (c.region ? (c.art.startsWith('saray') ? 1 : 0.65) : c.art.startsWith('asker') ? 1 : 0.12);

export const Cards = memo(function Cards({ game, selectedId, theme, thin, bare, level }: { level: number; game: GameState; selectedId: string | null; theme: MapTheme; thin: boolean; bare: boolean }) {
  use(loadSheet());
  const invalidate = useThree((s) => s.invalidate);
  const { regions, players, chapter } = game;
  const still = useMemo(() => [
    ...nature().filter((_, i) => !(thin || bare) || i % 2 === 0), // yavaş telefonda orman seyrelir
    ...seaSpots(8, 40, 9, 190).map(([x, y], i): Card => ({ art: 'kadirga', x, y, h: 17 + (i % 3) * 2, flip: i % 2 === 1 })),
  ], [thin, bare]);
  const town = useMemo(() => buildings({ regions, players, chapter } as GameState), [regions, players, chapter]);
  const deck = useMemo(() => new Deck(still.length + 400), [still]);
  useEffect(() => () => deck.dispose(), [deck]);
  useLayoutEffect(() => { uniforms.uTint.value.set(...(TINTS[theme.id] ?? [1, 1, 1])); invalidate(); }, [theme, invalidate]);

  // El değiştiren yerin eski yapısı çöker, yenisi yerden yükselir
  const before = useRef<Map<string, Card> | null>(null);
  const busyTill = useRef(0);
  const changes = useMemo(() => {
    const seats = new Map(town.filter((c) => c.region).map((c) => [c.region!, c]));
    const old = before.current;
    before.current = seats;
    const at = performance.now() / 1000 + 0.45;
    const moved = new Map<string, number>();
    const fallen: Card[] = [];
    if (old) for (const [id, c] of seats) { const o = old.get(id); if (o && o.art !== c.art) { moved.set(id, at); fallen.push(o); } }
    if (moved.size) busyTill.current = (at + 1) * 1000;
    return { moved, fallen, at };
  }, [town]);

  useLayoutEffect(() => {
    const ghosts = new Set(changes.fallen);
    const all = sorted([...still, ...town, ...changes.fallen]);
    all.forEach((c, i) => deck.set(i, c.art, {
      x: toX(c.x), z: toZ(c.y), h: c.h, lift: c.art === 'kadirga' ? level : c.region && c.region === selectedId ? SELECT_LIFT : 0, grow: growOf(c), tone: c.tone, flip: c.flip,
      at: ghosts.has(c) ? -changes.at : c.region ? changes.moved.get(c.region) ?? 0 : 0,
    }));
    deck.count = all.length;
    deck.send();
    touchable = town.filter((c) => c.region).sort((a, b) => b.y - a.y).map((c) => ({ region: c.region!, x: toX(c.x), z: toZ(c.y), h: c.h, art: c.art, grow: growOf(c) }));
    invalidate();
  }, [deck, still, town, changes, selectedId, level, invalidate]);

  useFrame(({ camera, size }) => {
    const d = camera.position.length() ? Math.hypot(camera.position.y, camera.position.y * Math.tan(0.4)) : 1;
    const near = size.height / 0.95 / 0.6306; // haritanın açıldığı uzaklık (Rig.tsx)
    uniforms.uFar.value = Math.min(1.75, Math.max(1, (d / near) ** 0.7));
    const now = performance.now();
    uniforms.uNow.value = now / 1000;
    if (now < busyTill.current) invalidate();
  }, -1);
  return <><primitive object={deck.shades} /><primitive object={deck.cards} /></>;
});
