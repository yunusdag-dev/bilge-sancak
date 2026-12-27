/** Sefer oku, ilerleyen ordu, çarpışma parçaları ve fetih halkası. Yalnızca olay sürerken kare çizdirir. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DoubleSide, Object3D, QuadraticBezierCurve3, TubeGeometry, Vector3, type InstancedMesh, type Mesh, type MeshBasicMaterial } from 'three';
import type { FxEvent } from '../types';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { toX, toZ } from './geometry';

const SHARDS = 16;
const TRAVEL = 0.95; // sn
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

export function Battle({ fx }: { fx: FxEvent }) {
  const invalidate = useThree((s) => s.invalidate);
  const trail = useRef<Mesh>(null);
  const army = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const shards = useRef<InstancedMesh>(null);
  const start = useRef(0);
  const target = REGION_MAP[fx.regionId];
  const banner = fx.bannerId ? getBanner(fx.bannerId) : null;
  const { curve, tube, dirs } = useMemo(() => {
    const c = fx.fromId && fx.fromId !== fx.regionId ? arc(fx.fromId, fx.regionId) : null;
    return {
      curve: c, tube: c && new TubeGeometry(c, 40, 1.5, 6),
      dirs: Array.from({ length: SHARDS }, (_, i) => ({ x: Math.cos(i * 2.4), z: Math.sin(i * 2.4), v: 14 + ((i * 7) % 11) * 1.6, up: 26 + ((i * 5) % 9) * 3 })),
    };
  }, [fx]);
  useEffect(() => {
    start.current = performance.now();
    invalidate();
    return () => { tube?.dispose(); };
  }, [tube, invalidate]);

  const boom = !reduced() && (fx.kind === 'breach' || fx.kind === 'capital');
  const rings = fx.kind === 'capture' || fx.kind === 'capital' || fx.kind === 'build' || fx.kind === 'repel';
  const size = fx.kind === 'capital' ? 75 : 42;

  useFrame(() => {
    const t = (performance.now() - start.current) / 1000;
    if (t > 2.2) return;
    const go = Math.min(1, t / TRAVEL);
    if (curve && trail.current && army.current) {
      trail.current.geometry.setDrawRange(0, Math.floor(go * 40) * 36);
      (trail.current.material as MeshBasicMaterial).opacity = Math.max(0, 1 - Math.max(0, t - TRAVEL) * 2.5);
      curve.getPoint(go, army.current.position);
      army.current.visible = t < TRAVEL + 0.15;
    }
    if (ring.current) {
      const k = Math.min(1, t / 0.9);
      ring.current.scale.setScalar(4 + k * size);
      (ring.current.material as MeshBasicMaterial).opacity = 0.95 * (1 - k);
    }
    if (shards.current) {
      for (let i = 0; i < SHARDS; i++) {
        const d = dirs[i];
        temp.position.set(toX(target.cx) + d.x * d.v * t * 1.6, Math.max(0, 8 + d.up * t - 45 * t * t), toZ(target.cy) - 6 + d.z * d.v * t * 1.6);
        temp.rotation.set(t * 6 + i, t * 5, 0);
        temp.scale.setScalar(Math.max(0, 1 - t / 1.5));
        temp.updateMatrix();
        shards.current.setMatrixAt(i, temp.matrix);
      }
      shards.current.instanceMatrix.needsUpdate = true;
    }
    invalidate();
  });

  const color = fx.kind === 'defend' ? '#f87171' : banner?.accent ?? '#ffd24a';
  return (
    <>
      {tube && (
        <>
          <mesh ref={trail} geometry={tube}><meshBasicMaterial color={color} transparent /></mesh>
          <mesh ref={army}><sphereGeometry args={[5, 14, 10]} /><meshLambertMaterial color={banner?.color ?? color} emissive={color} emissiveIntensity={0.35} /></mesh>
        </>
      )}
      {rings && (
        <mesh ref={ring} position={[toX(target.cx), 3.5, toZ(target.cy)]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.86, 1, 40]} /><meshBasicMaterial color={fx.kind === 'repel' ? '#60a5fa' : color} transparent side={DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {boom && (
        <instancedMesh ref={shards} args={[undefined, undefined, SHARDS]} frustumCulled={false}>
          <boxGeometry args={[3.2, 3.2, 3.2]} /><meshLambertMaterial color="#b8ab94" />
        </instancedMesh>
      )}
    </>
  );
}
