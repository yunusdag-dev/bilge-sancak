/** Kaleler, şehirler, köyler, ağaçlar ve dağlar: public/models/harita.glb (scripts/modeller.mjs üretir). */
import { Component, memo, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Object3D, SphereGeometry, type Group, type InstancedMesh, type Mesh } from 'three';
import type { GameState } from '../types';
import { toX, toZ } from './geometry';
import { buildings, arid, groves, heights, place, SELECT_LIFT, UNIT, woods, type Built, type Piece, type Spot, type Tree } from './layout';
import { cypress, mountain, oak, palm, pine } from './flora';
import { join, leafMaterial, modelMaterial, natureMaterial, paint, rockMaterial, stoneMaterial } from './paint';
import { Garrison } from './Pawns';
import { SimpleBuildings, SimpleNature } from './Simple';

export { SELECT_LIFT };
const FILE = `${import.meta.env.BASE_URL}models/harita.glb`;
useGLTF.preload(FILE, false, false);

/** Bu uzaklıktan sonra binaların az üçgenli hali çizilir. */
const FAR = 820;
const PIECES: Piece[] = ['castle', 'tower', 'homeA', 'homeB', 'church', 'mosque', 'market', 'windmill', 'ruin', 'tent', 'catapult'];
const temp = new Object3D();
const tint = new Color();

/** Kubbeli cami: pakette olmadığı için kodla. */
function mosque(): BufferGeometry {
  const wall = '#e2d3b0';
  const parts = [
    paint(new BoxGeometry(1, 0.5, 0.8).translate(0, 0.25, 0), wall),
    paint(new BoxGeometry(0.62, 0.2, 0.62).translate(0, 0.6, 0), wall),
    paint(new SphereGeometry(0.33, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.7, 0), 'team'),
    paint(new CylinderGeometry(0.012, 0.012, 0.16, 5).translate(0, 1.1, 0), '#f3c94b'),
    paint(new BoxGeometry(0.2, 0.3, 0.02).translate(0, 0.15, 0.41), '#6b4a2b'),
  ];
  for (const x of [-0.56, 0.56]) {
    parts.push(
      paint(new CylinderGeometry(0.06, 0.075, 1.25, 8).translate(x, 0.625, -0.34), wall),
      paint(new CylinderGeometry(0.1, 0.08, 0.06, 8).translate(x, 1.0, -0.34), '#c9b78f'),
      paint(new ConeGeometry(0.08, 0.28, 8).translate(x, 1.39, -0.34), 'team'),
    );
  }
  return join(parts).scale(1 / UNIT, 1 / UNIT, 1 / UNIT);
}

type Shapes = Record<string, BufferGeometry>;
let shapes: Shapes | null = null;
function useShapes(): Shapes {
  const { nodes } = useGLTF(FILE, false, false);
  return useMemo(() => {
    if (!shapes) {
      shapes = Object.fromEntries(Object.entries(nodes).filter(([, n]) => (n as Mesh).isMesh).map(([k, n]) => [k, (n as Mesh).geometry]));
      shapes.mosque = mosque();
      for (const k of [...PIECES, 'treeA', 'treeB', 'rock', 'mountainA', 'mountainB', 'mountainC']) if (!shapes[k]) throw new Error(`model eksik: ${k}`);
    }
    return shapes;
  }, [nodes]);
}

function Batch({ shape, list, selectedId }: { shape: BufferGeometry; list: Built[]; selectedId: string | null }) {
  const ref = useRef<InstancedMesh>(null);
  const room = Math.max(8, Math.ceil(list.length / 32) * 32); // sayı değiştikçe ağ yeniden kurulmasın
  useLayoutEffect(() => {
    const m = ref.current!;
    list.forEach((b, i) => {
      temp.position.set(toX(b.x), selectedId === b.region ? SELECT_LIFT : 0, toZ(b.y));
      temp.rotation.set(0, b.turn, 0);
      temp.scale.setScalar(b.s * UNIT);
      temp.updateMatrix();
      m.setMatrixAt(i, temp.matrix);
      m.setColorAt(i, tint.set(b.tint));
    });
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [list, selectedId, room]);
  return <instancedMesh key={room} ref={ref} args={[shape, stoneMaterial, room]} castShadow receiveShadow />;
}

const Buildings = memo(function Buildings({ game, selectedId, detail }: { game: GameState; selectedId: string | null; detail: boolean }) {
  const shape = useShapes();
  const near = useRef<Group>(null);
  const far = useRef<Group>(null);
  const { gl, invalidate } = useThree();
  const { regions, players, chapter } = game;
  const lists = useMemo(() => {
    const all = buildings({ regions, players, chapter } as GameState, !detail);
    return PIECES.map((p) => [p, all.filter((b) => b.piece === p)] as const).filter(([, l]) => l.length);
  }, [regions, players, chapter, detail]);
  // Model haritadan sonra yüklenir: gölge bir kez daha hesaplanmalı
  useLayoutEffect(() => { gl.shadowMap.needsUpdate = true; invalidate(); }, [gl, invalidate, lists]);
  useFrame(({ camera }) => {
    if (!near.current || !far.current) return;
    const close = detail && camera.position.y < FAR;
    if (near.current.visible === close) return;
    near.current.visible = close;
    far.current.visible = !close;
    gl.shadowMap.needsUpdate = true;
  }, -1);
  return (
    <>
      <group ref={near} visible={false}>{detail && lists.map(([p, l]) => <Batch key={p} shape={shape[p]} list={l} selectedId={selectedId} />)}</group>
      <group ref={far}>{lists.map(([p, l]) => <Batch key={p} shape={shape[`${p}-uzak`] ?? shape[p]} list={l} selectedId={selectedId} />)}</group>
    </>
  );
});

function Scatter({ shape, list, scale }: { shape: BufferGeometry; list: ReturnType<typeof woods>; scale: number }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => place(ref.current, list, scale * UNIT), [list, scale]);
  return <instancedMesh ref={ref} args={[shape, modelMaterial, list.length]} castShadow />;
}

const WILD: Record<Tree, number> = { pine: 7.4, oak: 7.2, cypress: 6.6, palm: 7.6 };
const KINDS = Object.keys(WILD) as Tree[];
let grown: { near: Record<Tree, BufferGeometry>; far: Record<Tree, BufferGeometry>; peaks: BufferGeometry[]; farPeaks: BufferGeometry[] } | null = null;
/** Ağaç ve dağ biçimleri; `far` olanlar uzaktan bakışın az üçgenli hâlleridir. */
export function growWild() {
  if (grown) return grown;
  const near = { pine: pine(), oak: oak(), cypress: cypress(), palm: palm() };
  const range = (n: number) => [mountain(3, 0.24, false, n), mountain(8, 0.27, false, n), mountain(21, 0.3, false, n), mountain(34, 0.22, false, n), mountain(5, 9, true, n), mountain(13, 9, true, n)];
  return (grown = { near, far: { ...near, oak: oak(0) }, peaks: range(18), farPeaks: range(11) });
}

function Grove({ shape, list, scale, kind }: { shape: BufferGeometry; list: Spot[]; scale: number; kind?: Tree }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    place(m, list, scale * UNIT);
    if (!kind) return;
    // Kimi ağaç açık, kimi koyu, birkaçı sararmış: orman tek parça görünmez
    list.forEach((t, i) => { const k = t.tone ?? 0.5; m.setColorAt(i, k > 0.93 ? tint.setRGB(1.5, 1.02, 0.5) : tint.setRGB(0.74 + k * 0.52, 0.8 + k * 0.32, 0.72 + ((k * 7) % 1) * 0.35)); });
    m.instanceColor!.needsUpdate = true;
  }, [list, scale, kind]);
  return <instancedMesh ref={ref} args={[shape, kind === 'palm' ? leafMaterial : kind ? natureMaterial : rockMaterial, list.length]} castShadow receiveShadow />;
}
/** Haritayı karelere böler: yakın bakışta ekranın dışındaki kareler hiç çizilmez. */
const CELL = 330;
function cells(list: Spot[]): Spot[][] {
  const by = new Map<string, Spot[]>();
  for (const t of list) { const k = `${Math.floor(t.x / CELL)},${Math.floor(t.y / CELL)}`; by.set(k, [...(by.get(k) ?? []), t]); }
  return [...by.values()];
}
const Wild = memo(function Wild({ thin }: { thin: boolean }) {
  const near = useRef<Group>(null);
  const far = useRef<Group>(null);
  const gl = useThree((s) => s.gl);
  const [trees, peaks, patches] = useMemo(() => {
    const t = groves().filter((_, i) => !thin || i % 2 === 0); // yavaş telefonda orman seyrelir
    const m = heights();
    const kinds = KINDS.map((k) => [k, t.filter((x) => x.kind === k)] as const).filter(([, l]) => l.length);
    return [kinds, [...[0, 1, 2, 3].map((k) => m.filter((x) => !arid(x)).filter((_, i) => i % 4 === k)), ...[0, 1].map((k) => m.filter(arid).filter((_, i) => i % 2 === k))], kinds.flatMap(([k, l]) => cells(l).map((c) => [k, c] as const))] as const;
  }, [thin]);
  useLayoutEffect(() => { gl.shadowMap.needsUpdate = true; }, [gl, trees]);
  useFrame(({ camera }) => {
    if (!near.current || !far.current) return;
    const close = camera.position.y < FAR;
    if (near.current.visible === close) return;
    near.current.visible = close;
    far.current.visible = !close;
    gl.shadowMap.needsUpdate = true;
  }, -1);
  const shape = growWild();
  return (
    <>
      <group ref={near} visible={false}>
        {patches.map(([k, l], i) => <Grove key={`${k}${i}${l.length}`} kind={k} shape={shape.near[k]} list={l} scale={WILD[k]} />)}
        {peaks.map((l, i) => l.length > 0 && <Grove key={i} shape={shape.peaks[i]} list={l} scale={13} />)}
      </group>
      <group ref={far}>
        {trees.map(([k, l]) => <Grove key={`${k}${l.length}`} kind={k} shape={shape.far[k]} list={l} scale={WILD[k]} />)}
        {peaks.map((l, i) => l.length > 0 && <Grove key={i} shape={shape.farPeaks[i]} list={l} scale={13} />)}
      </group>
    </>
  );
});

const Nature = memo(function Nature({ detail }: { detail: boolean }) {
  const shape = useShapes();
  const [pines, oaks, a, b, c, rocks] = useMemo(() => {
    const t = woods().filter((_, i) => detail || i % 3 === 0); // performans modunda ağaçların üçte biri
    const m = heights();
    return [t.filter((_, i) => i % 3), t.filter((_, i) => i % 3 === 0), ...[0, 1, 2, 3].map((k) => m.filter((_, i) => i % 4 === k))];
  }, [detail]);
  return (
    <>
      <Scatter shape={shape.treeA} list={pines} scale={8} />
      <Scatter shape={shape.treeB} list={oaks} scale={7} />
      <Scatter shape={shape.mountainA} list={a} scale={9} />
      <Scatter shape={shape.mountainB} list={b} scale={9} />
      <Scatter shape={shape.mountainC} list={c} scale={9} />
      <Scatter shape={shape.rock} list={rocks} scale={22} />
    </>
  );
});

export class Safe extends Component<{ fallback: ReactNode; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? this.props.fallback : this.props.children; }
}

/** Dosya okunamazsa harita boş kalmaz: basit çizimlere düşer. */
export function Models({ game, selectedId, detail, thin }: { thin: boolean;  game: GameState; selectedId: string | null; detail: boolean }) {
  return (
    <Safe fallback={<><SimpleNature /><SimpleBuildings game={game} selectedId={selectedId} /></>}>
      <Suspense fallback={null}>
        {detail ? <Wild thin={thin} /> : <Nature detail={false} />}
        <Buildings game={game} selectedId={selectedId} detail={detail} />
      </Suspense>
    </Safe>
  );
}
/** Asker dosyası açılamazsa yalnızca nöbetçiler eksik kalır. */
export const Guards = ({ game }: { game: GameState }) => <Safe fallback={null}><Suspense fallback={null}><Garrison players={game.players} far={FAR} /></Suspense></Safe>;
