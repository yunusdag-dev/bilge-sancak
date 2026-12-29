/** Kamera, kaydırma/yakınlaştırma ve harita üstündeki yazıların yerleşimi. */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MapControls } from '@react-three/drei';
import { Raycaster, Vector2, Vector3, type Fog, type PerspectiveCamera } from 'three';
import type { MapControls as Controls } from 'three-stdlib';
import { MAP_HEIGHT, MAP_WIDTH, REGIONS, REGION_MAP } from '../data/regions';
import type { MapTheme } from '../themes/mapThemes';
import type { FxEvent } from '../types';
import { reduced } from './Battle';
import { BOUNDS, toX, toZ } from './geometry';
import { FLIGHT, MOTION, plantAt, TRAVEL, walks } from './timing';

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
/** Olay sırasında kameranın yolu: çıkış yerinden hedefe. */
interface Shot { at: number; x0: number; z0: number; x1: number; z1: number; walk: boolean; jolts: number[]; calm: boolean }

const ray = new Raycaster();
const ndc = new Vector2();
const v = new Vector3();
const shift = new Vector3();

/** Oyuncu haritayı elledikten sonra bu süre rakip seferleri kamerayı çekmez. */
const HANDS_OFF_MS = 6000;
/** Adların haritadaki yeri. */
const SPOTS = REGIONS.map((r) => ({ x: toX(r.cx), z: toZ(r.cy) }));
const [MX, MZ] = [MAP_WIDTH / 2, MAP_HEIGHT / 2];
const NO_JOLT: number[] = [];

export function Rig({ focusId, fx, rival, rest, theme, api, labels, priority }: {
  focusId: string | null;
  fx: FxEvent | null;
  rival: boolean; // izlenen olay rakibin seferi: bitince oyuncunun baktığı yere dönülür
  rest: boolean; // sıra oyuncuda
  theme: MapTheme;
  api: RefObject<MapApi | null>;
  labels: RefObject<(HTMLDivElement | null)[]>;
  priority: (id: string) => number;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<Controls>(null);
  const goal = useRef({ on: false, x: 0, z: 0, d: 0 });
  const placed = useRef(REGIONS.map(() => ({ x: 0, y: 0, w: 0, h: 0 })));
  const order = useRef<number[]>([]);
  /** Adların son yerleştirildiği bakış; kamera kıpırdamadıysa yeniden yerleştirilmezler. */
  const looked = useRef({ stale: true, x: 0, y: 0, z: 0, tilt: 0, sx: 0, sy: 0, zoom: 0, w: 0, h: 0 });
  const boxes = useRef(REGIONS.map(() => ({ w: 0, h: 0 })));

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
  const shot = useRef<Shot | null>(null);
  const back = useRef(0); // olay bitince dönülecek uzaklık; 0 ise dönülmez
  const home = useRef<{ x: number; z: number; d: number } | null>(null); // rakip seferlerinden önce oyuncunun baktığı yer
  const touched = useRef(-HANDS_OFF_MS);
  const onStart = useCallback(() => { goal.current.on = false; shot.current = null; back.current = 0; home.current = null; touched.current = performance.now(); }, []);

  // Savaş anı: kamera birliğin peşinden hedefe süzülür, olay bitince eski uzaklığına çekilir
  useEffect(() => {
    const c = controls.current;
    if (!c || !inited.current) return;
    if (!fx) {
      if (back.current) go(goal.current.on ? goal.current.x : c.target.x, goal.current.on ? goal.current.z : c.target.z, back.current);
      back.current = 0;
      return;
    }
    const to = REGION_MAP[fx.regionId];
    const from = fx.fromId && fx.fromId !== fx.regionId ? REGION_MAP[fx.fromId] : null;
    const walk = !!from && walks(fx);
    const calm = reduced();
    const now = goal.current.on ? goal.current.d : c.getDistance();
    const length = from ? Math.hypot(to.cx - from.cx, to.cy - from.cy) : 0;
    let d = Math.min(now, Math.max(NEAR_D * 1.3, length * 2.1));
    let low = 0;
    if (rival) {
      if (performance.now() - touched.current < HANDS_OFF_MS) { shot.current = null; return; }
      home.current ??= { x: goal.current.on ? goal.current.x : c.target.x, z: goal.current.on ? goal.current.z : c.target.z, d: now };
      d = Math.min(homeD, Math.max(homeD * 0.54, length * 2.3)); // art arda seferlerde yakınlık değişip durmasın
      low = d * SPAN * 0.16; // alttaki soru kartı hedefin üstünü örtmesin
    }
    const [x, z] = [toX(to.cx), toZ(to.cy) + low];
    shot.current = {
      at: performance.now(), calm, walk: walk && !calm, x1: x, z1: z, x0: walk ? toX(from!.cx) : x, z0: walk ? toZ(from!.cy) + low : z,
      // Başkentte önce sur patlar, ardından sancak saplanır
      jolts: fx.kind === 'breach' ? [FLIGHT] : fx.kind === 'capital' ? [walk ? TRAVEL : 0, plantAt(fx)] : plantAt(fx) >= 0 ? [plantAt(fx)] : [],
    };
    if (!rival && !back.current) back.current = now;
    go(shot.current.x0, shot.current.z0, d);
  }, [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sıra oyuncuya gelince kamera, rakipler oynamadan önce baktığı yere döner
  useEffect(() => {
    if (!rest || fx || !home.current) return;
    const { x, z, d } = home.current;
    home.current = null;
    go(x, z, d);
  }, [rest, !fx]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (shot.current) return; // kamera savaşı izliyor, zaten oraya gidiyor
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
    // Harita kapanmadan yeni bölüme geçilince bölüm dışında kalan adlar eski yerinde asılı kalmasın
    const live = new Set(order.current);
    labels.current.forEach((el, i) => {
      if (!el) return;
      if (!live.has(i)) el.style.visibility = 'hidden';
      boxes.current[i].w = Number(el.dataset.w);
      boxes.current[i].h = Number(el.dataset.h);
    });
    looked.current.stale = true;
    invalidate();
  }, [priority, invalidate, labels]);

  useFrame(({ scene }, delta) => {
    const c = controls.current;
    if (!c) return;
    const now = performance.now();

    const g = goal.current;
    const film = shot.current;
    let bobX = 0;
    let bobY = 0;
    let punch = 0; // çarpma anında görüntü bir an öne atılır
    if (film) {
      const at = (now - film.at) / 1000;
      const k = Math.min(1, at / TRAVEL);
      if (film.walk && k < 1) {
        g.x = film.x0 + (film.x1 - film.x0) * k;
        g.z = film.z0 + (film.z1 - film.z0) * k;
        g.on = true;
        const step = at * Math.PI * MOTION.stepsPerSecond;
        const ease = Math.min(1, at * 4, (1 - k) * 5);
        bobY = Math.abs(Math.sin(step)) * MOTION.stepBobAmplitude * ease;
        bobX = Math.sin(step) * MOTION.stepBobAmplitude * 0.45 * ease;
      }
      for (const jolt of film.calm ? NO_JOLT : film.jolts) {
        const hit = at - jolt;
        if (hit <= 0 || hit > 0.6) continue;
        const power = Math.exp(-hit * 8) * 13 * MOTION.conquerSlamForce;
        punch = Math.max(punch, Math.exp(-hit * 9) * 0.035 * MOTION.conquerSlamForce);
        bobY += Math.sin(hit * 62) * power;
        bobX += Math.sin(hit * 47 + 1) * power * 0.6;
      }
      if (at > 3.4) shot.current = null;
      else invalidate();
    }
    // Adım ve sarsıntı görüntüyü kaydırır, kameranın yerini değiştirmez: birikip haritayı kaydıramaz
    if (bobX || bobY || punch) camera.setViewOffset(size.width, size.height, bobX + (size.width * punch) / 2, bobY + (size.height * punch) / 2, size.width * (1 - punch), size.height * (1 - punch));
    else if (camera.view?.enabled) camera.clearViewOffset();
    if (g.on) {
      const k = 1 - Math.exp(-Math.min(delta * 1000, 50) / 110);
      shift.set((g.x - c.target.x) * k, 0, (g.z - c.target.z) * k);
      const d0 = c.getDistance();
      const d = d0 + (g.d - d0) * k;
      c.target.add(shift);
      camera.position.add(shift).sub(c.target).multiplyScalar(d / d0).add(c.target);
      if (Math.abs(g.d - d) < 1.5 && Math.abs(g.x - c.target.x) + Math.abs(g.z - c.target.z) < 1) g.on = false;
      invalidate();
    }
    // Harita ekranın dışına kaçmasın
    shift.set(Math.min(MX, Math.max(-MX, c.target.x)) - c.target.x, -c.target.y, Math.min(MZ, Math.max(-MZ, c.target.z)) - c.target.z);
    if (shift.lengthSq() > 0) { c.target.add(shift); camera.position.add(shift); }
    // Yakında eğik, uzakta kuşbakışı
    const tilt = tiltAt(c.getDistance());
    c.minPolarAngle = c.maxPolarAngle = tilt;
    if (Math.abs(c.getPolarAngle() - tilt) > 0.002) invalidate();
    camera.updateMatrixWorld();
    // Yakında, eğik bakışta uzak topraklar temanın sisine karışır
    if (scene.fog) { const f = scene.fog as Fog; const d = c.getDistance(); f.near = d * 1.18; f.far = d * (theme.table ? 4.2 : 3.1); }

    // Yazılar: önemliden önemsize yerleştirilir, üst üste binen gizlenir
    const seen = looked.current;
    const p0 = camera.position;
    const q0 = camera.quaternion.x;
    const view = camera.projectionMatrix.elements;
    if (!seen.stale && p0.x === seen.x && p0.y === seen.y && p0.z === seen.z && q0 === seen.tilt && view[8] === seen.sx && view[9] === seen.sy && view[5] === seen.zoom && size.width === seen.w && size.height === seen.h) return;
    seen.stale = false;
    seen.x = p0.x; seen.y = p0.y; seen.z = p0.z; seen.tilt = q0; seen.sx = view[8]; seen.sy = view[9]; seen.zoom = view[5]; seen.w = size.width; seen.h = size.height;
    const els = labels.current;
    let n = 0;
    for (const i of order.current) {
      const el = els[i];
      if (!el) continue;
      v.set(SPOTS[i].x, 0, SPOTS[i].z).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      let show = v.z < 1 && x > -40 && y > -30 && x < size.width + 40 && y < size.height + 30;
      const p = placed.current[n];
      p.w = boxes.current[i].w;
      p.h = boxes.current[i].h;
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
