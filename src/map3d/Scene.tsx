/** 3D haritanın durağan parçaları: deniz, topraklar, ağaçlar ve kaleler. Yalnızca veri değişince yeniden çizilir. */
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, InstancedMesh,
  LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, MeshLambertMaterial, Object3D, RepeatWrapping, RGBAFormat, ShaderMaterial, SRGBColorSpace,
} from 'three';
import { useThree } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameState } from '../types';
import { inPlay } from '../utils/engine';
import { MAP_BACKDROP, MAP_HEIGHT, MAP_LAKES, MAP_RIVERS, MAP_WIDTH, REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { GREAT_CITIES, REALM_MAP } from '../data/realms';
import { LANDS, parsePath, ribbon, scatter, solid, toX, toZ, type Land } from './geometry';

const DEPTH = 9;
export const SEA = '#17404f';
const SELECT_LIFT = 2.5;

/** Parşömen dokusu: kodla üretilir, indirilen dosya yoktur. */
function grain(): DataTexture {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  let s = 11;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) / n) * Math.PI * 2;
    const y = (Math.floor(i / n) / n) * Math.PI * 2;
    const wave = Math.sin(x * 2 + Math.sin(y * 3)) + Math.sin(y * 2 + Math.cos(x * 3)); // kenarları birleşir
    data.fill(Math.round(233 + wave * 7 + (rnd() - 0.5) * 16), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Oynanmayan topraklar, harita kenarına doğru denize karışır. */
const fading = (color: string) => new ShaderMaterial({
  uniforms: { land: { value: new Color(color) }, sea: { value: new Color(SEA) } },
  vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
  fragmentShader: `varying vec3 w; uniform vec3 land; uniform vec3 sea;
    void main(){ float r=length(w.xz-vec2(0.,${(MAP_HEIGHT * 0.08).toFixed(1)}))/${(MAP_WIDTH * 0.76).toFixed(1)};
    gl_FragColor=vec4(mix(land,sea,smoothstep(.66,.98,r)),1.);
    #include <colorspace_fragment>
    }`,
});

interface Assets {
  land: Map<string, BufferGeometry>; thin: Map<string, BufferGeometry>;
  backdrop: BufferGeometry; lakes: BufferGeometry; rivers: BufferGeometry; shoreWide: BufferGeometry; shoreNear: BufferGeometry;
  map: DataTexture;
}
let cached: Assets | null = null;
/** Bir kez hesaplanır ve uygulama açık kaldıkça saklanır: menüye dönüp gelmek beklemez. */
function assets(): Assets {
  if (cached) return cached;
  const coast = LANDS.flatMap((l) => l.rings);
  cached = {
    land: new Map(LANDS.map((l) => [l.id, solid(l.rings, DEPTH)])),
    thin: new Map(LANDS.map((l) => [l.id, ribbon(l.rings, 1.5)])),
    backdrop: solid(parsePath(MAP_BACKDROP), 0),
    lakes: solid(parsePath(MAP_LAKES), 0),
    rivers: ribbon(parsePath(MAP_RIVERS), 0.8, 0.8, { closed: false }),
    shoreWide: ribbon(coast, 0, 15, { smooth: 5 }),
    shoreNear: ribbon(coast, 0, 6, { smooth: 3 }),
    map: grain(),
  };
  return cached;
}

const thick = new Map<string, BufferGeometry>();
function thickBorder(l: Land) {
  if (!thick.has(l.id)) thick.set(l.id, ribbon(l.rings, 3));
  return thick.get(l.id)!;
}

/** Bölümde oynanmayan topraklar, haritanın dışındaki topraklar gibi sönük durur. */
const CLOSED = '#5b513e';

const RegionMesh = memo(function RegionMesh({ land, bannerId, highlighted, selected, closed }: { land: Land; bannerId: string | null; highlighted: boolean; selected: boolean; closed: boolean }) {
  const a = assets();
  const b = bannerId ? getBanner(bannerId) : null;
  const strong = highlighted || selected;
  return (
    <group position-y={selected ? SELECT_LIFT : 0}>
      <mesh geometry={a.land.get(land.id)} castShadow receiveShadow>
        <meshLambertMaterial color={closed ? CLOSED : b ? b.color : REALM_MAP[REGION_MAP[land.id].realm].tint} map={a.map} />
      </mesh>
      <mesh geometry={strong ? thickBorder(land) : a.thin.get(land.id)} position-y={0.5}>
        <meshBasicMaterial color={selected ? '#ffffff' : highlighted ? '#ffd24a' : closed ? '#3a3223' : b ? b.accent : '#5d4d32'} side={DoubleSide} />
      </mesh>
    </group>
  );
});

const FOREST: Record<string, number> = { rus: 1, scandinavia: 1, germany: 0.8, lehistan: 0.8, britain: 0.6, france: 0.6, rumelia: 0.5, steppe: 0.15, anatolia: 0.3, caucasus: 0.4, italy: 0.3, iberia: 0.25 };
const MOUNTAIN: Record<string, number> = { caucasus: 1, anatolia: 0.7, persia: 0.8, iberia: 0.5, scandinavia: 0.5, maghreb: 0.4, rumelia: 0.4, italy: 0.4, arabia: 0.2 };

const temp = new Object3D();
function place(mesh: InstancedMesh | null, spots: { x: number; y: number; s: number }[], lift = 0) {
  if (!mesh) return;
  spots.forEach((p, i) => {
    temp.position.set(toX(p.x), lift * p.s, toZ(p.y));
    temp.rotation.set(0, i * 1.7, 0);
    temp.scale.setScalar(p.s);
    temp.updateMatrix();
    mesh.setMatrixAt(i, temp.matrix);
  });
  mesh.count = spots.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** Orman ve dağlar: iki çizim çağrısı. */
const Nature = memo(function Nature() {
  const trees = useRef<InstancedMesh>(null);
  const peaks = useRef<InstancedMesh>(null);
  const { tree, peak, t, p } = useMemo(() => {
    const crown = new ConeGeometry(2.6, 7, 6).translate(0, 4.6, 0);
    const trunk = new CylinderGeometry(0.5, 0.5, 1.4, 5).translate(0, 0.7, 0);
    const spots = (table: Record<string, number>, per: number, max: number, gap: number) => LANDS.flatMap((l) => {
      const r = REGION_MAP[l.id];
      const n = Math.min(max, Math.round((l.area / per) * (table[r.realm] ?? 0)));
      return scatter(l, [r.cx, r.cy], n, gap).map(([x, y], i) => ({ x, y, s: 0.75 + ((i * 37) % 10) / 18 }));
    });
    return {
      tree: mergeGeometries([crown.toNonIndexed(), trunk.toNonIndexed()]),
      peak: new ConeGeometry(8, 11, 5).translate(0, 5.4, 0).toNonIndexed(),
      t: spots(FOREST, 420, 26, 4), p: spots(MOUNTAIN, 1700, 5, 9),
    };
  }, []);
  useLayoutEffect(() => { peak.computeVertexNormals(); place(trees.current, t); place(peaks.current, p); }, [t, p, peak]);
  return (
    <>
      <instancedMesh ref={trees} args={[tree, undefined, t.length]} castShadow><meshLambertMaterial color="#4f6b3a" /></instancedMesh>
      <instancedMesh ref={peaks} args={[peak, undefined, p.length]} castShadow><meshLambertMaterial color="#8d7f6c" flatShading /></instancedMesh>
    </>
  );
});

/** Dört burçlu kale. Taş ve çatı ayrı: çatı sahibinin rengini alır. */
function castleParts() {
  const at = [[-7, -7], [7, -7], [-7, 7], [7, 7]];
  const solidParts: BufferGeometry[] = [];
  const roofs: BufferGeometry[] = [];
  for (const [x, z] of at) {
    solidParts.push(new CylinderGeometry(2.6, 2.9, 11, 8).translate(x, 5.5, z));
    roofs.push(new ConeGeometry(3.5, 5, 8).translate(x, 13.4, z));
  }
  for (const s of [-7, 7]) {
    solidParts.push(new BoxGeometry(12, 7, 1.8).translate(0, 3.5, s), new BoxGeometry(1.8, 7, 12).translate(s, 3.5, 0));
  }
  solidParts.push(new BoxGeometry(6.5, 13, 6.5).translate(0, 6.5, 0));
  roofs.push(new ConeGeometry(5.6, 6, 4).rotateY(Math.PI / 4).translate(0, 16, 0));
  return { stone: mergeGeometries(solidParts), roof: mergeGeometries(roofs) };
}
/** Büyük şehir: birkaç ev. */
function townParts() {
  const houses = [[-5, 2, 1], [3, -3, 1.2], [6, 4, 0.8], [-2, -5, 0.8]];
  return {
    stone: mergeGeometries(houses.map(([x, z, s]) => new BoxGeometry(5 * s, 4 * s, 4 * s).translate(x, 2 * s, z))),
    roof: mergeGeometries(houses.map(([x, z, s]) => new ConeGeometry(4 * s, 3 * s, 4).rotateY(Math.PI / 4).translate(x, 5.5 * s, z))),
  };
}

const MAX = LANDS.length;
const tint = new Color();
/** Kaleler, başkentler ve büyük şehirler. */
const Buildings = memo(function Buildings({ game, selectedId }: { game: GameState; selectedId: string | null }) {
  const refs = { cs: useRef<InstancedMesh>(null), cr: useRef<InstancedMesh>(null), ts: useRef<InstancedMesh>(null), tr: useRef<InstancedMesh>(null) };
  const castle = useMemo(castleParts, []);
  const town = useMemo(townParts, []);
  useLayoutEffect(() => {
    let c = 0;
    let n = 0;
    for (const { id } of LANDS) {
      const s = game.regions[id];
      const fort = s.hasFortress || s.isCapital;
      if ((!fort && !GREAT_CITIES.has(id)) || !inPlay(game, id)) continue;
      const r = REGION_MAP[id];
      const [stone, roof, i] = fort ? [refs.cs.current!, refs.cr.current!, c++] : [refs.ts.current!, refs.tr.current!, n++];
      temp.position.set(toX(r.cx), selectedId === id ? SELECT_LIFT : 0, toZ(r.cy) - 12);
      temp.rotation.set(0, 0.35, 0);
      temp.scale.setScalar(s.isCapital ? 1.7 : fort ? 1.15 : 1.1);
      temp.updateMatrix();
      const owner = game.players.find((p) => p.id === s.owner);
      stone.setMatrixAt(i, temp.matrix);
      roof.setMatrixAt(i, temp.matrix);
      stone.setColorAt(i, tint.set(s.isCapital ? '#f0dfae' : '#c9bda6'));
      roof.setColorAt(i, tint.set(owner ? getBanner(owner.bannerId).accent : '#a5532f'));
    }
    for (const [ref, count] of [[refs.cs, c], [refs.cr, c], [refs.ts, n], [refs.tr, n]] as const) {
      const m = ref.current!;
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  });
  return (
    <>
      <instancedMesh ref={refs.cs} args={[castle.stone, undefined, MAX]} castShadow receiveShadow><meshLambertMaterial /></instancedMesh>
      <instancedMesh ref={refs.cr} args={[castle.roof, undefined, MAX]} castShadow><meshLambertMaterial /></instancedMesh>
      <instancedMesh ref={refs.ts} args={[town.stone, undefined, MAX]} castShadow><meshLambertMaterial /></instancedMesh>
      <instancedMesh ref={refs.tr} args={[town.roof, undefined, MAX]} castShadow><meshLambertMaterial /></instancedMesh>
    </>
  );
});

const seaMaterial = new MeshLambertMaterial({ color: SEA });
const flat = (color: string) => new MeshBasicMaterial({ color, side: DoubleSide });
const mats = { backdrop: fading('#4a4231'), lake: flat('#2b6478'), river: flat('#3a7f96'), wide: flat('#1c4b5c'), near: flat('#2a6377') };

export const Scene = memo(function Scene({ game, selectedId, highlight, shadows }: { game: GameState; selectedId: string | null; highlight: string[]; shadows: boolean }) {
  const a = assets();
  const hl = new Set(highlight);
  // Güneş ve arazi sabit: gölge haritası kaydırırken değil, yalnızca kale ya da seçim değişince yenilenir
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, shadows, game.regions, selectedId]);
  return (
    <>
      <color attach="background" args={[SEA]} />
      <hemisphereLight args={['#fff3dc', '#8f7f66', 2]} />
      <directionalLight position={[-700, 1100, -500]} intensity={2} castShadow={shadows}
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={1.5}
        shadow-camera-left={-1150} shadow-camera-right={1150} shadow-camera-top={1150} shadow-camera-bottom={-1150} shadow-camera-near={100} shadow-camera-far={3200} />
      <mesh rotation-x={-Math.PI / 2} position-y={-DEPTH - 1.5} material={seaMaterial} receiveShadow><planeGeometry args={[12000, 12000]} /></mesh>
      <mesh geometry={a.shoreWide} material={mats.wide} position-y={-DEPTH - 1} />
      <mesh geometry={a.shoreNear} material={mats.near} position-y={-DEPTH - 0.5} />
      <mesh geometry={a.backdrop} material={mats.backdrop} position-y={-4} />
      {LANDS.map((l) => (
        <RegionMesh key={l.id} land={l} bannerId={game.players.find((p) => p.id === game.regions[l.id].owner)?.bannerId ?? null}
          highlighted={hl.has(l.id)} selected={selectedId === l.id} closed={!inPlay(game, l.id)} />
      ))}
      <mesh geometry={a.rivers} material={mats.river} position-y={0.8} />
      <mesh geometry={a.lakes} material={mats.lake} position-y={0.9} />
      <Nature />
      <Buildings game={game} selectedId={selectedId} />
    </>
  );
});

