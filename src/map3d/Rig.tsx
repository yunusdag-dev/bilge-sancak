/** Kamera, kaydırma/yakınlaştırma ve harita üstündeki yazıların yerleşimi. */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MapControls } from '@react-three/drei';
import { Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import type { MapControls as Controls } from 'three-stdlib';
import { MAP_HEIGHT, MAP_WIDTH, REGIONS, REGION_MAP } from '../data/regions';
import { BOUNDS, toX, toZ } from './geometry';

export const FOV = 35;
const SPAN = 2 * Math.tan((FOV * Math.PI) / 360); // 1 birim uzaktan görünen yükseklik
const NEAR_D = 230;
const NEAR_TILT = 0.86;
const FAR_TILT = 0.12;

export interface MapApi {
  zoom: (factor: number) => void;
  overview: () => void;
  pick: (clientX: number, clientY: number, box: DOMRect) => { x: number; y: number } | null;
}
export interface FrameStats { fps: number; calls: number; triangles: number }

const ray = new Raycaster();
const ndc = new Vector2();
const v = new Vector3();
const shift = new Vector3();

export function Rig({ focusId, api, labels, priority, stats }: {
  focusId: string | null;
  api: RefObject<MapApi | null>;
  labels: RefObject<(HTMLDivElement | null)[]>;
  priority: (id: string) => number;
  stats: RefObject<FrameStats>;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<Controls>(null);
  const goal = useRef({ on: false, x: 0, z: 0, d: 0 });
  const placed = useRef(REGIONS.map(() => ({ x: 0, y: 0, w: 0, h: 0 })));
  const order = useRef<number[]>([]);
  const last = useRef({ at: 0, avg: 0 });

  const aspect = size.width / Math.max(1, size.height);
  /** Tüm haritayı gösteren uzaklık ve oyunun açıldığı uzaklık (ekranda 1 birim ≈ 0,9 piksel). */
  const farD = Math.max((BOUNDS.x1 - BOUNDS.x0) / (SPAN * aspect), (BOUNDS.y1 - BOUNDS.y0) / SPAN) * 1.06;
  const homeD = Math.min(farD, size.height / 0.95 / SPAN);
  const tiltAt = (d: number) => FAR_TILT + (NEAR_TILT - FAR_TILT) * (1 - Math.min(1, Math.max(0, (d - NEAR_D) / (farD - NEAR_D)))) ** 1.4;

  const go = (x: number, z: number, d: number) => {
    Object.assign(goal.current, { on: true, x, z, d: Math.min(farD, Math.max(NEAR_D, d)) });
    invalidate();
  };
  const jump = (x: number, z: number, d: number) => {
    const tilt = tiltAt(d);
    controls.current?.target.set(x, 0, z);
    camera.position.set(x, Math.cos(tilt) * d, z + Math.sin(tilt) * d);
    camera.lookAt(x, 0, z);
    invalidate();
  };

  // Sabit kalmalı: her çizimde değişirse MapControls parmak ekrandayken kendini söküp takar ve harita kilitlenir
  const onStart = useCallback(() => { goal.current.on = false; }, []);

  const inited = useRef(false);
  useEffect(() => {
    if (inited.current || size.width < 50 || !controls.current) return;
    inited.current = true;
    const r = REGION_MAP[focusId ?? 'istanbul'] ?? REGION_MAP.istanbul;
    jump(toX(r.cx), toZ(r.cy), homeD);
  }, [size.width, size.height]); // eslint-disable-line react-hooks/exhaustive-deps

  // Alt panel büyüyüp küçülünce harita aynı ölçekte kalsın
  const height = useRef(size.height);
  useLayoutEffect(() => {
    const k = size.height / height.current;
    height.current = size.height;
    const c = controls.current;
    if (!inited.current || !c || k === 1 || !Number.isFinite(k) || k <= 0) return;
    camera.position.sub(c.target).multiplyScalar(k).add(c.target);
    goal.current.d *= k;
    invalidate();
  }, [size.height, camera, invalidate]);

  useEffect(() => {
    const r = focusId && REGION_MAP[focusId];
    if (r && controls.current) go(toX(r.cx), toZ(r.cy), Math.min(controls.current.getDistance(), homeD));
  }, [focusId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.current = {
      zoom: (f) => { const c = controls.current; if (c) go(c.target.x, c.target.z, (goal.current.on ? goal.current.d : c.getDistance()) / f); },
      overview: () => go(toX((BOUNDS.x0 + BOUNDS.x1) / 2), toZ((BOUNDS.y0 + BOUNDS.y1) / 2), farD),
      pick: (cx, cy, box) => {
        ndc.set(((cx - box.left) / box.width) * 2 - 1, 1 - ((cy - box.top) / box.height) * 2);
        ray.setFromCamera(ndc, camera);
        const { origin: o, direction: d } = ray.ray;
        if (d.y >= 0) return null;
        const k = -o.y / d.y;
        return { x: o.x + d.x * k + MAP_WIDTH / 2, y: o.z + d.z * k + MAP_HEIGHT / 2 };
      },
    };
  });

  useEffect(() => {
    order.current = REGIONS.map((_, i) => i).filter((i) => priority(REGIONS[i].id) < Infinity).sort((a, b) => priority(REGIONS[a].id) - priority(REGIONS[b].id));
    invalidate();
  }, [priority, invalidate]);

  useFrame(({ gl }) => {
    const c = controls.current;
    if (!c) return;
    // Denemede ölçüm: yalnızca art arda gelen kareler sayılır (dururken çizim yoktur)
    const now = performance.now();
    const ms = now - last.current.at;
    last.current.at = now;
    if (ms < 120) last.current.avg = last.current.avg ? last.current.avg * 0.92 + ms * 0.08 : ms;
    stats.current.fps = last.current.avg ? Math.round(1000 / last.current.avg) : 0;
    stats.current.calls = gl.info.render.calls;
    stats.current.triangles = gl.info.render.triangles;
    gl.info.reset();

    const g = goal.current;
    if (g.on) {
      const k = 1 - Math.exp(-Math.min(ms, 50) / 110);
      shift.set((g.x - c.target.x) * k, 0, (g.z - c.target.z) * k);
      const d0 = c.getDistance();
      const d = d0 + (g.d - d0) * k;
      c.target.add(shift);
      camera.position.add(shift).sub(c.target).multiplyScalar(d / d0).add(c.target);
      if (Math.abs(g.d - d) < 1.5 && Math.abs(g.x - c.target.x) + Math.abs(g.z - c.target.z) < 1) g.on = false;
      invalidate();
    }
    // Harita ekranın dışına kaçmasın
    const [mx, mz] = [MAP_WIDTH / 2, MAP_HEIGHT / 2];
    shift.set(Math.min(mx, Math.max(-mx, c.target.x)) - c.target.x, -c.target.y, Math.min(mz, Math.max(-mz, c.target.z)) - c.target.z);
    if (shift.lengthSq() > 0) { c.target.add(shift); camera.position.add(shift); }
    // Yakında eğik, uzakta kuşbakışı
    const tilt = tiltAt(c.getDistance());
    c.minPolarAngle = c.maxPolarAngle = tilt;
    if (Math.abs(c.getPolarAngle() - tilt) > 0.002) invalidate();
    camera.updateMatrixWorld();

    // Yazılar: önemliden önemsize yerleştirilir, üst üste binen gizlenir
    const els = labels.current;
    let n = 0;
    for (const i of order.current) {
      const el = els[i];
      if (!el) continue;
      const r = REGIONS[i];
      v.set(toX(r.cx), 0, toZ(r.cy)).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      let show = v.z < 1 && x > -40 && y > -30 && x < size.width + 40 && y < size.height + 30;
      const p = placed.current[n];
      p.w = Number(el.dataset.w);
      p.h = Number(el.dataset.h);
      for (let j = 0; show && j < n; j++) {
        const o = placed.current[j];
        if (Math.abs(o.x - x) < (o.w + p.w) / 2 && Math.abs(o.y + o.h / 2 - y - p.h / 2) < (o.h + p.h) / 2) show = false;
      }
      if (show) { p.x = x; p.y = y; n++; el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
      const vis = show ? 'visible' : 'hidden';
      if (el.style.visibility !== vis) el.style.visibility = vis;
    }
  });

  return (
    <MapControls ref={controls} makeDefault enableRotate={false} screenSpacePanning={false} enableDamping dampingFactor={0.14}
      minDistance={NEAR_D} maxDistance={farD} zoomSpeed={1.1} onStart={onStart} />
  );
}
