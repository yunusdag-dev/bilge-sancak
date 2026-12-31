/** 3D haritanın durağan parçaları: deniz, topraklar, ağaçlar ve kaleler. Yalnızca veri ya da tema değişince yeniden çizilir. */
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, type DirectionalLight, type HemisphereLight,
} from 'three';
import { useThree } from '@react-three/fiber';
import type { GameState } from '../types';
import type { MapTheme } from '../themes/mapThemes';
import { BOARD, Decor } from './Decor';
import { inPlay } from '../utils/engine';
import { MAP_BACKDROP, MAP_LAKES, MAP_RIVERS, SEA_ROUTES } from '../data/regions';
import { getBanner } from '../data/banners';
import { LANDS, dashes, parsePath, ribbon, solid, type Land } from './geometry';
import { Daylight } from './Weather';
import { Clouds, seaMaterial } from './Water';
import { Cards } from './Cards';
import { Guards, Models, Safe, SELECT_LIFT } from './Models';
import { GroundMaterial, groundTexture } from './ground';
import { loadGround, outsideLand } from './painted';
import { SHADOW } from './quality';
import { mini } from './paint';
import { PaperTable } from './Parchment';

const DEPTH = 9;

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
  land: Map<string, BufferGeometry>;
  backdrop: BufferGeometry; lakes: BufferGeometry; rivers: BufferGeometry;
}
let cached: Assets | null = null;
/** Bir kez hesaplanır ve uygulama açık kaldıkça saklanır: menüye dönüp gelmek beklemez. */
function assets(): Assets {
  if (cached) return cached;
  cached = {
    land: new Map(LANDS.map((l) => [l.id, solid(l.rings, DEPTH)])),
    backdrop: solid(parsePath(MAP_BACKDROP), 0),
    lakes: solid(parsePath(MAP_LAKES), 0),
    rivers: upward(ribbon(parsePath(MAP_RIVERS), 0.8, 0.8, { closed: false })),
  };
  return cached;
}

export const prepareScene = () => void [assets(), groundTexture()];

const RegionMesh = memo(function RegionMesh({ land, bannerId, highlighted, selected, closed, dim, theme, shadows }: { shadows: boolean; land: Land; bannerId: string | null; highlighted: boolean; selected: boolean; closed: boolean; dim: boolean; theme: MapTheme }) {
  const b = bannerId && !closed ? getBanner(bannerId) : null;
  const soil = useMemo(() => new GroundMaterial(theme), [theme]);
  useEffect(() => () => soil.dispose(), [soil]);
  soil.dress({
    color: closed ? theme.closed : b?.field ?? b?.color ?? '#ffffff', wash: closed ? 0.72 : b ? theme.ground.wash : 0, band: b ? 1 : 0, dim: dim ? 0.5 : 1,
    edge: selected ? theme.border.selected : highlighted ? theme.border.target : b ? b.ink ?? b.dark : theme.border.idle,
    line: selected ? [2.2, 1, 0.3] : highlighted ? [1.5, 1, 0.16] : b ? [b.ink ? 1.5 : 1.1, 0.96, 0] : [1, 0.9, 0],
  });
  return <mesh geometry={assets().land.get(land.id)} material={soil} position-y={selected ? SELECT_LIFT : 0} scale-y={theme.tile} castShadow={shadows} receiveShadow={shadows} />;
});

const skins = new Map<string, ReturnType<typeof makeSkin>>();
const makeSkin = (t: MapTheme, live: boolean) => ({ sea: seaMaterial(t, live ? 'sea' : 'still'), lake: seaMaterial(t, 'lake'), backdrop: outsideLand(t, BOARD), ferry: new MeshBasicMaterial({ color: t.paper ? '#ffe9b8' : '#ffe6a8', side: DoubleSide }) });
/** Temanın malzemeleri bir kez üretilir; tema değişip geri gelince beklemez. `live` kapalıysa (performans modu) deniz durağandır. */
function skin(t: MapTheme, live: boolean) {
  const key = `${t.id}-${live}`;
  if (!skins.has(key)) skins.set(key, makeSkin(t, live));
  return skins.get(key)!;
}

export const Scene = memo(function Scene({ game, selectedId, highlight, dimmed, shadows, thin, theme }: { thin: boolean;  game: GameState; selectedId: string | null; highlight: string[]; dimmed?: Set<string> | null; shadows: boolean; theme: MapTheme }) {
  const invalidate = useThree((s) => s.invalidate);
  const a = assets();
  const hl = new Set(highlight);
  const mats = useMemo(() => skin(theme, shadows), [theme, shadows]);
  mini.value = theme.paper ? 1 : 0;
  const ferries = useMemo(() => dashes(SEA_ROUTES.filter((s) => inPlay({ chapter: game.chapter }, s.a) && inPlay({ chapter: game.chapter }, s.b)).map((s) => [s.from, s.to])), [game.chapter]);
  useEffect(() => () => ferries.dispose(), [ferries]);
  useEffect(() => { void loadGround().then(() => invalidate()); }, [invalidate]); // açılışta yüklenmediyse gelince çizilir
  const sun = useRef<DirectionalLight>(null);
  const sky = useRef<HemisphereLight>(null);
  const floor = -DEPTH * theme.tile; // levhaların alt yüzü: deniz seviyesi
  // Güneş ve arazi sabit: gölge haritası kaydırırken değil, yalnızca kale ya da seçim değişince yenilenir
  const gl = useThree((s) => s.gl);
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
      <mesh rotation-x={-Math.PI / 2} position-y={floor - 1.5} material={mats.sea} receiveShadow><planeGeometry args={theme.table ? [BOARD[0] * 2, BOARD[1] * 2] : [12000, 12000]} /></mesh>
      <mesh geometry={ferries} material={mats.ferry} position-y={floor + 0.6} />
      <mesh geometry={a.backdrop} material={mats.backdrop} position-y={floor * 0.45} />
      {LANDS.map((l) => (
        <RegionMesh key={l.id} land={l} bannerId={game.players.find((p) => p.id === game.regions[l.id].owner)?.bannerId ?? null}
          highlighted={hl.has(l.id)} selected={selectedId === l.id} closed={!inPlay(game, l.id)} dim={!!dimmed?.has(l.id)} theme={theme} shadows={shadows} />
      ))}
      <mesh geometry={a.rivers} material={mats.lake} position-y={0.8} />
      <mesh geometry={a.lakes} material={mats.lake} position-y={0.9} />
      {theme.paper && <PaperTable rich={shadows} />}
      <Decor theme={theme} game={game} level={floor} shadows={shadows} />
      <Safe fallback={<><Models game={game} selectedId={selectedId} detail={shadows} thin={thin} />{shadows && <Guards game={game} />}</>}>
        <Suspense fallback={null}><Cards game={game} selectedId={selectedId} theme={theme} thin={thin} bare={!shadows} level={floor} /></Suspense>
      </Safe>
      {shadows && theme.clouds && <Clouds theme={theme} />}
    </>
  );
});

