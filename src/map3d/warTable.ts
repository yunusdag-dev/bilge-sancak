/** Giriş ekranı: mum ışığında sefer masası. Yalnız three kullanır; kareleri MenuScene ister. */
import {
  ACESFilmicToneMapping, AdditiveBlending, AnimationMixer, BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry,
  DoubleSide, Float32BufferAttribute, Fog, Group, InstancedMesh, LoopOnce, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, PointLight, Points, PointsMaterial, Raycaster, RepeatWrapping, Scene, SphereGeometry, SpotLight, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader, TorusGeometry,
  Vector2, Vector3, WebGLRenderer, type AnimationAction, type AnimationClip, type SkinnedMesh, type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BANNERS } from '../data/banners';
import { Pace, SHARPNESS } from './quality';

const BASE = import.meta.env.BASE_URL;
const MAP_RATIO = 1709 / 1600; // public/menu/harita.webp
const BUSY_MS = 20_000; // girişten ve dokunuştan sonra bu süre tam hız, ardından saniyede 30 kare
let step = 0; // bu açılışta telefonun kaldırdığı keskinlik basamağı

/** Dik ekranda yay, yan ekranda daha geniş yay: [devlet, sağ, ileri, dönüş, boy] */
type Seat = [string, number, number, number, number];
const TALL: Seat[] = [['france', -1.4, 0.45, 0.4, 1.2], ['habsburg', 0, -1.3, 0, 1.5], ['ottoman', -0.47, -0.1, 0.06, 1.2], ['mamluk', 0.47, -0.1, -0.06, 1.2], ['safavid', 1.14, -1.05, -0.16, 1.42], ['russia', 1.4, 0.45, -0.4, 1.2]];
const WIDE: Seat[] = [['france', -2.2, 0.75, 0.45, 1.2], ['habsburg', -1.5, -0.1, 0.25, 1.2], ['ottoman', -0.52, -0.55, 0.06, 1.24], ['mamluk', 0.52, -0.55, -0.06, 1.24], ['safavid', 1.5, -0.1, -0.25, 1.2], ['russia', 2.2, 0.75, -0.45, 1.2]];

const merge = (list: BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));

function soft(size: number, stops: [number, string][]): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [k, v] of stops) g.addColorStop(k, v);
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Mum alevi: üst üste binen yumuşak damlalar */
function flameTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 384;
  const x = c.getContext('2d')!;
  x.scale(3, 3);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const k = i / 40;
    const r = Math.sin(Math.min(1, k * 4 + 0.3) * 1.57) * (1 - k) * 20 + 2;
    const y = 112 - k * 96;
    const g = x.createRadialGradient(32, y, 0, 32, y, r);
    g.addColorStop(0, `rgba(255,${Math.round(225 - k * 90)},${Math.round(150 - k * 110)},.34)`);
    g.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 128);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

interface Unit { id: string; group: Group; mixer: AnimationMixer; idle: AnimationAction; cheer: AnimationAction; flag: Mesh; rest: Float32Array; turn: number }

export interface WarTable {
  /** Dokunulan komutanın devleti; boş yere dokunulduysa null */
  pick: (x: number, y: number) => string | null;
  /** Komutan sevinir ve bir adım öne çıkar */
  cheer: (id: string) => void;
  look: (x: number, y: number) => void;
  resize: () => void;
  run: (on: boolean) => void;
  dispose: () => void;
}

/** Dosyalar inip ilk kare çizilince çözülür; yarıda bırakılırsa null döner. */
export async function openWarTable(canvas: HTMLCanvasElement, signal: AbortSignal, onSlow: () => void): Promise<WarTable | null> {
  const load = new TextureLoader();
  const image = async (url: string) => {
    const t = await load.loadAsync(url);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const [gltf, mapTexture, wood, ...flags] = await Promise.all([
    new GLTFLoader().loadAsync(`${BASE}models/piyonlar.glb`),
    image(`${BASE}menu/harita.webp`),
    image(`${BASE}menu/masa.webp`),
    ...BANNERS.map((b) => flagTexture(b.id)),
  ]);
  if (signal.aborted) return null;

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // figürler neredeyse duruyor: gölge yalnızca gerektiğinde yenilenir
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene();
  scene.background = new Color('#0b0706');
  scene.fog = new Fog('#0f0907', 11, 24);
  const camera = new PerspectiveCamera(46, 1, 0.5, 40);

  // Altının ve zırhın parlaması için küçük ışık küreleri
  const studio = new Scene();
  studio.background = new Color('#1a0f0a');
  for (const [c, x, y, z, r] of [['#ffb066', -5, 4, 3, 2.2], ['#ffa050', 5, 5, 1, 1.6], ['#5a78c8', 0, 7, -6, 2.6], ['#ffcf90', 0, 8, 5, 2.4]] as const) {
    const m = new Mesh(new SphereGeometry(r, 12, 8), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(4) }));
    m.position.set(x, y, z);
    studio.add(m);
  }
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(studio, 0.05).texture;
  scene.environmentIntensity = 0.55;
  pm.dispose();

  const gold = new MeshStandardMaterial({ color: '#b98430', metalness: 1, roughness: 0.42 });
  const add = <T extends Object3D>(o: T, cast = false, receive = false) => { o.castShadow = cast; o.receiveShadow = receive; scene.add(o); return o; };

  // Masa, duvar, ay ışığı alan kemerli pencereler
  wood.wrapS = wood.wrapT = RepeatWrapping;
  wood.repeat.set(3, 3);
  add(new Mesh(new BoxGeometry(18, 0.35, 12).translate(0, -0.18, 2), new MeshStandardMaterial({ map: wood, roughness: 0.55, color: '#c79a78' })), false, true);
  const wall = new MeshStandardMaterial({ color: '#2b2019', roughness: 0.95 });
  add(new Mesh(new BoxGeometry(30, 14, 0.5).translate(0, 5, -7.5), wall));
  const bricks: BufferGeometry[] = [];
  for (let r = 0; r < 14; r++) for (let k = 0; k < 14; k++) bricks.push(new BoxGeometry(1.5, 0.6, 0.12).translate((k - 6.5) * 1.62 + (r % 2 ? 0.8 : 0), r * 0.72, -7.2 + ((r * 7 + k * 5) % 5) * 0.012));
  add(new Mesh(merge(bricks), new MeshStandardMaterial({ color: '#3f342c', roughness: 0.95 })));
  const night = new MeshBasicMaterial({ color: '#16244a', fog: false });
  const bars: BufferGeometry[] = [];
  for (const x of [-4.6, -1.72, 1.72, 4.6]) {
    add(new Mesh(new PlaneGeometry(1.24, 2.2).translate(x, 3.6, -7.05), night));
    add(new Mesh(new CylinderGeometry(0.62, 0.62, 0.01, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(x, 4.7, -7.05), night));
    for (const y of [0.55, 1.25, 1.95]) bars.push(new BoxGeometry(1.24, 0.05, 0.05).translate(x, 2.5 + y, -7));
    bars.push(new BoxGeometry(0.05, 2.8, 0.05).translate(x, 3.9, -7));
  }
  add(new Mesh(merge(bars), new MeshBasicMaterial({ color: '#07060a', fog: false })));

  // Harita: köşeleri hafif kıvrık parşömen
  const map = new Mesh(new PlaneGeometry(1, MAP_RATIO, 40, 40).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: mapTexture, color: '#d8c8b0', alphaTest: 0.5, side: DoubleSide, roughness: 0.86 }));
  const mp = map.geometry.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i) * 2;
    const z = (mp.getZ(i) / MAP_RATIO) * 2;
    mp.setY(i, 0.004 + Math.abs(x * z) ** 5 * 0.07 + Math.sin(x * 5 + z * 3) * 0.0016 + Math.abs(z) ** 14 * 0.022);
  }
  map.geometry.computeVertexNormals();
  map.position.z = 0.55;
  add(map, true, true);

  // Komutanlar: döküm kaide üstünde, arkalarında sancakları
  const clip = (n: string) => gltf.animations.find((a) => a.name === n) as AnimationClip;
  const pole = new MeshStandardMaterial({ color: '#3d2513', roughness: 0.7 });
  const plinth = merge([new CylinderGeometry(0.4, 0.47, 0.1, 64).translate(0, 0.05, 0), new CylinderGeometry(0.36, 0.4, 0.04, 64).translate(0, 0.11, 0)]);
  const units: Unit[] = BANNERS.map((b, i) => {
    const root = clone(gltf.scene);
    for (const o of BANNERS) if (o.id !== b.id) root.getObjectByName(o.id)?.removeFromParent();
    const mesh = root.getObjectByName(b.id) as SkinnedMesh;
    const team = { value: new Color(b.color) };
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.12 });
    m.onBeforeCompile = (s) => {
      s.uniforms.team = team;
      s.vertexShader = `uniform vec3 team;\n${s.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color.rgb * mix(vec3(1.), team, color.a), 1.);')}`;
    };
    m.customProgramCacheKey = () => 'komutan';
    mesh.material = m;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const mixer = new AnimationMixer(root);
    const idle = mixer.clipAction(clip('dur'));
    const cheer = mixer.clipAction(clip('sevin')).setLoop(LoopOnce, 1);
    idle.play();
    mixer.setTime(i * 0.31);
    const group = new Group();
    root.position.y = 0.13;
    const base = new Mesh(plinth, gold);
    base.castShadow = base.receiveShadow = true;
    // Sancak: direk 7 birim, küçültülerek konur
    const cloth = new PlaneGeometry(0.75, 0.5, 26, 12).translate(0.375, 0, 0);
    const flag = new Mesh(cloth, new MeshStandardMaterial({ map: flags[i], side: DoubleSide, roughness: 0.8, emissiveMap: flags[i], emissive: '#ffffff', emissiveIntensity: 0.12 }));
    flag.castShadow = true;
    group.add(root, base);
    scene.add(group);
    return { id: b.id, group, mixer, idle, cheer, flag, rest: (cloth.attributes.position.array as Float32Array).slice(), turn: 0 };
  });
  // Model boyu bir kez ölçülür: hepsi aynı iskelet
  const headY = (() => {
    const b = units[0].group.children[0].getObjectByName('head')!;
    units[0].group.updateMatrixWorld(true);
    return b.getWorldPosition(new Vector3()).y - 0.13;
  })();
  const poles = units.map((u) => {
    const g = new Group();
    const tall = u.id === 'habsburg' || u.id === 'safavid' ? 2.03 : 1.83;
    const stick = new Mesh(new CylinderGeometry(0.019, 0.025, tall, 8).translate(0, tall / 2, 0), pole);
    stick.castShadow = true;
    const tip = new Mesh(merge([new SphereGeometry(0.05, 14, 10).translate(0, tall + 0.03, 0), new ConeGeometry(0.03, 0.15, 10).translate(0, tall + 0.14, 0)]), gold);
    u.flag.position.set(0, tall - 0.34, 0);
    g.add(stick, tip, u.flag);
    scene.add(g);
    return g;
  });

  // Mumlar
  const fire = flameTexture();
  const glow = soft(256, [[0, 'rgba(255,190,110,.9)'], [0.25, 'rgba(255,140,50,.32)'], [1, 'rgba(255,110,20,0)']]);
  const wax = new MeshStandardMaterial({ color: '#f0dcb4', roughness: 0.55, emissive: '#ff8a30', emissiveIntensity: 0.16 });
  const candles = [[0, 0.42, 0.12, 1], [1, 1.25, 0.15, 0], [2, 0.8, 0.15, 0], [3, 0.34, 0.12, 1], [4, 1.1, 0.15, 0], [5, 0.7, 0.15, 0]].map(([n, tall, r, lit]) => {
    const g = new Group();
    const body = new Mesh(merge([
      new CylinderGeometry(r, r * 1.08, tall, 36).translate(0, tall / 2, 0), new CylinderGeometry(r * 1.5, r * 1.8, 0.05, 20).translate(0, 0.025, 0),
      ...Array.from({ length: 6 }, (_, i) => new CapsuleGeometry(r * 0.16, tall * (0.2 + ((i * 3) % 5) * 0.07), 3, 6).translate(Math.cos(i * 1.05) * r, tall * (0.56 + ((i * 2) % 3) * 0.07), Math.sin(i * 1.05) * r)),
    ]), wax);
    body.castShadow = !!lit;
    const flame = new Sprite(new SpriteMaterial({ map: fire, blending: AdditiveBlending, depthWrite: false, color: new Color(1.8, 1.5, 1.2), fog: false }));
    flame.position.y = tall + 0.17;
    const halo = new Sprite(new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.y = tall + 0.14;
    g.add(body, flame, halo);
    let light: PointLight | null = null;
    if (lit) { light = new PointLight('#ff9a48', 5, 14, 1.7); light.position.y = tall + 0.35; g.add(light); }
    scene.add(g);
    return { g, flame, halo, light, n };
  });

  // Altınlar, tomarlar, haritaya saplı hançer
  const coins = new InstancedMesh(new CylinderGeometry(0.105, 0.105, 0.024, 32), gold, 52);
  coins.castShadow = coins.receiveShadow = true;
  scene.add(coins);
  const scrolls = [-1, 1].map((s) => {
    const m = new Mesh(merge([new CylinderGeometry(0.16, 0.16, 1.7, 32).rotateZ(Math.PI / 2), new TorusGeometry(0.165, 0.03, 6, 18).rotateY(Math.PI / 2)]), new MeshStandardMaterial({ color: '#dcc08a', roughness: 0.85 }));
    m.rotation.y = -0.45 * s;
    m.position.set(0, 0.17, -2.7);
    m.castShadow = true;
    scene.add(m);
    return m;
  });
  const dagger = new Group();
  dagger.add(
    new Mesh(new CylinderGeometry(0.062, 0.004, 0.62, 4).scale(1, 1, 0.32).translate(0, 0.31, 0), new MeshStandardMaterial({ color: '#dfe6ee', metalness: 1, roughness: 0.18 })),
    new Mesh(merge([new CapsuleGeometry(0.022, 0.3, 4, 10).rotateZ(Math.PI / 2).translate(0, 0.63, 0), new SphereGeometry(0.055, 16, 12).translate(0, 0.94, 0)]), gold),
    new Mesh(new CylinderGeometry(0.032, 0.036, 0.26, 12).translate(0, 0.78, 0), new MeshStandardMaterial({ color: '#4a1210', roughness: 0.5 })),
  );
  dagger.children.forEach((c) => { c.castShadow = true; });
  dagger.rotation.set(0.1, 0.3, -0.2);
  scene.add(dagger);

  // Işıklar: önden sıcak, arkadan ay
  const key = new SpotLight('#ffdcae', 29, 20, 0.62, 0.9, 1.5);
  key.position.set(0.6, 6.5, 8.5);
  key.target.position.set(0, 0.6, -0.3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  const moon = new SpotLight('#7f9df0', 60, 26, 0.7, 0.9, 1.3);
  moon.position.set(0, 8, -5.5);
  moon.target.position.set(0, 0, 0.5);
  const hearth = new PointLight('#ff8838', 18, 11, 1.6);
  hearth.position.set(0, 2.4, -5.6);
  scene.add(key, key.target, moon, moon.target, hearth);

  // Havada süzülen kor taneleri
  const N = 130;
  const embers = new Points(new BufferGeometry(), new PointsMaterial({ size: 0.055, map: glow, color: new Color(1.9, 1.1, 0.5), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  const seeds = Array.from({ length: N }, (_, i) => [((i * 0.618) % 1) * 7 - 3.5, ((i * 0.377) % 1) * 5.4, ((i * 0.241) % 1) * 7 - 4.5, 0.12 + ((i * 7) % 10) * 0.02]);
  embers.geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(N * 3), 3));
  embers.frustumCulled = false;
  scene.add(embers);

  const at = new Object3D();
  let wide = false;
  let span = 1;
  function arrange() {
    const seats = wide ? WIDE : TALL;
    const w = wide ? 1.55 : 1;
    for (const [id, x, z, turn, tall] of seats) {
      const i = units.findIndex((u) => u.id === id);
      const u = units[i];
      u.turn = turn;
      u.group.position.set(x, 0.03, z);
      u.group.rotation.y = turn;
      u.group.children[0].scale.setScalar((tall * 0.47) / headY); // şapkalı boy, baş kemiğinin yaklaşık iki katı
      poles[i].position.set(x + (x < 0 ? -0.5 : -0.2), 0.03, z - 0.4);
    }
    map.scale.setScalar(wide ? 6.6 : 4.7);
    const spots = [[-1.5, 1.75], [-1.95, -2.5], [-2.3, -2.9], [1.5, 1.75], [2, -2.6], [2.4, -2.9]];
    for (const c of candles) c.g.position.set(spots[c.n][0] * w, 0, spots[c.n][1]);
    scrolls.forEach((s, i) => { s.position.x = (i ? 2.55 : -2.6) * w; });
    dagger.position.set(0, -0.03, wide ? 0.55 : 0.85);
    for (let i = 0; i < coins.count; i++) {
      const pile = i < 34;
      const k = i % 4;
      const h = (n: number) => (((i * 0.618 + n * 0.37) % 1) + 1) % 1;
      at.position.set((pile ? [-1.12, -0.94, 0.95, 1.13][k] + (h(1) - 0.5) * 0.024 : (i % 2 ? 1 : -1) * (1.7 + h(2) * 0.8)) * w, pile ? 0.045 + Math.floor(i / 4) * 0.025 : 0.04, pile ? [2, 2.12, 2.02, 2.14][k] : 1.2 + h(3) * 1.3);
      at.rotation.set(0, h(4) * 6, 0);
      at.updateMatrix();
      coins.setMatrixAt(i, at.matrix);
    }
    coins.instanceMatrix.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  }

  const eye = { x: 0, y: 0, tx: 0, ty: 0 };
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const full = canvas.parentElement!.clientHeight; // tuval ekranın altını boş bırakır; bakış bütün ekrana göredir
    if (w < 2 || h < 2) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, SHARPNESS[step]));
    renderer.setSize(w, h, false);
    span = w / full;
    const now = span > 1.15;
    if (now !== wide || !coins.userData.set) { wide = now; coins.userData.set = true; arrange(); }
    // Dar ve uzun ekranda bütün komutanlar sığsın
    camera.fov = wide ? 34 : (Math.atan(Math.tan((23 * Math.PI) / 180) * Math.max(1, 0.45 / span, 760 / full)) * 360) / Math.PI;
    camera.aspect = span;
    camera.setViewOffset(w, full, wide ? w * 0.235 : 0, wide ? -full * 0.13 : Math.max(0, 850 - full) * 0.2, w, h);
    frame(true);
  }

  const cheering = new Map<string, number>();
  let last = performance.now();
  const born = last;
  function frame(still = false) {
    const now = performance.now();
    const dt = still ? 0 : Math.min(0.06, (now - last) / 1000);
    last = now;
    const t = (now - born) / 1000;
    eye.x += (eye.tx - eye.x) * Math.min(1, dt * 3);
    eye.y += (eye.ty - eye.y) * Math.min(1, dt * 3);
    camera.position.set(eye.x * 0.55 + Math.sin(t * 0.23) * 0.09, (wide ? 3.6 : 4.3) + eye.y * 0.25 + Math.sin(t * 0.31) * 0.04, wide ? 9.6 : 10.2);
    camera.lookAt(0, wide ? 0.7 : 0.95, 0);
    units.forEach((u, i) => {
      u.mixer.update(dt);
      const start = cheering.get(u.id);
      const k = start === undefined ? 0 : (now - start) / 1000;
      if (start !== undefined && k > 1.5) { cheering.delete(u.id); u.cheer.fadeOut(0.25); u.idle.reset().fadeIn(0.25).play(); renderer.shadowMap.needsUpdate = true; }
      const hop = start === undefined || k > 1.5 ? 0 : Math.sin((k / 1.5) * Math.PI);
      u.group.scale.setScalar(1 + hop * 0.12);
      if (hop) renderer.shadowMap.needsUpdate = true;
      const p = u.flag.geometry.attributes.position;
      const force = 1 + hop * 1.4;
      for (let v = 0; v < p.count; v++) {
        const x = u.rest[v * 3];
        const y = u.rest[v * 3 + 1];
        const far = x / 0.75;
        p.setXYZ(v, x * 0.95, y - far * far * 0.09 - Math.sin(far * 6 - t * 3 + i) * 0.018 * far, (Math.sin(far * 8 - t * 3.6 + i * 1.3 + y * 3) * 0.075 + Math.sin(far * 14 - t * 5 + i) * 0.022) * far * force);
      }
      p.needsUpdate = true;
      u.flag.geometry.computeVertexNormals();
    });
    for (const c of candles) {
      const f = 1 + Math.sin(t * 9 + c.n * 2.1) * 0.07 + Math.sin(t * 23 + c.n) * 0.05;
      c.flame.scale.set(0.19 * (2 - f), 0.4 * f, 1);
      c.halo.scale.setScalar(1.15 * f);
      if (c.light) c.light.intensity = 5 * f;
    }
    const e = embers.geometry.attributes.position;
    seeds.forEach(([x, y, z, v], i) => e.setXYZ(i, x + Math.sin(t * 0.5 + i) * 0.25, (y + t * v) % 5.6, z));
    e.needsUpdate = true;
    renderer.render(scene, camera);
  }

  // Tam hızda akarken ölçülür: yetişemeyen telefonda önce keskinlik iner, en sonda yerini hazır resme bırakır
  const pace = new Pace();
  let touched = performance.now();
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const quick = now - touched < BUSY_MS;
    if (now - last < (quick ? 10 : 30)) return; // 120 Hz ekranda iki karede bir
    frame();
    if (!quick) return pace.pause();
    const [verdict, steps] = pace.frame(now, step === SHARPNESS.length - 1 || window.devicePixelRatio <= SHARPNESS[SHARPNESS.length - 1]);
    if (verdict === 'down') { step = Math.min(SHARPNESS.length - 1, step + steps); pace.rest(now, 1000); resize(); }
    if (verdict === 'stuck') onSlow();
  };
  const run = (on: boolean) => {
    cancelAnimationFrame(raf);
    if (!on) return;
    last = touched = performance.now();
    pace.rest(last, 1500);
    raf = requestAnimationFrame(loop);
  };

  const ray = new Raycaster();
  const ndc = new Vector2();
  const spot = new Vector3();
  resize();
  return {
    pick: (px, py) => {
      const b = canvas.getBoundingClientRect();
      ndc.set(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2);
      ray.setFromCamera(ndc, camera);
      // İskeletli modele ışın atmak pahalı: gövdeye en yakın geçen komutan seçilir
      let best: string | null = null;
      let near = 0.42;
      for (const u of units) {
        const d = ray.ray.distanceToPoint(spot.copy(u.group.position).setY(0.75));
        if (d < near) { near = d; best = u.id; }
      }
      return best;
    },
    cheer: (id) => {
      const u = units.find((v) => v.id === id);
      if (!u) return;
      touched = performance.now();
      cheering.set(id, touched);
      u.idle.fadeOut(0.12);
      u.cheer.reset().fadeIn(0.12).play();
    },
    look: (x, y) => { eye.tx = x; eye.ty = y; },
    resize,
    run,
    dispose: () => {
      run(false);
      const seen = new Set<{ dispose: () => void }>([mapTexture, wood, fire, glow, ...flags]);
      scene.traverse((o) => {
        const m = o as Mesh;
        if (m.geometry) seen.add(m.geometry);
        if (m.material) for (const one of [m.material].flat()) seen.add(one);
        (o as SkinnedMesh).skeleton?.dispose();
      });
      seen.forEach((d) => d.dispose());
      scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // harita kendi çizimini açmadan ekran kartı boşalsın
    },
  };
}

/** SVG sancaklar ekran kartına keskin gitsin diye önce tuvale çizilir. */
async function flagTexture(id: string): Promise<Texture> {
  const im = new Image();
  im.src = `${BASE}flags/${id}.${id === 'russia' ? 'png' : 'svg'}`;
  await im.decode();
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 640;
  c.getContext('2d')!.drawImage(im, 0, 0, 960, 640);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
