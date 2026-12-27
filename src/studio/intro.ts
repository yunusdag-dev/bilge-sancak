/**
 * Yolgezer Yazılım'ın açılış imzası: gece dağların arasında ilerleyen ışık yol ayrımına gelir, ikiye ayrılır;
 * kamera yükselince yol ayrımının bir "Y" olduğu görülür.
 *
 * Oyundan bağımsızdır ve yalnızca three ister; sonraki oyunlara `src/studio` klasörü olduğu gibi kopyalanır.
 *   const stop = playRoad(kutu, { onReveal: yazilariGoster });   // stop(): sahneyi kapatır, belleği boşaltır
 */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, MaxEquation, Mesh, PerspectiveCamera, PlaneGeometry, Points,
  Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';

/** Saniye cinsinden akış: ışık çatala varır, kollar biter, harf parlar. */
export const BEATS = { fork: 1.75, arms: 2.9, reveal: 3.0 };
const FOV = 45;
const STEM = 78; // yolun başı; çatal z=0'da
const TIP: [number, number] = [21, -34]; // sağ kolun ucu; sol kol aynası

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Gövde baştan kıvrılır, çatala yaklaşırken düzleşir: yukarıdan bakınca harf temiz okunur. */
const stemX = (z: number) => Math.sin((z - 30) * 0.13) * 3.6 * smooth(26, 58, z);
/** Kol: çataldan yukarı doğru çıkıp dışa açılan yay. */
const arm = (t: number, side: number): [number, number] => {
  const u = 1 - t;
  return [side * (2 * u * t * 3 + t * t * TIP[0]), 2 * u * t * -9 + t * t * TIP[1]];
};
const ROAD: [number, number][] = [
  ...Array.from({ length: 40 }, (_, i): [number, number] => { const z = STEM * (1 - i / 39); return [stemX(z), z]; }),
  ...[-1, 1].flatMap((s) => Array.from({ length: 16 }, (_, i) => arm((i + 1) / 16, s))),
];

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
/** Yol bir vadidir; ondan uzaklaştıkça sırtlar yükselir, ufukta dağa döner. */
function height(x: number, z: number) {
  let d = Infinity;
  for (const [a, b] of ROAD) d = Math.min(d, Math.hypot(x - a, z - b));
  const ridge = (f: number, o: number) => 1 - Math.abs(noise(x * f + o, z * f + o) * 2 - 1);
  const rough = ridge(0.035, 7) * 0.62 + ridge(0.085, 31) * 0.27 + noise(x * 0.24, z * 0.24) * 0.11;
  return rough * rough * (9 * smooth(3, 26, d) + 26 * smooth(18, 95, d)) + 0.35 * noise(x * 0.4, z * 0.4) * smooth(1, 4, d);
}

/** Yol şeridi. aAlong: başlangıçtan bu noktaya kadar gidilen yol; aSide: şeridin enine konumu. */
function roadStrip(points: [number, number][], from: number, width: number): { geometry: BufferGeometry; end: number } {
  const pos: number[] = []; const along: number[] = []; const side: number[] = []; const index: number[] = [];
  let run = from;
  points.forEach(([x, z], i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    if (i) run += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    for (const s of [-1, 1]) { pos.push(x + nx * s * width, 0.5, z + nz * s * width); along.push(run); side.push(s); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geometry.setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 1));
  geometry.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1));
  geometry.setIndex(index);
  return { geometry, end: run };
}

/** Sahneyi kurar ve oynatır. WebGL yoksa hata fırlatır; çağıran sade görünüme döner. */
export function playRoad(box: HTMLElement, { onReveal }: { onReveal: () => void }): () => void {
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  renderer.setClearColor('#060d1c');
  box.appendChild(renderer.domElement);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 900);

  // Renkler ekranda görüneceği gibi yazılır; gölgelendiriciler renk uzayı çevirmez
  const u = {
    uA: { value: new Vector3(0, 0, STEM) }, uB: { value: new Vector3(0, 0, STEM) }, // iki kolda ilerleyen ışıklar
    uHead: { value: 0 }, uFork: { value: 0 }, uUp: { value: 0 }, uWave: { value: -10 }, uFlash: { value: 0 }, uTime: { value: 0 },
    uNight: { value: new Color().setRGB(0.024, 0.051, 0.11) }, uRes: { value: new Vector2(1, 1) },
  };

  // Arazi: haritacı çizgileri (eş yükselti) ve gezginin ışığıyla aydınlanan yamaçlar
  const land = new PlaneGeometry(340, 330, 150, 150).rotateX(-Math.PI / 2).translate(0, 0, -20);
  const p = land.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  land.computeVertexNormals();
  const landMat = new ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying float vD;
      void main() { vP = position; vN = normal; vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 uA, uB, uNight; uniform float uUp, uWave, uFlash; varying vec3 vP; varying vec3 vN; varying float vD;
      void main() {
        vec3 n = normalize(vN);
        vec3 col = mix(vec3(.026,.062,.12), vec3(.08,.17,.26), clamp(vP.y / 20., 0., 1.));
        col += vec3(.13,.25,.38) * pow(max(dot(n, normalize(vec3(-.55,.5,-.65))), 0.), 2.) * .9;
        float h = vP.y * .52;
        float line = 1. - smoothstep(0., 1.3, abs(fract(h - .5) - .5) / max(fwidth(h), 1e-4));
        line *= smoothstep(.6, 1.6, vP.y) * (1. - smoothstep(.35, .8, fwidth(h)));
        float d = length(vP.xz), ring = exp(-pow((d - uWave) / 9., 2.)) * step(0., uWave) * exp(-uWave / 90.);
        col += vec3(.16,.42,.52) * line * (.75 - .1 * uUp) + vec3(1.,.66,.28) * (line * 1.1 + .1) * ring;
        float a = distance(vP.xz, uA.xz), b = distance(vP.xz, uB.xz);
        float glow = 1. / (1. + a * a * .035) + 1. / (1. + b * b * .035) * step(.1, distance(uA.xz, uB.xz));
        float facing = .35 + .65 * max(dot(n, normalize(mix(uA, uB, step(b, a)) + vec3(0., 3., 0.) - vP)), 0.);
        col += vec3(1.,.55,.2) * glow * facing * mix(.5, .7, uUp);
        float haze = 1. - exp(-pow(vD * mix(.0135, 0., uUp), 1.7));
        col = mix(col, mix(vec3(.07,.10,.17), vec3(.36,.19,.11), smoothstep(-40., -190., vP.z) * .8), haze);
        float vign = smoothstep(150., 60., length(vP.xz - vec2(0., 12.)));
        gl_FragColor = vec4(mix(col, uNight, (1. - vign) * uUp), 1.);
      }`,
  });
  scene.add(new Mesh(land, landMat));

  // Gökyüzü: ufukta ilk ışık
  const sky = new SphereGeometry(420, 32, 20);
  const skyMat = new ShaderMaterial({
    uniforms: u, side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uNight; varying vec3 vP;
      void main() {
        float up = max(vP.y, 0.), front = pow(max(-vP.z, 0.), 5.);
        vec3 col = mix(vec3(.05,.10,.19), uNight, smoothstep(0., .5, up));
        col += (vec3(.95,.42,.14) * exp(-up * 15.) + vec3(.32,.13,.2) * exp(-up * 6.)) * front;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  scene.add(new Mesh(sky, skyMat));

  const starPos = new Float32Array(420 * 3);
  for (let i = 0; i < 420; i++) {
    const [a, y] = [hash(i, 1) * Math.PI * 2, 0.09 + hash(i, 2) * 0.85];
    const r = Math.sqrt(1 - y * y) * 400;
    starPos.set([Math.cos(a) * r, y * 400, Math.sin(a) * r], i * 3);
  }
  const stars = new BufferGeometry().setAttribute('position', new BufferAttribute(starPos, 3));
  const starMat = new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `uniform float uTime; varying float vA;
      void main() { float s = fract(position.x * 12.9898 + position.z * 4.1414); vA = .35 + .5 * s + .15 * sin(uTime * (2. + s * 3.) + s * 40.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = 1.5 + s * 2.; }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(vec3(.8,.9,1.) * vA * smoothstep(.5, .1, distance(gl_PointCoord, vec2(.5))), 1.); }',
  });
  scene.add(new Points(stars, starMat));

  // Yol: başı ışığın geçtiği yerde yanar, geride köz gibi kalır
  const roadMat = new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide,
    blending: CustomBlending, blendEquation: MaxEquation, // kolların gövdeye bindiği yer iki kat parlamaz
    vertexShader: 'attribute float aAlong, aSide; varying float vS, vA; varying vec3 vP; void main() { vS = aSide; vA = aAlong; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uHead, uFlash, uUp; varying float vS, vA; varying vec3 vP;
      void main() {
        float lit = smoothstep(uHead, uHead - 1.5, vA), hot = exp(-max(uHead - vA, 0.) * .16);
        float w = mix(2.6, 1., uUp); // alçaktan uçarken yol ince, tepeden bakınca harf kadar kalın
        float core = exp(-pow(vS * 5.2 * w, 2.)), halo = max(exp(-pow(vS * 2.1 * w, 2.)) - .013, 0.) * mix(.55, 1., uUp);
        float keep = mix(1., smoothstep(39., 26., vP.z), uUp);
        vec3 col = vec3(1.,.93,.78) * core * (.85 + hot * .6 + uFlash * .8) + vec3(1.,.52,.16) * halo * (.42 + hot * .5 + uFlash * .7);
        gl_FragColor = vec4(col * lit * keep, 1.);
      }`,
  });
  const WIDTH = 3.6;
  const stem = roadStrip(Array.from({ length: 90 }, (_, i): [number, number] => { const z = STEM * (1 - i / 89); return [stemX(z), z]; }), 0, WIDTH);
  const LAP = 4; // kollar gövdenin içinden başlar: çatalda ek yeri görünmez
  const arms = [-1, 1].map((s) => roadStrip([[0, LAP], [0, LAP / 2], ...Array.from({ length: 44 }, (_, i) => arm(i / 43, s))], stem.end - LAP, WIDTH));
  for (const r of [stem, ...arms]) scene.add(new Mesh(r.geometry, roadMat));

  // Gezginin ışığı: gövdede bir, çataldan sonra iki
  const lampGeo = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
  const lampMat = new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: 'uniform vec2 uRes; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(uRes.y * 6.5 / -m.z, uRes.y * .3); }',
    fragmentShader: `uniform float uFork, uUp; void main() { float d = distance(gl_PointCoord, vec2(.5)) * 2.; float g = pow(max(1. - d, 0.), 3.);
      gl_FragColor = vec4((vec3(1.,.6,.24) * g + vec3(1.,.95,.85) * smoothstep(.17, .05, d)) * (1. - uFork), 1.); }`,
  });
  const lamps = new Points(lampGeo, lampMat);
  lamps.frustumCulled = false;
  scene.add(lamps);

  let aspect = 1;
  const resize = () => {
    const [w, h] = [box.clientWidth || 1, box.clientHeight || 1];
    renderer.setSize(w, h);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    u.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
  };
  resize();
  const watcher = new ResizeObserver(resize);
  watcher.observe(box);

  const eye = new Vector3(); const at = new Vector3();
  const place = (t: number) => {
    // Işığın yolu: gövdeyi hızlanarak geçer, kollarda yavaşlayarak durur
    const s = smooth(-0.35, BEATS.fork + 0.25, t) / smooth(-0.35, BEATS.fork + 0.25, BEATS.fork);
    const k = 1 - (1 - clamp01((t - BEATS.fork) / (BEATS.arms - BEATS.fork))) ** 2.2;
    const z = STEM * (1 - Math.min(1, s));
    u.uHead.value = k > 0 ? mix(stem.end, arms[0].end + 2, k) : stem.end * Math.min(1, s);
    const [l, r] = k > 0 ? [arm(k, -1), arm(k, 1)] : [[stemX(z), z], [stemX(z), z]];
    u.uA.value.set(l[0], 1, l[1]);
    u.uB.value.set(r[0], 1, r[1]);
    (lampGeo.attributes.position as BufferAttribute).setXYZ(0, l[0], 1.2, l[1]).setXYZ(1, r[0], 1.2, r[1]).needsUpdate = true;
    u.uFork.value = smooth(BEATS.arms, BEATS.arms + 0.5, t);
    u.uWave.value = t < BEATS.reveal - 0.15 ? -10 : (t - BEATS.reveal + 0.15) * 62;
    u.uFlash.value = t < BEATS.reveal - 0.15 ? 0 : smooth(BEATS.reveal - 0.15, BEATS.reveal + 0.1, t) * Math.exp(-(t - BEATS.reveal) * 1.8);
    u.uTime.value = t;

    // Kamera: ışığın peşinde alçaktan uçar, çatalda yükselip harfe tepeden bakar; sonra çok yavaş uzaklaşır
    const rise = smooth(BEATS.fork - 0.35, BEATS.reveal + 0.35, t);
    u.uUp.value = smooth(0.35, 0.95, rise);
    const far = Math.max(76 / (2 * Math.tan((FOV * Math.PI) / 360) * aspect), 138) * (1 + 0.03 * Math.max(0, t - BEATS.reveal));
    const drop = far * 0.42; // harf ekranın üst yarısına oturur, altı yazılara kalır
    const cz = z + 17 - Math.max(0, t - BEATS.fork) * 8;
    eye.set(mix(stemX(z + 13), 0, rise), mix(6.4, far, rise * rise), mix(cz, drop * 0.33 + 24, rise));
    at.set(mix(stemX(z) * 0.85, 0, rise), mix(3.4, 0, rise), mix(z - 16, drop * 0.33, rise));
    camera.position.copy(eye);
    camera.lookAt(at);
  };

  let t = 0;
  let last = performance.now();
  let frames = 0;
  let told = false;
  let frame = 0;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    // İlk kareler hazırlık yüzünden takılır, sahneyi atlatmasın; sonrası gerçek saattir, yavaş telefonda da süre uzamaz
    t += Math.min(++frames < 6 ? 0.03 : 0.4, Math.max(0, (now - last) / 1000));
    last = now;
    place(t);
    renderer.render(scene, camera);
    if (!told && t >= BEATS.reveal) { told = true; onReveal(); }
  };
  place(0);
  renderer.render(scene, camera);
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    watcher.disconnect();
    for (const g of [land, sky, stars, lampGeo, stem.geometry, ...arms.map((a) => a.geometry)]) g.dispose();
    for (const m of [landMat, skyMat, starMat, roadMat, lampMat]) m.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // oyunun kendi 3D sahnesine yer açılsın
    renderer.domElement.remove();
  };
}
