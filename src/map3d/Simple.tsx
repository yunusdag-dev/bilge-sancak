/** Model dosyası açılamazsa kullanılan, tamamen kodla çizilen basit binalar ve doğa. */
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, InstancedMesh, Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameState } from '../types';
import { inPlay } from '../utils/engine';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { GREAT_CITIES } from '../data/realms';
import { LANDS, toX, toZ } from './geometry';
import { heights, place, SELECT_LIFT, woods } from './layout';

const temp = new Object3D();
/** Orman ve dağlar: iki çizim çağrısı. */
export const SimpleNature = memo(function SimpleNature() {
  const trees = useRef<InstancedMesh>(null);
  const peaks = useRef<InstancedMesh>(null);
  const { tree, peak, t, p } = useMemo(() => {
    const crown = new ConeGeometry(2.6, 7, 6).translate(0, 4.6, 0);
    const trunk = new CylinderGeometry(0.5, 0.5, 1.4, 5).translate(0, 0.7, 0);
    return {
      tree: mergeGeometries([crown.toNonIndexed(), trunk.toNonIndexed()]),
      peak: new ConeGeometry(8, 11, 5).translate(0, 5.4, 0).toNonIndexed(),
      t: woods(), p: heights(),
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
export const SimpleBuildings = memo(function SimpleBuildings({ game, selectedId }: { game: GameState; selectedId: string | null }) {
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
