/** 3D haritanın durağan parçaları: deniz, topraklar, ağaçlar ve kaleler. Yalnızca veri ya da tema değişince yeniden çizilir. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute,
  LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, RGBAFormat, ShaderMaterial, SRGBColorSpace, UniformsLib, UniformsUtils, type DirectionalLight, type HemisphereLight,
} from 'three';
import { useThree } from '@react-three/fiber';
import type { GameState } from '../types';
import type { MapTheme } from '../themes/mapThemes';
import { BOARD, Decor } from './Decor';
import { inPlay } from '../utils/engine';
import { MAP_BACKDROP, MAP_HEIGHT, MAP_LAKES, MAP_RIVERS, MAP_WIDTH, REGION_MAP, SEA_ROUTES } from '../data/regions';
import { getBanner } from '../data/banners';
import { REALM_MAP } from '../data/realms';
import { LANDS, dashes, parsePath, ribbon, solid, type Land } from './geometry';
import { Daylight } from './Weather';
import { Clouds, seaMaterial } from './Water';
import { Guards, Models, SELECT_LIFT } from './Models';
import { GroundMaterial, groundTexture } from './ground';
import { fbm } from './noise';
import { SHADOW } from './quality';
import { mini } from './paint';
import { PaperTable, sheetLand } from './Parchment';

const DEPTH = 9;

/** Toprak dokusu: iri tonlar, ince pürüz ve hafif kabartı. Kodla üretilir, indirilen dosya yoktur. */
function grain(): DataTexture {
  const n = 512;
  const data = new Uint8Array(n * n * 4);
  const land = fbm(n, [[4, 0.4], [9, 0.26], [21, 0.18], [55, 0.1], [128, 0.06]], 11);
  let s = 11;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < n * n; i++) {
    const [x, y] = [i % n, Math.floor(i / n)];
    // Sol üstten vuran ışık: çukur ile tümsek arasındaki fark
    const lit = land[i] - land[((y + n - 3) % n) * n + ((x + n - 3) % n)];
    const v = 232 + (land[i] - 0.5) * 62 + Math.max(-16, Math.min(16, lit * 230)) + (rnd() - 0.5) * 9;
    data.fill(Math.max(0, Math.min(255, Math.round(v))), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8; // eğik bakışta bulanmaz
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Oynanmayan topraklar, harita kenarına doğru denize karışır; masadaki haritada çerçevede kesilir. */
const fading = (t: MapTheme) => new ShaderMaterial({
  fog: true,
  uniforms: UniformsUtils.merge([UniformsLib.fog, { land: { value: new Color(t.outside) }, sea: { value: new Color(t.sea) }, edge: { value: t.table ? [...BOARD] : [1e6, 1e6] } }]),
  vertexShader: `varying vec3 w;
    #include <fog_pars_vertex>
    void main(){ w=(modelMatrix*vec4(position,1.)).xyz; vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `varying vec3 w; uniform vec3 land; uniform vec3 sea; uniform vec2 edge;
    #include <fog_pars_fragment>
    void main(){ if(abs(w.x)>edge.x||abs(w.z)>edge.y) discard;
    float r=length(w.xz-vec2(0.,${(MAP_HEIGHT * 0.08).toFixed(1)}))/${(MAP_WIDTH * 0.76).toFixed(1)};
    gl_FragColor=vec4(mix(land,sea,smoothstep(.66,.98,r)),1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
    }`,
});

/** Şeridin bütün üçgenleri yukarı baksın: canlı su tek yüzlü çizilir ve ışığı yönünden alır. */
const upward = (g: BufferGeometry) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const [ax, az, bx, bz, cx, cz] = [p.getX(i), p.getZ(i), p.getX(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getZ(i + 2)];
    if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) { p.setXYZ(i + 1, cx, p.getY(i + 1), cz); p.setXYZ(i + 2, bx, p.getY(i + 2), bz); }
  }
  return g.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [0, 1, 0]).flat(), 3));
};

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
    rivers: upward(ribbon(parsePath(MAP_RIVERS), 0.8, 0.8, { closed: false })),
    shoreWide: ribbon(coast, 0, 15, { smooth: 5 }),
    shoreNear: ribbon(coast, 0, 6, { smooth: 3 }),
    map: grain(),
  };
  return cached;
}

export const prepareScene = () => void [assets(), groundTexture()];

const thick = new Map<string, BufferGeometry>();
function thickBorder(l: Land) {
  if (!thick.has(l.id)) thick.set(l.id, ribbon(l.rings, 3));
  return thick.get(l.id)!;
}

const mixed = new Color();
const tone = new Color();
/** Sahipsiz toprağın rengi: diyarın rengi, temanın genel tonuna karışır. */
const washed = (tint: string, t: MapTheme) => `#${mixed.set(tint).lerp(tone.set(t.wash[0]), t.wash[1]).getHexString()}`;

/** Şu an saldırılamayan bölge: rengi seçilir ama geri planda kalır. */
const faded = (color: string) => `#${mixed.set(color).multiplyScalar(0.45).getHexString()}`;

const RegionMesh = memo(function RegionMesh({ land, bannerId, highlighted, selected, closed, dim, theme, rich }: { rich: boolean; land: Land; bannerId: string | null; highlighted: boolean; selected: boolean; closed: boolean; dim: boolean; theme: MapTheme }) {
  const a = assets();
  const b = bannerId ? getBanner(bannerId) : null;
  const strong = highlighted || selected;
  const color = closed ? theme.closed : b ? b.color : washed(REALM_MAP[REGION_MAP[land.id].realm].tint, theme);
  const soil = useMemo(() => (rich ? new GroundMaterial(theme) : null), [rich, theme]);
  useEffect(() => () => soil?.dispose(), [soil]);
  if (soil) {
    soil.dress({
      color: closed || b ? color : REALM_MAP[REGION_MAP[land.id].realm].tint, wash: closed ? 0.75 : b ? theme.ground.wash : 0.12, band: b && !closed ? 1 : 0, dim: dim ? 0.5 : 1,
      edge: selected ? theme.border.selected : highlighted ? theme.border.target : !closed && b ? b.accent : theme.border.idle,
      line: selected ? [2.2, 1, 0.3] : highlighted ? [1.5, 1, 0.16] : b && !closed ? [0.9, 0.9, 0] : [0.7, 0.6, 0],
    });
    return <mesh geometry={a.land.get(land.id)} material={soil} position-y={selected ? SELECT_LIFT : 0} scale-y={theme.tile} castShadow receiveShadow />;
  }
  // Kâğıtta boya saydamdır: devlet rengi kâğıdın rengine karışır
  const dye = theme.paper && b && !closed ? `#${mixed.set(b.color).lerp(tone.set(theme.ground.desert), 0.24).multiplyScalar(0.86).getHexString()}` : color;
  return (
    <group position-y={selected ? SELECT_LIFT : 0}>
      <mesh geometry={a.land.get(land.id)} scale-y={theme.tile} castShadow receiveShadow>
        <meshLambertMaterial color={dim ? faded(dye) : dye} map={a.map} />
      </mesh>
      <mesh geometry={strong ? thickBorder(land) : a.thin.get(land.id)} position-y={0.5}>
        <meshBasicMaterial color={selected ? theme.border.selected : highlighted ? theme.border.target : !closed && b ? b.accent : theme.border.idle} side={DoubleSide} />
      </mesh>
    </group>
  );
});

const flat = (color: string) => new MeshBasicMaterial({ color, side: DoubleSide });
const skins = new Map<string, ReturnType<typeof makeSkin>>();
const waters = new Map<string, { sea: MeshLambertMaterial; lake: MeshLambertMaterial }>();
function living(t: MapTheme) {
  if (!waters.has(t.id)) waters.set(t.id, { sea: seaMaterial(t), lake: seaMaterial(t, true) });
  return waters.get(t.id)!;
}
const makeSkin = (t: MapTheme) => ({ sea: new MeshLambertMaterial({ color: t.sea, map: assets().map }), backdrop: t.paper ? sheetLand(t, assets().map) : fading(t), lake: flat(t.water[0]), river: flat(t.water[1]), wide: flat(t.paper ? '#90988d' : t.shore[0]), near: flat(t.paper ? '#7e8b88' : t.shore[1]), ferry: flat(t.paper ? '#4a2a16' : '#ffe6a8') });
/** Temanın malzemeleri bir kez üretilir; tema değişip geri gelince beklemez. */
function skin(t: MapTheme) {
  if (!skins.has(t.id)) skins.set(t.id, makeSkin(t));
  return skins.get(t.id)!;
}

export const Scene = memo(function Scene({ game, selectedId, highlight, dimmed, shadows, thin, theme }: { thin: boolean;  game: GameState; selectedId: string | null; highlight: string[]; dimmed?: Set<string> | null; shadows: boolean; theme: MapTheme }) {
  const a = assets();
  const hl = new Set(highlight);
  const mats = useMemo(() => skin(theme), [theme]);
  mini.value = theme.paper ? 1 : 0;
  const live = shadows ? living(theme) : null; // performans modunda deniz durağandır
  const ferries = useMemo(() => dashes(SEA_ROUTES.filter((s) => inPlay({ chapter: game.chapter }, s.a) && inPlay({ chapter: game.chapter }, s.b)).map((s) => [s.from, s.to])), [game.chapter]);
  useEffect(() => () => ferries.dispose(), [ferries]);
  const sun = useRef<DirectionalLight>(null);
  const sky = useRef<HemisphereLight>(null);
  const floor = -DEPTH * theme.tile; // levhaların alt yüzü: deniz seviyesi
  // Güneş ve arazi sabit: gölge haritası kaydırırken değil, yalnızca kale ya da seçim değişince yenilenir
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, shadows, game.regions, selectedId, theme]);
  return (
    <>
      <color attach="background" args={[theme.paper ? '#120b07' : theme.table ? '#2a1a10' : theme.sea]} />
      <fog attach="fog" args={[theme.haze, 5000, 9000]} />
      <hemisphereLight ref={sky} args={theme.sky} />
      <directionalLight ref={sun} color={theme.sun.color} position={theme.sun.from} intensity={theme.sun.power} castShadow={shadows}
        shadow-mapSize={[SHADOW, SHADOW]} shadow-bias={-0.0004} shadow-normalBias={1}
        shadow-camera-left={-1150} shadow-camera-right={1150} shadow-camera-top={1150} shadow-camera-bottom={-1150} shadow-camera-near={100} shadow-camera-far={3200} />
      {shadows && <Daylight theme={theme} sun={sun} sky={sky} />}
      <mesh rotation-x={-Math.PI / 2} position-y={floor - 1.5} material={live?.sea ?? mats.sea} receiveShadow><planeGeometry args={theme.table ? [BOARD[0] * 2, BOARD[1] * 2] : [12000, 12000]} /></mesh>
      {!live && <mesh geometry={a.shoreWide} material={mats.wide} position-y={floor - 1} />}
      {!live && <mesh geometry={a.shoreNear} material={mats.near} position-y={floor - 0.5} />}
      <mesh geometry={ferries} material={mats.ferry} position-y={floor + 0.6} />
      <mesh geometry={a.backdrop} material={mats.backdrop} position-y={floor * 0.45} />
      {LANDS.map((l) => (
        <RegionMesh key={l.id} land={l} bannerId={game.players.find((p) => p.id === game.regions[l.id].owner)?.bannerId ?? null}
          highlighted={hl.has(l.id)} selected={selectedId === l.id} closed={!inPlay(game, l.id)} dim={!!dimmed?.has(l.id)} theme={theme} rich={shadows} />
      ))}
      <mesh geometry={a.rivers} material={live?.lake ?? mats.river} position-y={0.8} />
      <mesh geometry={a.lakes} material={live?.lake ?? mats.lake} position-y={0.9} />
      {theme.paper && <PaperTable rich={shadows} />}
      <Decor theme={theme} game={game} level={floor} shadows={shadows} />
      <Models game={game} selectedId={selectedId} detail={shadows} thin={thin} />
      {shadows && <Guards game={game} />}
      {live && theme.clouds && <Clouds theme={theme} />}
    </>
  );
});

