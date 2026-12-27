/** 3D haritanın durağan parçaları: deniz, topraklar, ağaçlar ve kaleler. Yalnızca veri değişince yeniden çizilir. */
import { memo, useLayoutEffect } from 'react';
import {
  BufferGeometry, Color, DataTexture, DoubleSide,
  LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, RGBAFormat, ShaderMaterial, SRGBColorSpace,
} from 'three';
import { useThree } from '@react-three/fiber';
import type { GameState } from '../types';
import { inPlay } from '../utils/engine';
import { MAP_BACKDROP, MAP_HEIGHT, MAP_LAKES, MAP_RIVERS, MAP_WIDTH, REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { REALM_MAP } from '../data/realms';
import { LANDS, parsePath, ribbon, solid, type Land } from './geometry';
import { Models, SELECT_LIFT } from './Models';

const DEPTH = 9;
export const SEA = '#17404f';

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
      <Models game={game} selectedId={selectedId} detail={shadows} />
    </>
  );
});

