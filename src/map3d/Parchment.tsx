/** Masaya serili parşömen harita: ceviz masa, yırtık kâğıdın üstündeki şamdanlar ve oynanmayan toprakların kâğıdı. */
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, LatheGeometry, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, SphereGeometry, TorusGeometry, Vector2, type Texture,
} from 'three';
import type { MapTheme } from '../themes/mapThemes';
import { BOARD, CANDLES, compass, disc, flame, glow, seaSpots, tableTrinkets, wood } from './Decor';
import { toX, toZ, type Pt } from './geometry';
import { join, modelMaterial, paint } from './paint';

/** Kâğıdın üstündeki mumlar: hiçbir bölgeye değmeyen açık yerler (Parchment.test.ts denetler); dokunmayı ve yazıları engellemez. */
export const PAPER_CANDLES: Pt[] = [[756, 1084], [616, 664], [1218, 790], [322, 846], [798, 356], [462, 1252]];
const tallOf = (i: number) => 30 + ((i * 13) % 22);

/** Oynanmayan kara: aynı kâğıt, bordürün içinde biter. */
export function sheetLand(t: MapTheme, map: Texture) {
  const m = new MeshLambertMaterial({ color: t.outside, map });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying vec3 vOut;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvOut = (modelMatrix * vec4(transformed, 1.)).xyz;')}`;
    s.fragmentShader = `varying vec3 vOut;\n${s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 inside = vec2(${BOARD[0].toFixed(1)}, ${BOARD[1].toFixed(1)}) - abs(vOut.xz);
      if (min(inside.x, inside.y) < 74.) discard;`)}`;
  };
  m.customProgramCacheKey = () => 'bos-kara';
  return m;
}

/** Masa mumu: pirinç tabak, sap ve erimiş mum. */
function candlestick(tall: number): BufferGeometry {
  const [b, bright, w] = ['#a97f3a', '#cfa35a', '#f3e4bd'];
  return join([
    paint(new CylinderGeometry(19, 21, 2.4, 40).translate(0, 1.2, 0), b), paint(new TorusGeometry(19.5, 1.3, 10, 48).rotateX(Math.PI / 2).translate(0, 2.8, 0), bright),
    paint(new CylinderGeometry(5, 9, 6, 28).translate(0, 5, 0), b), paint(new SphereGeometry(5.4, 20, 14).translate(0, 10, 0), bright), paint(new CylinderGeometry(9.4, 5, 3, 32).translate(0, 15, 0), b),
    paint(new TorusGeometry(6.5, 1.3, 10, 28).translate(-25, 5.5, 0), b),
    paint(new CylinderGeometry(6.2, 6.8, tall, 28).translate(0, 16 + tall / 2, 0), w), paint(new SphereGeometry(2, 10, 8).scale(1, 3.2, 1).translate(5.6, 12 + tall, 2), w), paint(new SphereGeometry(1.7, 10, 8).scale(1, 4.5, 1).translate(-3, 9 + tall, 5.4), w),
    paint(new CylinderGeometry(0.5, 0.5, 4, 8).translate(0, 17.5 + tall, 0), '#2a1a12'),
  ]);
}

/** Mum alevi: damla biçimi; dibi koyu turuncu, ortası beyaza yakın. */
const candleFlame = (() => {
  const g = new LatheGeometry([[0, -0.5], [0.42, -0.25], [0.62, 0.2], [0.6, 0.7], [0.42, 1.4], [0.2, 2.3], [0.06, 3.1], [0, 3.5]].map(([x, y]) => new Vector2(x, y)), 20);
  const p = g.attributes.position;
  const col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, Math.min(1, (p.getY(i) + 0.5) / 4));
    const hot = Math.exp(-(((k - 0.35) / 0.28) ** 2));
    col.push(1.5 + hot * 1.1, 0.62 + hot * 1.25 - k * 0.12, 0.12 + hot * 0.95);
  }
  return g.setAttribute('color', new Float32BufferAttribute(col, 3));
})();
const candleLight = new MeshBasicMaterial({ vertexColors: true });
candleLight.onBeforeCompile = flame.onBeforeCompile; // alev, denizin saatiyle dalgalanır
candleLight.customProgramCacheKey = () => 'mum';

const temp = new Object3D();
const COUNT = CANDLES.length + PAPER_CANDLES.length;

/** `rich` kapalıyken (performans modu) ekran karartması ve kâğıt dokusu yoktur; ışık havuzları da kısılır. */
export const PaperTable = memo(function PaperTable({ rich }: { rich: boolean }) {
  const parts = useMemo(() => {
    const t = wood([74, 44, 26]);
    t.repeat.set(9, 9);
    const [x, y] = seaSpots(1, 62, 21)[0] ?? [120, 900];
    const sticks = join([
      ...PAPER_CANDLES.map(([px, py], i) => candlestick(tallOf(i)).rotateY(i * 1.9).translate(toX(px), 0, toZ(py))),
      ...CANDLES.map(([cx, cz]) => candlestick(34).scale(2.1, 2.1, 2.1).translate(cx, -5, cz)),
    ]);
    return { t, sticks, ware: join(tableTrinkets()), ...compass(x, y) };
  }, []);
  const mats = useMemo(() => ({ rays: new MeshBasicMaterial({ color: '#3a2212', transparent: true, opacity: 0.22, side: DoubleSide, depthWrite: false }), candle: glow('#ffb95e', rich ? 0.55 : 0.16) }), [rich]);
  const lights = useRef<InstancedMesh>(null);
  const fires = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const light = (i: number, x: number, y: number, z: number, pool: number, tip: number) => {
      temp.position.set(x, y < 90 ? 3 : -3, z); temp.scale.setScalar(pool); temp.updateMatrix(); lights.current!.setMatrixAt(i, temp.matrix);
      temp.position.set(x, y, z); temp.scale.setScalar(tip); temp.updateMatrix(); fires.current!.setMatrixAt(i, temp.matrix);
    };
    CANDLES.forEach(([x, z], i) => light(i, x, 104, z, 760, 6));
    PAPER_CANDLES.forEach(([x, y], i) => light(CANDLES.length + i, toX(x), 20 + tallOf(i), toZ(y), 420, 2.9));
    for (const m of [lights.current!, fires.current!]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  }, []);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-5} receiveShadow><planeGeometry args={[9000, 9000]} /><meshLambertMaterial map={parts.t} /></mesh>
      <mesh geometry={parts.sticks} material={modelMaterial} castShadow receiveShadow />
      <mesh geometry={parts.ware} material={modelMaterial} position-y={11} castShadow receiveShadow />
      <mesh geometry={parts.rays} material={mats.rays} position-y={-1.6} />
      <mesh geometry={parts.rose} material={modelMaterial} position-y={-1.4} />
      <instancedMesh ref={lights} args={[disc, mats.candle, COUNT]} renderOrder={2} />
      <instancedMesh ref={fires} args={[candleFlame, candleLight, COUNT]} />
    </>
  );
});
