/** Yürüyen birlik ve gemi, mancınık gülleleri, yıkılan sur, toz ve fetih halkası. Yalnızca olay sürerken kare çizdirir. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Object3D, QuadraticBezierCurve3, SphereGeometry, Vector3,
  type BufferGeometry, type Group, type InstancedMesh, type Mesh, type MeshBasicMaterial, type MeshLambertMaterial,
} from 'three';
import type { FxEvent } from '../types';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { regionAt, toX, toZ } from './geometry';
import { join, modelMaterial, paint } from './paint';
import { FLIGHT, TRAVEL } from './timing';

const SHARDS = 16;
const temp = new Object3D();
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function arc(fromId: string, toId: string) {
  const [a, b] = [REGION_MAP[fromId], REGION_MAP[toId]];
  const from = new Vector3(toX(a.cx), 5, toZ(a.cy));
  const to = new Vector3(toX(b.cx), 5, toZ(b.cy));
  const mid = from.clone().lerp(to, 0.5).setY(18 + from.distanceTo(to) * 0.4);
  return new QuadraticBezierCurve3(from, mid, to);
}

/** Seçilen hedefe altın noktalı yol. */
export function Route({ fromId, toId }: { fromId: string; toId: string }) {
  const ref = useRef<InstancedMesh>(null);
  const dots = 14;
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const curve = arc(fromId, toId);
    for (let i = 0; i < dots; i++) {
      curve.getPoint((i + 1) / (dots + 1), temp.position);
      temp.scale.setScalar(0.7 + (i / dots) * 0.8);
      temp.rotation.set(0, 0, 0);
      temp.updateMatrix();
      m.setMatrixAt(i, temp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [fromId, toId]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, dots]}>
      <sphereGeometry args={[2.2, 10, 8]} />
      <meshBasicMaterial color="#ffd24a" />
    </instancedMesh>
  );
}

const ROWS = 3;
const FILES = 4;
const SOLDIERS = ROWS * FILES;
const STONES = 3;
const PUFFS = 9;
const STEPS = 24;

/** Küçük asker: tuniği ve kalkanı sancağın renginde. */
const soldier = () => join([
  paint(new ConeGeometry(1.5, 4.4, 7).translate(0, 2.2, 0), 'team'),
  paint(new SphereGeometry(0.95, 8, 6).translate(0, 4.9, 0), '#e0b48c'),
  paint(new ConeGeometry(1.05, 1.3, 8).translate(0, 5.9, 0), '#8f959c'),
  paint(new CylinderGeometry(0.14, 0.14, 8, 4).translate(1.6, 4.2, 0.4), '#6b4a2b'),
  paint(new ConeGeometry(0.38, 1.1, 4).translate(1.6, 8.6, 0.4), '#c9ced4'),
  paint(new BoxGeometry(1.9, 2.4, 0.35).translate(-0.7, 2.9, 1.5), 'team'),
]);
const flag = () => join([
  paint(new CylinderGeometry(0.28, 0.28, 17, 5).translate(0, 8.5, 0), '#5a3b20'),
  paint(new BoxGeometry(0.3, 5.4, 8.4).translate(0, 13.8, -4.3), 'team'),
  paint(new SphereGeometry(0.6, 6, 5).translate(0, 17.2, 0), '#f3c94b'),
]);
const ship = () => join([
  paint(new BoxGeometry(6, 3, 14).translate(0, 0.5, 0), '#7a4f2a'),
  paint(new ConeGeometry(4.2, 6, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(0, 0.5, 10), '#7a4f2a'),
  paint(new CylinderGeometry(0.4, 0.4, 16, 5).translate(0, 9, 0), '#5a3b20'),
  paint(new BoxGeometry(11, 8.5, 0.4).translate(0, 11, 0.4), 'team'),
]);
let shapes: { soldier: BufferGeometry; flag: BufferGeometry; ship: BufferGeometry } | null = null;
const tint = new Color();

export function Battle({ fx }: { fx: FxEvent }) {
  const invalidate = useThree((s) => s.invalidate);
  const army = useRef<Group>(null);
  const men = useRef<InstancedMesh>(null);
  const flagRef = useRef<InstancedMesh>(null);
  const boat = useRef<InstancedMesh>(null);
  const ring = useRef<Mesh>(null);
  const stones = useRef<InstancedMesh>(null);
  const shards = useRef<InstancedMesh>(null);
  const dust = useRef<InstancedMesh>(null);
  const start = useRef(0);
  const target = REGION_MAP[fx.regionId];
  const banner = fx.bannerId ? getBanner(fx.bannerId) : null;
  const calm = reduced();
  const from = fx.fromId && fx.fromId !== fx.regionId ? REGION_MAP[fx.fromId] : null;
  const siege = fx.kind === 'breach'; // ordu zaten surun önünde: mancınık konuşur
  const marching = !!from && !siege;
  const hit = from ? (siege ? FLIGHT : TRAVEL) : 0;
  const color = fx.kind === 'defend' ? '#f87171' : banner?.accent ?? '#ffd24a';
  shapes ??= { soldier: soldier(), flag: flag(), ship: ship() };

  const { curve, wet, dirs, heading, length } = useMemo(() => {
    const at = (k: number) => regionAt(from!.cx + (target.cx - from!.cx) * k, from!.cy + (target.cy - from!.cy) * k);
    return {
      curve: from && siege ? arc(from.id, target.id) : null,
      wet: marching ? Array.from({ length: STEPS + 1 }, (_, i) => at(i / STEPS) === null) : [],
      heading: from ? Math.atan2(target.cx - from.cx, target.cy - from.cy) : 0,
      length: from ? Math.hypot(target.cx - from.cx, target.cy - from.cy) : 0,
      dirs: Array.from({ length: SHARDS }, (_, i) => ({ x: Math.cos(i * 2.4), z: Math.sin(i * 2.4), v: 14 + ((i * 7) % 11) * 1.6, up: 26 + ((i * 5) % 9) * 3 })),
    };
  }, [from, target, siege, marching]);

  useEffect(() => {
    start.current = performance.now();
    tint.set(banner?.color ?? color);
    for (const m of [men.current, flagRef.current, boat.current]) {
      if (!m) continue;
      for (let i = 0; i < m.count; i++) m.setColorAt(i, tint);
      m.instanceColor!.needsUpdate = true;
    }
    invalidate();
  }, [banner, color, invalidate]);

  const boom = !calm && (siege || fx.kind === 'capital');
  const rings = fx.kind === 'capture' || fx.kind === 'capital' || fx.kind === 'build' || fx.kind === 'repel';
  const size = fx.kind === 'capital' ? 75 : 42;

  useFrame(({ camera }) => {
    const big = Math.min(2.6, Math.max(1, camera.position.y / 380)); // uzaktan da seçilsin
    const t = (performance.now() - start.current) / 1000;
    if (t > 2.4) return;
    const after = t - hit; // çarpışmadan beri geçen süre

    if (from && army.current && men.current && flagRef.current && boat.current) {
      const go = Math.min(1, t / TRAVEL);
      const k = go * (1 - (14 * big) / Math.max(28 * big, length)); // hedefin önünde durur
      army.current.position.set(toX(from.cx + (target.cx - from.cx) * k), 0, toZ(from.cy + (target.cy - from.cy) * k));
      const fade = Math.max(0, Math.min(1, t * 8, 1 - (after - 0.35) * 4));
      const sail = wet[Math.round(k * STEPS)] === true;
      boat.current.visible = sail;
      men.current.visible = flagRef.current.visible = !sail;
      army.current.scale.setScalar(Math.max(0.001, fade * big));
      for (let i = 0; i < SOLDIERS; i++) {
        const step = calm || go >= 1 ? 0 : Math.abs(Math.sin(t * 15 + i * 1.9));
        temp.position.set((i % FILES - (FILES - 1) / 2) * 4.6, step * 1.5, -Math.floor(i / FILES) * 5.4);
        temp.rotation.set(0, 0, calm || go >= 1 ? 0 : Math.sin(t * 15 + i * 1.9) * 0.1);
        temp.scale.setScalar(1);
        temp.updateMatrix();
        men.current.setMatrixAt(i, temp.matrix);
      }
      men.current.instanceMatrix.needsUpdate = true;
      boat.current.position.y = -6 + Math.sin(t * 9) * 0.7;
    }
    if (stones.current && curve) {
      for (let i = 0; i < STONES; i++) {
        const k = Math.min(1, Math.max(0, (t - i * 0.13) / FLIGHT));
        curve.getPoint(k, temp.position);
        temp.position.x += (i - 1) * 7 * k * big;
        temp.rotation.set(t * 9, t * 7, 0);
        temp.scale.setScalar(k > 0 && k < 1 ? big : 0);
        temp.updateMatrix();
        stones.current.setMatrixAt(i, temp.matrix);
      }
      stones.current.instanceMatrix.needsUpdate = true;
    }
    if (ring.current) {
      const k = Math.min(1, Math.max(0, after / 0.8));
      ring.current.visible = after > 0;
      ring.current.scale.setScalar(4 + k * size);
      (ring.current.material as MeshBasicMaterial).opacity = 0.95 * (1 - k);
    }
    if (shards.current && dust.current) {
      const a = Math.max(0, after);
      for (let i = 0; i < SHARDS; i++) {
        const d = dirs[i];
        temp.position.set(toX(target.cx) + d.x * d.v * a * 1.6 * big, Math.max(0, 8 + d.up * a - 45 * a * a) * big, toZ(target.cy) - 6 + d.z * d.v * a * 1.6 * big);
        temp.rotation.set(a * 6 + i, a * 5, 0);
        temp.scale.setScalar(after > 0 ? Math.max(0, 1 - a / 1.3) * big : 0);
        temp.updateMatrix();
        shards.current.setMatrixAt(i, temp.matrix);
        if (i >= PUFFS) continue;
        temp.position.set(toX(target.cx) + d.x * (8 + a * 22) * big, (4 + a * (7 + i)) * big, toZ(target.cy) - 6 + d.z * (8 + a * 22) * big);
        temp.scale.setScalar(after > 0 ? (0.5 + a * 1.4) * big : 0);
        temp.updateMatrix();
        dust.current.setMatrixAt(i, temp.matrix);
      }
      shards.current.instanceMatrix.needsUpdate = true;
      dust.current.instanceMatrix.needsUpdate = true;
      (dust.current.material as MeshLambertMaterial).opacity = Math.max(0, 0.6 - a * 0.6);
    }
    invalidate();
  });

  return (
    <>
      {marching && (
        <group ref={army} rotation-y={heading} scale={0.001}>
          <instancedMesh ref={men} args={[shapes.soldier, modelMaterial, SOLDIERS]} frustumCulled={false} />
          <instancedMesh ref={flagRef} args={[shapes.flag, modelMaterial, 1]} position={[0, 0, 5]} frustumCulled={false} />
          <instancedMesh ref={boat} args={[shapes.ship, modelMaterial, 1]} frustumCulled={false} visible={false} />
        </group>
      )}
      {curve && (
        <instancedMesh ref={stones} args={[undefined, undefined, STONES]} frustumCulled={false}>
          <icosahedronGeometry args={[4, 0]} /><meshLambertMaterial color="#8b8578" flatShading />
        </instancedMesh>
      )}
      {rings && (
        <mesh ref={ring} position={[toX(target.cx), 3.5, toZ(target.cy)]} rotation-x={-Math.PI / 2} visible={false}>
          <ringGeometry args={[0.86, 1, 40]} /><meshBasicMaterial color={fx.kind === 'repel' ? '#60a5fa' : color} transparent side={DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {boom && (
        <>
          <instancedMesh ref={shards} args={[undefined, undefined, SHARDS]} frustumCulled={false}>
            <boxGeometry args={[3.2, 3.2, 3.2]} /><meshLambertMaterial color="#b8ab94" />
          </instancedMesh>
          <instancedMesh ref={dust} args={[undefined, undefined, PUFFS]} frustumCulled={false}>
            <icosahedronGeometry args={[8, 1]} /><meshLambertMaterial color="#cbbd9f" transparent opacity={0} depthWrite={false} />
          </instancedMesh>
        </>
      )}
    </>
  );
}
