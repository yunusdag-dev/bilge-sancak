/** Temaların sahne süsleri: masa ve çerçeve, pusula, yelkenliler, meşaleler. Hepsi kodla üretilir. Canlı deniz ve bulutlar Water.tsx'te; buradaki dalga izi ve bulut yalnız performans modunundur. */
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, IcosahedronGeometry, InstancedMesh, LinearFilter,
  LinearMipmapLinearFilter, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';
import { useFrame } from '@react-three/fiber';
import type { GameState } from '../types';
import type { MapTheme } from '../themes/mapThemes';
import { GREAT_CITIES } from '../data/realms';
import { MAP_BACKDROP, MAP_HEIGHT, MAP_WIDTH, REGION_MAP } from '../data/regions';
import { inPlay } from '../utils/engine';
import { BOUNDS, insideRing, LANDS, parsePath, regionAt, ribbon, toX, toZ, type Pt } from './geometry';
import { join, modelMaterial, paint } from './paint';
import { shipShape } from './shapes';
import { tide } from './Water';

/** Masa üstündeki haritanın yarım eni ve boyu. */
export const BOARD: [number, number] = [MAP_WIDTH * 0.6, MAP_HEIGHT * 0.58];

const random = (seed: number) => { let s = seed; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); };

let shoreRings: ReturnType<typeof parsePath> | null = null;
/** Karadan en az `gap` uzakta açık deniz noktaları; her açılışta aynı. */
export function seaSpots(count: number, gap: number, seed: number, apart = 0): Pt[] {
  shoreRings ??= parsePath(MAP_BACKDROP);
  const land = (x: number, y: number) => regionAt(x, y) !== null || shoreRings!.filter((r) => insideRing(r, x, y)).length % 2 === 1;
  const rnd = random(seed);
  const out: Pt[] = [];
  for (let i = 0; i < count * 40 && out.length < count; i++) {
    const x = BOUNDS.x0 - 60 + rnd() * (BOUNDS.x1 - BOUNDS.x0 + 120);
    const y = BOUNDS.y0 - 60 + rnd() * (BOUNDS.y1 - BOUNDS.y0 + 120);
    if (apart && out.some((p) => Math.hypot(p[0] - x, p[1] - y) < apart)) continue;
    if ([[0, 0], [gap, 0], [-gap, 0], [0, gap], [0, -gap], [gap * 0.7, gap * 0.7], [-gap * 0.7, gap * 0.7], [gap * 0.7, -gap * 0.7], [-gap * 0.7, -gap * 0.7]].every(([a, b]) => !land(x + a, y + b))) out.push([x, y]);
  }
  return out;
}

const temp = new Object3D();
function put(m: InstancedMesh | null, list: Pt[], y: number, size: (i: number) => number, turn: (i: number) => number) {
  if (!m) return;
  list.forEach(([x, z], i) => {
    temp.position.set(toX(x), y, toZ(z));
    temp.rotation.set(0, turn(i), 0);
    temp.scale.setScalar(size(i));
    temp.updateMatrix();
    m.setMatrixAt(i, temp.matrix);
  });
  m.instanceMatrix.needsUpdate = true;
  m.computeBoundingSphere();
}

// ---------- Savaş odası ----------

/** Tahta dokusu: damarlar ve ek yerleri. */
export function wood(tint = [122, 74, 40]): DataTexture {
  const [w, h] = [1024, 1024];
  const data = new Uint8Array(w * h * 4);
  const rnd = random(5);
  const plank = Array.from({ length: 4 }, () => 0.82 + rnd() * 0.3);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w) / 4; // tahta 64 birim en, doku dört kat sık
    const p = Math.floor(y / 64);
    const vein = Math.sin((y % 64) * 0.55 + Math.sin((x / w) * Math.PI * 2 + p * 2) * 3.2 + Math.sin((x / w) * Math.PI * 6 + p) * 0.8);
    const l = plank[p] * (y % 64 < 2 ? 0.45 : 1) * (0.9 + vein * 0.1) * (0.95 + rnd() * 0.1);
    data.set([tint[0] * l, tint[1] * l, tint[2] * l, 255].map((v) => Math.min(255, v)), i * 4);
  }
  const t = new DataTexture(data, w, h, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Eski deniz haritalarındaki rüzgâr çizgileri ve pusula gülü. */
export function compass(cx: number, cy: number): { rays: BufferGeometry; rose: BufferGeometry } {
  const [bx, by] = BOARD;
  const rays: Pt[][] = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const reach = Math.min(...[[dx, bx - (cx - MAP_WIDTH / 2)], [-dx, bx + (cx - MAP_WIDTH / 2)], [dy, by - (cy - MAP_HEIGHT / 2)], [-dy, by + (cy - MAP_HEIGHT / 2)]].filter(([d]) => d > 1e-6).map(([d, room]) => room / d));
    rays.push([[cx + dx * 20, cy + dy * 20], [cx + dx * reach, cy + dy * reach]]);
  }
  const star: BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 26 : 44;
    for (const side of [0, 1]) {
      const g = new BufferGeometry().copy(new PlaneGeometry(1, 1).toNonIndexed() as unknown as BufferGeometry);
      const p = g.attributes.position;
      const x = side ? 6 : -6;
      [[0, 0], [0, -long], [x, -8], [0, 0], [0, 0], [0, 0]].forEach(([a, b], k) => p.setXYZ(k, a, 0, b));
      const n = g.attributes.normal;
      for (let k = 0; k < 6; k++) n.setXYZ(k, 0, 1, 0);
      star.push(paint(g.rotateY((-i * Math.PI) / 4), side ? '#8a2f22' : '#e6c67a'));
    }
  }
  star.push(paint(new TorusGeometry(30, 0.9, 10, 96).rotateX(Math.PI / 2), '#e6c67a'), paint(new CylinderGeometry(4, 4, 1, 32), '#e6c67a'));
  return { rays: ribbon(rays, 0.45, 0.45, { closed: false }), rose: join(star).translate(toX(cx), 0, toZ(cy)) };
}

/** Çerçeve, pirinç köşeler ve masadaki eşya: mum, parşömen, altın, hançer. */
function tableware(): BufferGeometry {
  const [bx, by] = BOARD;
  const parts: BufferGeometry[] = [];
  const rail = 34;
  for (const s of [-1, 1]) {
    parts.push(paint(new BoxGeometry(bx * 2 + rail * 2, 30, rail).translate(0, 0, s * (by + rail / 2)), '#4a2a16'), paint(new BoxGeometry(rail, 30, by * 2).translate(s * (bx + rail / 2), 0, 0), '#4a2a16'));
    parts.push(paint(new BoxGeometry(bx * 2, 4, 5).translate(0, 14, s * (by + 3)), '#c79a45'), paint(new BoxGeometry(5, 4, by * 2).translate(s * (bx + 3), 14, 0), '#c79a45'));
    for (const q of [-1, 1]) parts.push(paint(new CylinderGeometry(26, 28, 34, 8).translate(s * (bx + rail / 2), 1, q * (by + rail / 2)), '#c79a45'));
  }
  for (const [x, z] of CANDLES) {
    parts.push(paint(new CylinderGeometry(46, 52, 10, 40).translate(x, -10, z), '#b98a3a'), paint(new CylinderGeometry(17, 19, 80, 28).translate(x, 32, z), '#f1e6c8'),
      paint(new SphereGeometry(8, 16, 12).translate(x + 15, 58, z + 8), '#f1e6c8'));
  }
  return join([...parts, ...tableTrinkets()]);
}
/** Haritanın çevresine bırakılmış eşya: rulolar, altın yığınları, hançer. */
export function tableTrinkets(): BufferGeometry[] {
  const by = BOARD[1];
  const parts: BufferGeometry[] = [];
  const scroll = (x: number, z: number, turn: number, len: number) => parts.push(
    paint(new CylinderGeometry(13, 13, len, 28).rotateZ(Math.PI / 2).rotateY(turn).translate(x, 0, z), '#e4d2a4'),
    paint(new CylinderGeometry(14, 14, 10, 28).rotateZ(Math.PI / 2).rotateY(turn).translate(x, 0, z), '#9d2433'));
  for (const s of [-1, 1]) {
    const z = s * (by + 190);
    scroll(-s * 330, z, 0.35 * s, 230);
    scroll(-s * 300, z + s * 70, -0.15, 200);
    // Altın yığınları
    for (let i = 0; i < 7; i++) parts.push(paint(new CylinderGeometry(15, 15, 5 + (i % 4) * 7, 28).translate(s * 120 + (i % 3) * 33, -12 + ((i % 4) * 7) / 2, z + Math.floor(i / 3) * 31 * s), '#e0b140'));
    // Hançer
    parts.push(paint(new ConeGeometry(9, 130, 4).scale(1, 1, 0.3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(0.7).translate(s * 420, -10, z - s * 30), '#d5dbe0'),
      paint(new CylinderGeometry(7, 9, 56, 8).rotateZ(Math.PI / 2).rotateY(0.7 + Math.PI / 2).translate(s * 420 - Math.sin(0.7) * 88, -9, z - s * 30 - Math.cos(0.7) * 88), '#5d2a1a'));
  }
  return parts;
}
export const CANDLES: [number, number][] = [[-BOARD[0] * 0.05, -BOARD[1] - 150], [BOARD[0] * 0.62, -BOARD[1] - 190], [-BOARD[0] * 0.12, BOARD[1] + 150], [-BOARD[0] - 130, -BOARD[1] * 0.35], [BOARD[0] + 130, BOARD[1] * 0.3]];

// ---------- ışıklar ----------

/** Yere düşen yumuşak ışık halkası; üst üste gelince parlar. */
export const glow = (color: string, power: number) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending,
  uniforms: { tone: { value: new Color(color) }, power: { value: power }, uTide: tide },
  vertexShader: 'varying vec2 v; varying float beat; uniform float uTide; void main(){ v=uv; float own=instanceMatrix[3][0]*.37; beat=1.+sin(uTide*9.+own)*.07+sin(uTide*21.+own*2.)*.045; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 v; varying float beat; uniform vec3 tone; uniform float power;
    void main(){ float r=length(v-.5)*2.; float a=pow(max(0.,1.-r),2.2)*power*beat; gl_FragColor=vec4(tone*a,1.);
    #include <colorspace_fragment>
    }`,
});
export const disc = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const flameShape = new ConeGeometry(1, 3.4, 12, 5).translate(0, 1.4, 0);
export const flame = new MeshBasicMaterial({ color: new Color('#ffb648').multiplyScalar(2.2) }); // 1'den parlak: ışıma etkisi yakalar
// Alev, canlı denizle aynı saatte dalgalanır; her ateş kendi temposunda
flame.onBeforeCompile = (s) => {
  s.uniforms.uTide = tide;
  s.vertexShader = `uniform float uTide;\n${s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float own = instanceMatrix[3][0] * .37 + instanceMatrix[3][2] * .21;
    float tip = max(0., position.y + .3);
    transformed.y *= 1. + sin(uTide * 11. + own) * .12 + sin(uTide * 23. + own * 2.) * .07;
    transformed.x += sin(uTide * 7.5 + own * 1.7 - tip) * .11 * tip;
    transformed.z += cos(uTide * 6.1 + own - tip) * .08 * tip;`)}`;
};

const Table = memo(function Table() {
  const parts = useMemo(() => {
    const t = wood();
    t.repeat.set(9, 9);
    const [x, y] = seaSpots(1, 62, 21)[0] ?? [120, 900];
    return { t, ware: tableware(), ...compass(x, y) };
  }, []);
  const mats = useMemo(() => ({ rays: new MeshBasicMaterial({ color: '#e6c67a', transparent: true, opacity: 0.2, side: DoubleSide, depthWrite: false }), candle: glow('#ffb95e', 0.55) }), []);
  const lights = useRef<InstancedMesh>(null);
  const fires = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    CANDLES.forEach(([x, z], i) => {
      temp.rotation.set(0, 0, 0);
      temp.position.set(x, -14, z); temp.scale.setScalar(760); temp.updateMatrix(); lights.current!.setMatrixAt(i, temp.matrix);
      temp.position.set(x, 74, z); temp.scale.setScalar(8); temp.updateMatrix(); fires.current!.setMatrixAt(i, temp.matrix);
    });
    for (const m of [lights.current!, fires.current!]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }, []);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-34} receiveShadow><planeGeometry args={[9000, 9000]} /><meshLambertMaterial map={parts.t} /></mesh>
      <mesh geometry={parts.ware} material={modelMaterial} position-y={-16} castShadow receiveShadow />
      <mesh geometry={parts.rays} material={mats.rays} position-y={-16.5} />
      <mesh geometry={parts.rose} material={modelMaterial} position-y={-16} />
      <instancedMesh ref={lights} args={[disc, mats.candle, CANDLES.length]} position-y={0} renderOrder={2} />
      <instancedMesh ref={fires} args={[flameShape, flame, CANDLES.length]} />
    </>
  );
});

// ---------- Sefere çıkış ----------

function cloud(): BufferGeometry {
  return join([[0, 0, 0, 1], [1.05, -0.12, 0.2, 0.74], [-1.1, -0.15, 0.1, 0.7], [0.4, 0.42, -0.25, 0.68], [-0.45, 0.2, 0.45, 0.62]]
    .map(([x, y, z, s]) => paint(new IcosahedronGeometry(s, 2).scale(1, 0.62, 1).translate(x, y, z), '#ffffff')));
}
const Lively = memo(function Lively({ level, shadows }: { level: number; shadows: boolean }) {
  const { waves, sails, puffs, wave, puff } = useMemo(() => {
    const curl: Pt[] = Array.from({ length: 9 }, (_, i) => [MAP_WIDTH / 2 - 8 + i * 2, MAP_HEIGHT / 2 + Math.sin((i / 8) * Math.PI * 2) * 1.6]);
    return { waves: seaSpots(150, 16, 3, 26), sails: seaSpots(9, 46, 9, 190), puffs: seaSpots(9, 74, 31, 210), wave: ribbon([curl], 0.45, 0.45, { closed: false }), puff: cloud() };
  }, []);
  const refs = { w: useRef<InstancedMesh>(null), s: useRef<InstancedMesh>(null), c: useRef<InstancedMesh>(null) };
  useLayoutEffect(() => {
    put(refs.w.current, waves, level + 0.4, (i) => 0.8 + ((i * 7) % 5) * 0.13, () => 0);
    put(refs.s.current, sails, level + 1, (i) => 1.15 + (i % 3) * 0.15, (i) => i * 2.1);
    const s = refs.s.current!;
    sails.forEach((_, i) => s.setColorAt(i, new Color(['#f7f0de', '#e8d3a2', '#d9e4ea'][i % 3])));
    if (s.instanceColor) s.instanceColor.needsUpdate = true;
    put(refs.c.current, puffs, 62, (i) => 24 + ((i * 5) % 4) * 6, (i) => i * 1.3);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  // Yelkenliler dalgada sallanır ve olduğu yerde küçük bir halka çizer
  useFrame(() => {
    const m = refs.s.current;
    if (!shadows || !m) return;
    sails.forEach(([x, z], i) => {
      const t = tide.value * 0.5 + i * 11;
      temp.position.set(toX(x) + Math.cos(t * 0.21) * 9, level + 1 + Math.sin(t * 1.9) * 0.5, toZ(z) + Math.sin(t * 0.21) * 9);
      temp.rotation.set(Math.sin(t * 1.3) * 0.07, -t * 0.21, Math.sin(t * 1.7) * 0.1);
      temp.scale.setScalar(1.15 + (i % 3) * 0.15);
      temp.updateMatrix();
      m.setMatrixAt(i, temp.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  const mats = useMemo(() => ({ wave: new MeshBasicMaterial({ color: '#9fdcdc', transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false }), cloud: new MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa3ad', emissiveIntensity: 0.35, transparent: true, opacity: 0.9 }) }), []);
  return (
    <>
      {!shadows && <instancedMesh ref={refs.w} args={[wave, mats.wave, waves.length]} />}
      <instancedMesh ref={refs.s} args={[shipShape(), modelMaterial, sails.length]} castShadow={shadows} />
      {!shadows && <instancedMesh ref={refs.c} args={[puff, mats.cloud, puffs.length]} />}
    </>
  );
});

// ---------- Gece kuşatması ----------

/** Her şehirde yanan ateş; başkent ve kuşatılan yerler daha parlak. */
const Torches = memo(function Torches({ game, power }: { game: GameState; power: number }) {
  const { regions, chapter } = game;
  const lit = useMemo(() => LANDS.filter((l) => inPlay({ regions, chapter } as GameState, l.id)).map(({ id }) => {
    const s = regions[id];
    const r = REGION_MAP[id];
    return { x: toX(r.cx), z: toZ(r.cy), big: s.isCapital ? 1.55 : s.breach ? 1.5 : s.hasFortress || GREAT_CITIES.has(id) ? 1.15 : 0.72, breach: !!s.breach };
  }), [regions, chapter]);
  const pools = useRef<InstancedMesh>(null);
  const fires = useRef<InstancedMesh>(null);
  const pool = useMemo(() => glow('#ff9a3c', 0.62 * power), [power]);
  useLayoutEffect(() => {
    lit.forEach((t, i) => {
      temp.rotation.set(0, 0, 0);
      temp.position.set(t.x, 1.1, t.z - 6); temp.scale.setScalar(96 * t.big); temp.updateMatrix(); pools.current!.setMatrixAt(i, temp.matrix);
      for (const k of [0, 1]) {
        temp.position.set(t.x + (k ? 9 : -9) * t.big, 1, t.z + (t.breach ? 6 : -3)); temp.scale.setScalar(1.15 * t.big); temp.updateMatrix(); fires.current!.setMatrixAt(i * 2 + k, temp.matrix);
      }
    });
    for (const [m, n] of [[pools.current!, lit.length], [fires.current!, lit.length * 2]] as const) { m.count = n; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }, [lit]);
  return (
    <>
      <instancedMesh ref={pools} args={[disc, pool, LANDS.length]} renderOrder={2} />
      <instancedMesh ref={fires} args={[flameShape, flame, LANDS.length * 2]} />
    </>
  );
});

export function Decor({ theme, game, level, shadows }: { theme: MapTheme; game: GameState; level: number; shadows: boolean }) {
  return (
    <>
      {theme.table && !theme.paper && <Table />}
      {theme.lively && <Lively level={level} shadows={shadows} />}
      {theme.torches > 0 && <Torches game={game} power={theme.torches} />}
    </>
  );
}
