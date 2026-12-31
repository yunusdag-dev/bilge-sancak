/** Yürüyen asker ve gemi, mancınık gülleleri, patlayan sur, saplanan sancak ve kıvılcımlar. Yalnızca olay sürerken kare çizdirir. */
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Color, DodecahedronGeometry, DoubleSide, IcosahedronGeometry, MeshBasicMaterial, MeshLambertMaterial, Object3D, OctahedronGeometry, RingGeometry, QuadraticBezierCurve3, Vector3, type Group, type InstancedMesh, type Mesh,
} from 'three';
import type { FxEvent } from '../types';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { Arrow } from './Arrow';
import { Blast } from './Blast';
import { cardsReady } from './Cards';
import { SOILS, soilAt, soilOf, wayAt } from './march';
import { dustOf, FLAG_AT, landingAt, Pawn } from './Pawn';
import { regionAt, toX, toZ } from './geometry';
import { Safe } from './Models';
import { modelMaterial } from './paint';
import { Recruit, Squad, type Pose } from './Pawns';
import { flagShape, shipShape, soldierShape, standardShape } from './shapes';
import { DROP, FLIGHT, lifeOf, marches, MOTION, plantAt, TRAVEL, walks } from './timing';

const SHARDS = 44;
const SPARKS = 52;
const temp = new Object3D();
const HERE = new Vector3();

// Bütün savaşların ortak parçaları. Her savaşta yeniden üretilip silinselerdi ekran kartı programları da her seferinde baştan derlenirdi (takılma).
const stoneShape = new IcosahedronGeometry(4, 1);
const stonePaint = new MeshLambertMaterial({ color: '#2a2320', emissive: '#ff4a08', emissiveIntensity: 0.16, flatShading: true });
const sparkShape = new OctahedronGeometry(1.35, 0);
const sparkPaint = new MeshBasicMaterial();
const shardShape = new DodecahedronGeometry(2.9, 0);
const shardPaint = new MeshLambertMaterial({ color: '#a89a83', flatShading: true });
const ringShape = new RingGeometry(0.86, 1, 96);
const ringPaint = new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false });

export const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function arc(fromId: string, toId: string) {
  const [a, b] = [REGION_MAP[fromId], REGION_MAP[toId]];
  const from = new Vector3(toX(a.cx), 5, toZ(a.cy));
  const to = new Vector3(toX(b.cx), 5, toZ(b.cy));
  const mid = from.clone().lerp(to, 0.5).setY(18 + from.distanceTo(to) * 0.4);
  return new QuadraticBezierCurve3(from, mid, to);
}

const ROWS = 3;
const FILES = 4;
const SOLDIERS = ROWS * FILES;
const STONES = 5;
const STEPS = 24;

const tint = new Color();

export function Battle({ fx, perf, paused }: { fx: FxEvent; perf: boolean; paused: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const army = useRef<Group>(null);
  const troop = useRef<Group>(null);
  const men = useRef<InstancedMesh>(null);
  const flagRef = useRef<InstancedMesh>(null);
  const boat = useRef<InstancedMesh>(null);
  const ring = useRef<Mesh>(null);
  const stones = useRef<InstancedMesh>(null);
  const shards = useRef<InstancedMesh>(null);
  const standard = useRef<InstancedMesh>(null);
  const sparks = useRef<InstancedMesh>(null);
  const winners = useRef<Group>(null);
  const march = useRef<Pose>('yuru');
  const cheer = useRef<Pose>('sevin');
  const start = useRef(0);
  const target = REGION_MAP[fx.regionId];
  const banner = fx.bannerId ? getBanner(fx.bannerId) : null;
  const calm = reduced();
  const cards = cardsReady() && !!banner; // boyalı taşlar; resimler açılamadıysa eski modeller
  const from = fx.fromId && fx.fromId !== fx.regionId ? REGION_MAP[fx.fromId] : null;
  const siege = fx.kind === 'breach'; // ordu zaten surun önünde: mancınık konuşur
  const marching = !!from && marches(fx);
  const camping = fx.kind === 'march'; // sorusu bitene dek hedefin önünde bekler
  const walking = walks(fx);
  const later = useRef(0);
  const go = useRef(0); // okun açılan payı
  const fading = useRef(1);
  const landing = useRef<Group>(null);
  const hit = marching ? (walking ? TRAVEL : 0) : from && siege ? FLIGHT : 0;
  const color = fx.kind === 'defend' ? '#f87171' : banner?.accent ?? '#ffd24a';
  const land = plantAt(fx); // sancağın yere değdiği an
  const plants = !!banner && land >= 0;
  const parade = plants || (fx.kind === 'repel' && !!banner);

  const soil = SOILS[soilOf(target.id)];
  const { curve, wet, dirs, heading, length, spot, clash, dust } = useMemo(() => {
    const at = (k: number) => { const p = wayAt(from!, target, k); return regionAt(p.x, p.y); };
    const spot = new Vector3(toX(target.cx), 0, toZ(target.cy) - 6);
    // Kılıçların buluştuğu yer: birliğin durduğu nokta ile hedefin arası
    const back = from ? Math.min(1, 11 / Math.max(1, Math.hypot(target.cx - from.cx, target.cy - from.cy))) : 0;
    return {
      spot,
      clash: from ? new Vector3(toX(target.cx + (from.cx - target.cx) * back), 0, toZ(target.cy + (from.cy - target.cy) * back)) : new Vector3(spot.x, 0, spot.z + 12),
      curve: from && siege ? arc(from.id, target.id) : null,
      wet: marching ? Array.from({ length: STEPS + 1 }, (_, i) => at(i / STEPS) === null) : [],
      dust: from && marching && walking ? dustOf(from, target, (x, y) => SOILS[soilAt(x, y)]) : null,
      heading: from ? Math.atan2(target.cx - from.cx, target.cy - from.cy) : 0,
      length: from ? Math.hypot(target.cx - from.cx, target.cy - from.cy) : 0,
      dirs: Array.from({ length: SPARKS }, (_, i) => ({ x: Math.cos(i * 2.4), z: Math.sin(i * 2.4), v: 14 + ((i * 7) % 11) * 1.6, up: 26 + ((i * 5) % 9) * 3 })),
    };
  }, [from, target, siege, marching, walking]);

  // Renkler ilk kareden önce yazılır: renksiz çizilen ilk kare ayrı bir program derletiyordu
  useLayoutEffect(() => {
    start.current = performance.now();
    ringPaint.color.set(fx.kind === 'repel' ? '#60a5fa' : color);
    for (const m of [men.current, flagRef.current, boat.current, standard.current]) {
      if (!m) continue;
      // Dik duran bez güneşi yandan alır; rengi seçilsin diye biraz aydınlatılır
      tint.set(banner?.color ?? color).multiplyScalar(m === men.current ? 1 : 1.6);
      for (let i = 0; i < m.count; i++) m.setColorAt(i, tint);
      m.instanceColor!.needsUpdate = true;
    }
    const s = sparks.current;
    if (s) {
      // 1'den parlak renk: ışıma etkisi yalnızca kıvılcımları yakalar
      for (let i = 0; i < SPARKS; i++) s.setColorAt(i, tint.set(i % 3 ? '#ffc44a' : color).multiplyScalar(i % 3 ? 1.9 : 1.2));
      s.instanceColor!.needsUpdate = true;
    }
    invalidate();
  }, [banner, color, invalidate, fx.kind]);

  const planted = useMemo(() => new Vector3(toX(target.cx) + (cards ? FLAG_AT.x : 0), 0, toZ(target.cy) + (cards ? FLAG_AT.z : 5)), [target, cards]);
  const boom = !calm && (siege || fx.kind === 'capital');
  useEffect(() => () => clearTimeout(later.current), []);
  const rings = camping || fx.kind === 'capture' || fx.kind === 'capital' || fx.kind === 'build' || fx.kind === 'repel';
  const size = fx.kind === 'capital' ? 75 : 42;

  useFrame(({ camera }) => {
    const big = Math.min(2.6, Math.max(1, camera.position.y / 380)); // uzaktan da seçilsin
    const t = (performance.now() - start.current) / 1000;
    if (t > lifeOf(fx.kind)) return;
    const after = t - hit; // çarpışmadan beri geçen süre
    go.current = calm ? 1 : 1 - (1 - Math.min(1, t / 0.5)) ** 3; // ok önden uzanır, kol üstünden yürür
    if (landing.current && from && t < hit) { const p = landingAt(from, target, camera.position.y); landing.current.position.set(p.x, 0, p.z); }
    fading.current = camping ? 1 : Math.min(1, Math.max(0, (lifeOf(fx.kind) - t) * 3));

    if (from && army.current && flagRef.current && boat.current) {
      const go = walking ? Math.min(1, t / TRAVEL) : 1;
      // Varınca kılıçlar iner; bekleyen birlik arada bir yeniden hücum eder
      march.current = go < 1 ? 'yuru' : camping && after % 2.4 > 0.7 ? 'dur' : 'vur';
      const k = go * (1 - (16 * big) / Math.max(28 * big, length)); // hedefin önünde durur
      army.current.position.set(toX(from.cx + (target.cx - from.cx) * k), 0, toZ(from.cy + (target.cy - from.cy) * k));
      const fade = Math.max(0, Math.min(1, t * 8, camping ? 1 : 1 - (after - 0.45) * 5));
      const sail = wet[Math.round(k * STEPS)] === true;
      boat.current.visible = sail;
      flagRef.current.visible = !sail;
      if (troop.current) troop.current.visible = !sail;
      army.current.scale.setScalar(Math.max(0.001, fade * big));
      if (men.current) for (let i = 0; i < SOLDIERS; i++) {
        const step = calm || go >= 1 ? 0 : Math.abs(Math.sin(t * 15 + i * 1.9));
        temp.position.set((i % FILES - (FILES - 1) / 2) * 4.6, step * 1.5, -Math.floor(i / FILES) * 5.4);
        temp.rotation.set(0, 0, calm || go >= 1 ? 0 : Math.sin(t * 15 + i * 1.9) * 0.1);
        temp.scale.setScalar(1);
        temp.updateMatrix();
        men.current.setMatrixAt(i, temp.matrix);
      }
      if (men.current) men.current.instanceMatrix.needsUpdate = true;
      boat.current.position.y = -6 + Math.sin(t * 9) * 0.7;
    }
    if (stones.current && curve) {
      for (let i = 0; i < STONES; i++) {
        const k = Math.min(1, Math.max(0, (t - i * 0.065) / FLIGHT));
        curve.getPoint(k, temp.position);
        temp.position.x += (i - 2) * 5 * k * big;
        temp.rotation.set(t * 9, t * 7, 0);
        temp.scale.setScalar(k > 0 && k < 1 ? big : 0);
        temp.updateMatrix();
        stones.current.setMatrixAt(i, temp.matrix);
      }
      stones.current.instanceMatrix.needsUpdate = true;
    }
    if (ring.current) {
      // Rakibin hedefi yola çıktığı andan itibaren halkayla gösterilir
      const k = camping ? (perf ? 0.5 : (t % 1.4) / 1.4) : Math.min(1, Math.max(0, (after - (plants ? DROP : 0)) / 0.8));
      ring.current.visible = camping || (after > 0 && k < 1);
      ring.current.scale.setScalar((4 + k * size) * (camping ? big * 0.8 : 1));
      ringPaint.opacity = 0.95 * (1 - k);
    }
    if (shards.current) {
      const a = Math.max(0, after);
      for (let i = 0; i < SHARDS; i++) {
        const d = dirs[i];
        // Taş yere çarpınca bir kez seker, sonra yuvarlanıp durur
        const up = d.up * 1.35;
        const land1 = up / 62;
        const land2 = land1 * 1.7;
        const h = a < land1 ? up * a - 62 * a * a : a < land2 ? up * 0.35 * (a - land1) - 62 * (a - land1) ** 2 : 0;
        const roll = Math.min(a, land2 + 0.12);
        const bit = 0.55 + ((i * 5) % 7) * 0.13;
        temp.position.set(toX(target.cx) + d.x * d.v * roll * 1.9 * big, (1.6 + Math.max(0, h)) * big, toZ(target.cy) - 6 + d.z * d.v * roll * 1.9 * big);
        temp.rotation.set(roll * 9 + i, roll * 7 + i * 2, 0);
        temp.scale.set(bit * 1.25, bit * 0.8, bit).multiplyScalar(after > 0 ? Math.min(1, Math.max(0, (lifeOf(fx.kind) - t) * 3)) * big : 0);
        temp.updateMatrix();
        shards.current.setMatrixAt(i, temp.matrix);
      }
      shards.current.instanceMatrix.needsUpdate = true;
    }
    if (sparks.current) {
      const force = MOTION.conquerSlamForce;
      const s = t - land; // yere değdiğinden beri
      const fall = Math.min(1, Math.max(0, after / DROP));
      const end = Math.max(0, Math.min(1, (lifeOf(fx.kind) - t) * 5));
      // Hızlanarak iner; çarpınca ezilip esneyerek doğrulur
      const squash = s < 0 || calm ? 0 : Math.exp(-s * 7) * Math.cos(s * 26) * 0.3 * force;
      if (standard.current) {
      standard.current.visible = after > 0;
      standard.current.position.set(toX(target.cx), calm ? 0 : 230 * force * (1 - fall * fall) * big, toZ(target.cy) + 5);
      standard.current.rotation.set(0, 0.25, calm ? 0 : (1 - fall) * 0.35 + (s > 0 ? Math.sin(s * 5) * 0.02 : 0));
      standard.current.scale.set((1 + squash) * big * 0.95 * end, (1 - squash) * big * 0.95 * end, (1 + squash) * big * 0.95 * end);
      }
      const a = Math.max(0, s);
      for (let i = 0; i < SPARKS; i++) {
        const d = dirs[i];
        temp.position.set(planted.x + d.x * d.v * a * 2 * big, Math.max(0.5, 3 + d.up * 1.5 * force * a - 62 * a * a) * big, planted.z + d.z * d.v * a * 2 * big);
        temp.rotation.set(a * 9 + i, a * 7, 0);
        temp.scale.setScalar(s > 0 && !calm ? Math.max(0, 1 - a / 1.15) * big : 0);
        temp.updateMatrix();
        sparks.current.setMatrixAt(i, temp.matrix);
      }
      sparks.current.instanceMatrix.needsUpdate = true;
    }
    if (winners.current) winners.current.scale.setScalar(Math.max(0.001, Math.min(1, (after - 0.1) * 5, (lifeOf(fx.kind) - t) * 5) * big));
    // Üstü soru penceresiyle kaplıyken saniyede 30 kare yeter; performans modunda bekleyen birlik durur
    if (!camping || after < 0.9 || (!perf && !paused)) return invalidate();
    clearTimeout(later.current);
    if (!perf) later.current = window.setTimeout(invalidate, 30);
  });

  const swords = !calm && (fx.kind === 'repel' || (marching && fx.kind !== 'capital' && !(camping && perf)));
  const crowd = <instancedMesh ref={men} args={[soldierShape(), modelMaterial, SOLDIERS]} frustumCulled={false} />;
  return (
    <>
      {cards && (marching || parade) && <Pawn fx={fx} bannerId={banner.id} start={start} calm={calm} from={from} target={target} marching={marching} walking={walking} camping={camping} hit={hit} land={plants ? land : -1} wet={wet} few={perf} />}
      {walking && from && <Arrow fromId={from.id} toId={target.id} color={banner?.color ?? color} go={go} fade={fading} />}
      {dust && !calm && (
        <>
          <Blast kind="march" start={start} at={hit} end={lifeOf(fx.kind)} position={HERE} color={color} few={perf} extra={dust.trail} />
          <group ref={landing}><Blast kind="march" start={start} at={hit} end={lifeOf(fx.kind)} position={HERE} color={color} few={perf} extra={dust.burst} /></group>
        </>
      )}
      {marching && !cards && (
        <group ref={army} rotation-y={heading} scale={0.001}>
          <group ref={troop}>
            {banner ? <Safe fallback={crowd}><Suspense fallback={crowd}><Squad bannerId={banner.id} pose={march} few={perf} /></Suspense></Safe> : crowd}
          </group>
          <instancedMesh ref={flagRef} args={[flagShape(), modelMaterial, 1]} position={[0, 0, -4]} frustumCulled={false} />
          <instancedMesh ref={boat} args={[shipShape(), modelMaterial, 1]} scale={1.35} frustumCulled={false} visible={false} />
        </group>
      )}
      {curve && (
        <instancedMesh ref={stones} args={[stoneShape, stonePaint, STONES]} frustumCulled={false} />
      )}
      {plants && (
        <>
          {!calm && <Blast kind="plant" start={start} at={land} end={lifeOf(fx.kind)} position={planted} color={color} few={perf} dust={soil.dust} />}
          {!cards && <instancedMesh ref={standard} args={[standardShape(), modelMaterial, 1]} frustumCulled={false} visible={false} />}
          <instancedMesh ref={sparks} args={[sparkShape, sparkPaint, SPARKS]} frustumCulled={false} />
        </>
      )}
      {parade && !cards && (
        <group ref={winners} position={[toX(target.cx), 0, toZ(target.cy) + 5]} scale={0.001}>
          <Safe fallback={null}><Suspense fallback={null}><Squad bannerId={banner!.id} pose={cheer} ring few={perf} /></Suspense></Safe>
        </group>
      )}
      {swords && <Blast kind="clash" start={start} at={hit} end={lifeOf(fx.kind)} position={clash} color={color} few={perf} loop={camping ? 2.4 : 0} />}
      {rings && (
        <mesh ref={ring} geometry={ringShape} material={ringPaint} position={[toX(target.cx), 3.5, toZ(target.cy)]} rotation-x={-Math.PI / 2} visible={false} />
      )}
      {boom && (
        <>
          <instancedMesh ref={shards} args={[shardShape, shardPaint, SHARDS]} frustumCulled={false} />
          <Blast kind={siege ? 'blast' : 'fall'} start={start} at={hit} end={lifeOf(fx.kind)} position={spot} color={color} few={perf} trail={curve} flight={FLIGHT} />
        </>
      )}
    </>
  );
}

/** İçindekiler birkaç kare, noktadan küçük ve denizin altında çizilir; sonra gizlenir ama silinmez. */
function Behind({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null);
  const drawn = useRef(0);
  useFrame(({ gl }) => {
    if (drawn.current > 3 || ++drawn.current < 4) return;
    ref.current!.visible = false;
    gl.shadowMap.needsUpdate = true; // gölgenin yenilenmesi de prova edilir
  }, -1);
  return <group ref={ref} position={[0, -60, 0]} scale={0.0001}>{children}</group>;
}
const plain = (m: InstancedMesh | null) => { m?.setColorAt(0, tint.set('#fff')); };

/**
 * Savaş görüntülerinin provası: harita açılırken bulutların ardında her malzeme bir kez çizilir. Ekran kartı programları
 * o an derlenir ve harita kapanana dek durur; ilk saldırıda ve her yeni savaşta oyun takılmaz.
 */
export const Rehearsal = memo(function Rehearsal() {
  const start = useRef(0);
  return (
    <>
      <Behind>
        <instancedMesh ref={plain} args={[flagShape(), modelMaterial, 1]} frustumCulled={false} />
        <instancedMesh ref={plain} args={[sparkShape, sparkPaint, 1]} frustumCulled={false} />
        <Arrow fromId="istanbul" toId="bursa" color="#ffd24a" />
        <instancedMesh args={[stoneShape, stonePaint, 1]} frustumCulled={false} />
        <instancedMesh args={[shardShape, shardPaint, 1]} frustumCulled={false} />
        <mesh geometry={ringShape} material={ringPaint} frustumCulled={false} />
        <Blast kind="plant" start={start} at={0} end={1} position={HERE} color="#ffd24a" few />
      </Behind>
      {!cardsReady() && <Safe fallback={null}><Suspense fallback={null}><Behind><Recruit /></Behind></Suspense></Safe>}
    </>
  );
});
