/** Devletlerin askerleri: public/models/piyonlar.glb (scripts/piyonlar.mjs üretir). Aynı iskelet ve hareketleri paylaşırlar. */
import { mini } from './paint';
import { memo, useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { AnimationMixer, CircleGeometry, Color, MeshBasicMaterial, MeshLambertMaterial, Sphere, Vector3, type AnimationAction, type Group, type Object3D, type SkinnedMesh } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GameState } from '../types';
import { BANNERS, getBanner } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import { toX, toZ } from './geometry';
import { RIM } from './paint';
import { MOTION } from './timing';

const FILE = `${import.meta.env.BASE_URL}models/piyonlar.glb`;
useGLTF.preload(FILE, false, false);

export type Pose = 'yuru' | 'dur' | 'vur' | 'sevin';
const POSES: Pose[] = ['yuru', 'dur', 'vur', 'sevin'];
/** Yürüme hareketi 1,067 saniyede iki adım atar; kameranın adımıyla aynı tempoya getirilir. */
const SPEED: Record<Pose, number> = { yuru: (MOTION.stepsPerSecond * 1.0667) / 2, dur: 1, vur: 1.25, sevin: 1.35 };

const materials = new Map<string, MeshLambertMaterial>();
/** Köşe rengi; alfası 1 olan köşeler devletin rengini alır. Devlet başına bir malzeme yeter. */
function teamMaterial(bannerId: string) {
  let m = materials.get(bannerId);
  if (!m) {
    const team = { value: new Color(getBanner(bannerId).color) };
    m = new MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (s) => {
      s.uniforms.team = team;
      s.vertexShader = `uniform vec3 team;\n${s.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color.rgb * mix(vec3(1.), team, color.a), 1.);')}`;
    };
    // Ayaklar gölgede, omuzlar ışıkta; miğfer ve kılıç gibi gri parçalar güneşi yansıtır
    const paint = m.onBeforeCompile;
    m.onBeforeCompile = (s, gl) => {
      paint(s, gl);
      s.uniforms.uMini = mini;
      s.vertexShader = `varying float vTall;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTall = position.y;')}`;
      s.fragmentShader = `varying float vTall; uniform float uMini;\n${s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.66, 1.06, smoothstep(0., 1.1, vTall));')
        .replace('#include <opaque_fragment>', `
          float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          float metal = (1. - smoothstep(.1, .28, (hi - lo) / max(hi, .001))) * smoothstep(.08, .3, hi);
          vec3 half2 = normalize(normalize((viewMatrix * vec4(-.52, .8, -.36, 0.)).xyz) + normalize(vViewPosition));
          outgoingLight += vec3(1., .95, .85) * pow(max(0., dot(normalize(normal), half2)), 26.) * metal * .55;
          outgoingLight *= mix(vec3(1.), vec3(.95, .82, .66), uMini);
          ${RIM}`)}`;
    };
    m.customProgramCacheKey = () => 'piyon';
    materials.set(bannerId, m);
  }
  return m;
}

/** Dosyada altı devletin askeri birlikte durur; tek devletinki bir kez ayıklanır, birlik ondan çoğaltılır. */
const singles = new WeakMap<Object3D, Map<string, Object3D>>();
function single(scene: Object3D, bannerId: string) {
  let kept = singles.get(scene);
  if (!kept) singles.set(scene, (kept = new Map()));
  if (!kept.has(bannerId)) {
    const one = clone(scene);
    for (const b of BANNERS) if (b.id !== bannerId) one.getObjectByName(b.id)?.removeFromParent();
    kept.set(bannerId, one);
  }
  return kept.get(bannerId)!;
}

/** Bir askeri kabaca saran küre (modelin kendi ölçüsünde). */
const AROUND = new Sphere(new Vector3(0, 0.6, 0), 1);
interface Unit { root: Object3D; mesh: SkinnedMesh; mixer: AnimationMixer; acts: Record<Pose, AnimationAction>; now: Pose }

function useUnits(bannerId: string, count: number, first: Pose): Unit[] {
  const { scene, animations } = useGLTF(FILE, false, false);
  const units = useMemo(() => Array.from({ length: count }, (_, i): Unit => {
    const root = clone(single(scene, bannerId));
    const mesh = root.getObjectByName(bannerId) as SkinnedMesh | undefined;
    if (!mesh?.isSkinnedMesh) throw new Error(`asker modeli eksik: ${bannerId}`);
    mesh.material = teamMaterial(bannerId);
    mesh.frustumCulled = false; // iskelet hareket edince ölçülen kutu geçersizleşir
    mesh.boundingSphere = AROUND; // verilmezse three, çizim sırası için her askerin bütün köşelerini tek tek dolaşır: birlik belirince takılma
    const mixer = new AnimationMixer(root);
    const acts = Object.fromEntries(POSES.map((p) => {
      const clip = animations.find((a) => a.name === p);
      if (!clip) throw new Error(`hareket eksik: ${p}`);
      return [p, mixer.clipAction(clip).setEffectiveTimeScale(SPEED[p])];
    })) as Record<Pose, AnimationAction>;
    acts[first].play();
    mixer.setTime(i * 0.19); // herkes aynı anda aynı ayağı basmasın
    return { root, mesh, mixer, acts, now: first };
  }), [scene, animations, bannerId, count]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => units.forEach((u) => { u.mixer.stopAllAction(); u.mesh.skeleton.dispose(); }), [units]);
  return units;
}

const disc = new CircleGeometry(1, 28);
const shade = new MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false });
/** Ayak dibindeki temas gölgesi. Performans modunda çizilmez. */
const Contact = ({ size }: { size: number }) => (
  <mesh rotation-x={-Math.PI / 2} position-y={0.12} scale={size} geometry={disc} material={shade} />
);

/** [sağ, ileri, ölçek]: önde komutan, arkada askerleri. */
const RANKS: [number, number, number][] = [[0, 10, 5.6], [-8.5, 1, 4.1], [8.5, 1, 4.1], [0, -0.5, 4.1], [-8.8, -8.5, 4.1], [8.8, -8.5, 4.1], [0, -10, 4.1], [-4.6, -18, 4.1], [4.8, -18, 4.1]];
const CIRCLE: [number, number, number][] = [[-15, 13, 5], [15, 12, 4.6], [1, 20, 4.4], [-23, 3, 4.3], [23, 2, 4.4]];

/** Hareketini her karede `pose` belirler; React'i yeniden çalıştırmaz. */
export function Squad({ bannerId, pose, ring = false, few }: { bannerId: string; pose: RefObject<Pose>; ring?: boolean; few: boolean }) {
  const spots = ring ? few ? CIRCLE.slice(0, 2) : CIRCLE : few ? RANKS.slice(0, 3) : RANKS;
  const units = useUnits(bannerId, spots.length, pose.current);
  useFrame((_, dt) => {
    for (const u of units) {
      if (u.now !== pose.current) {
        u.acts[pose.current].reset().setEffectiveTimeScale(SPEED[pose.current]).play();
        u.acts[u.now].crossFadeTo(u.acts[pose.current], 0.15, false);
        u.now = pose.current;
      }
      u.mixer.update(Math.min(dt, 0.05));
    }
  });
  return (
    <>
      {units.map((u, i) => (
        <group key={i} position={[spots[i][0], 0, spots[i][1]]} rotation-y={ring ? Math.atan2(spots[i][0], spots[i][1]) * 0.5 : 0} scale={spots[i][2]}>
          <primitive object={u.root} />
          {!few && <Contact size={0.62} />}
        </group>
      ))}
    </>
  );
}

const GuardUnit = memo(function GuardUnit({ bannerId, regionId, far }: { bannerId: string; regionId: string; far: number }) {
  const [u] = useUnits(bannerId, 1, 'dur');
  useFrame(({ camera }, dt) => { if (camera.position.y < far) u.mixer.update(Math.min(dt, 0.05)); }); // uzaktan görünmez: iskeleti de oynatılmaz
  const r = REGION_MAP[regionId];
  return (
    <group position={[toX(r.cx) + 19, 0, toZ(r.cy) + 9]} rotation-y={0.25} scale={6.6}>
      <primitive object={u.root} />
      <Contact size={0.62} />
    </group>
  );
});

/** Her başkentin önünde o devletin askeri nöbet tutar; uzaktan bakınca çizilmez. */
export const Garrison = memo(function Garrison({ players, far }: { players: GameState['players']; far: number }) {
  const ref = useRef<Group>(null);
  useFrame(({ camera }) => { if (ref.current) ref.current.visible = camera.position.y < far; }, -1);
  return (
    <group ref={ref}>
      {players.filter((p) => p.alive && p.capitalId).map((p) => <GuardUnit key={`${p.id}${p.bannerId}`} bannerId={p.bannerId} regionId={p.capitalId!} far={far} />)}
    </group>
  );
});

/** Prova için tek asker: iskeletli malzemenin programını hazırlar (Battle.tsx, Rehearsal). */
export function Recruit() {
  const [u] = useUnits(BANNERS[0].id, 1, 'dur');
  return <><primitive object={u.root} /><Contact size={1} /></>;
}
