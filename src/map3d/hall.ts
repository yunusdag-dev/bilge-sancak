/**
 * Giriş ekranının canlı resmi: Yunus DAĞ'ın tasarladığı salon (public/menu/salon.webp). Üç boyutlu model yoktur;
 * tek dörtgene çizilen resim gölgelendiricide canlanır: sancaklar dalgalanır, alevler titreyip çevresini aydınlatır,
 * pencerelerde bulut geçer, mumlardan kıvılcım yükselir. Kıpırdayan yerler salon-harita.webp'te: kırmızı sancak, yeşil gökyüzü.
 * Ölçülerin tamamı kaynak resmin pikselidir (756 × 1344).
 */
import { MENU_SHARPNESS, Pace } from './quality';

const BASE = import.meta.env.BASE_URL;
const HALL = { w: 756, h: 1344 };
/** Tuval resmin bu kadarını kaplar (index.css ile aynı); altı kıpırtısız masa tahtasıdır. */
const SHARE = 0.92;
const BUSY_MS = 20_000; // girişten ve dokunuştan sonra bu süre tam hız, ardından saniyede 30 kare
const CHEER_MS = 1500;

/** Alevler: x, y, boy, çevresini aydınlattığı yarıçap */
const FLAMES = [
  [57, 362, 15, 120], [377, 364, 15, 120], [699, 367, 15, 120],
  [94, 517, 13, 85], [56, 548, 8, 45], [14, 637, 10, 65], [61, 947, 13, 95],
  [680, 532, 13, 85], [721, 567, 11, 65], [747, 640, 10, 65], [691, 956, 13, 95],
] as const;

/** Komutanların gövdesi: [devlet, orta x, tepe, taban, yarı en]. Öndekiler önce yoklanır. */
const FIGURES = [
  ['france', 122, 625, 960, 82], ['russia', 640, 632, 965, 82], ['mamluk', 463, 595, 915, 74],
  ['ottoman', 280, 540, 905, 78], ['habsburg', 372, 515, 825, 58], ['safavid', 566, 515, 830, 56],
] as const;

const FACE_VERT = `#version 300 es
in vec2 at; out vec2 p; uniform float share;
void main(){ p = vec2(at.x, at.y * share) * vec2(756., 1344.); gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.); }`;

const FACE_FRAG = `#version 300 es
precision highp float;
in vec2 p; out vec4 color;
uniform sampler2D art, map; uniform float t, bottom; uniform vec2 look; uniform vec4 flame[11]; uniform vec3 fire[11]; uniform vec4 hero;
const vec2 SIZE = vec2(756., 1344.);
float hash(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  // Kenarda ve altta sıfırlanır: tuvalin bittiği yer altındaki resimle birebir örtüşür
  float hold = smoothstep(0., 34., p.x) * smoothstep(0., 34., 756. - p.x) * smoothstep(0., 90., bottom - p.y);
  // Eğince derinlik: uzaktaki duvar az, öndeki masa çok kayar
  vec2 q = p + look * hold * mix(-2.5, 5., smoothstep(380., 1000., p.y));
  vec4 m = texture(map, q / SIZE);
  float near = hero.w * exp(-dot((p - hero.xy) / vec2(150., 190.), (p - hero.xy) / vec2(150., 190.)));
  float w = m.r * (1. + near * .7);
  float a = q.x * .060 + q.y * .021 - t * 2.5, b = q.x * .105 - q.y * .034 - t * 3.9, c = q.x * .026 + t * .8;
  float gust = .8 + .2 * sin(t * .45) + .12 * sin(t * 1.13 + 1.7);
  q += w * gust * vec2(sin(a * .7 + 1.) * 1.7, sin(a) * 4.2 + sin(b) * 1.5 + sin(c) * 1.8);
  float light = 1. + w * gust * (cos(a) * .17 + cos(b) * .08);
  vec3 warm = vec3(0.);
  for (int i = 0; i < 11; i++) {
    vec2 d = p - flame[i].xy;
    float r2 = dot(d, d), k = r2 / (flame[i].w * flame[i].w);
    if (k > 4.) continue;
    float g = exp(-k * 1.6);
    light += fire[i].x * g * hold;
    float s = flame[i].z, core = exp(-(d.x*d.x*2.4 + (d.y + s*.2)*(d.y + s*.2)*.55) / (s*s*.5));
    q += core * vec2(fire[i].y * smoothstep(s * .7, -s, d.y) * s * .34, (d.y - s * .6) * fire[i].z);
    warm += vec3(1., .52, .16) * (exp(-r2 / (s * s * 5.)) * (.13 + fire[i].x * .5) + g * .035) * hold;
  }
  vec3 col = texture(art, q / SIZE).rgb;
  if (m.g > .02) {
    float n = noise(p * vec2(.018, .040) + vec2(-t * .10, 0.)) * .6 + noise(p * vec2(.045, .085) + vec2(-t * .17, t * .02)) * .4;
    col += m.g * vec3(.10, .15, .25) * (smoothstep(.36, .86, n) - .22);
    vec2 cell = floor(p / 13.), in13 = fract(p / 13.) - .5; float h = hash(cell);
    if (h > .84 && p.y < 330.) col += m.g * vec3(.75, .85, 1.) * exp(-dot(in13, in13) * 190.) * (.35 + .65 * abs(sin(t * (.5 + h) + h * 40.))) * (1. - smoothstep(.4, .75, n));
  }
  // Ay ışığı: soldan sağa inen çok hafif bir huzme
  float ray = (p.x - 190.) - (p.y - 250.) * .42;
  col += vec3(.20, .30, .48) * exp(-ray * ray / 2600.) * smoothstep(300., 480., p.y) * smoothstep(960., 560., p.y) * (.10 + .05 * noise(p * .02 + t * .12)) * hold;
  vec2 e = (p - hero.xy) / vec2(78., hero.z);
  float body = hero.w * exp(-dot(e, e) * 1.3);
  col = col * (light + body * .5) + warm + vec3(1., .72, .32) * body * .10;
  color = vec4(col, 1.);
}`;

const SPARK_VERT = `#version 300 es
in vec4 seed; out float a; uniform float t, share, unit;
void main(){
  float k = fract(seed.w + t * (.05 + seed.z * .06));
  float x = seed.x + sin(t * (.5 + seed.z) + seed.w * 30.) * (5. + 20. * k) + (seed.z - .5) * 60. * k;
  float y = seed.y - k * (120. + 190. * seed.z);
  a = smoothstep(0., .08, k) * pow(1. - k, 1.6) * (.6 + .4 * sin(t * 7. * seed.z + seed.w * 50.));
  gl_Position = vec4(x / 378. - 1., 1. - y / (672. * share), 0., 1.); gl_PointSize = (3. + 4.5 * seed.z) * unit;
}`;
const SPARK_FRAG = `#version 300 es
precision mediump float; in float a; out vec4 color;
void main(){ vec2 d = gl_PointCoord - .5; float g = exp(-dot(d, d) * 15.) * a; color = vec4(vec3(1., .58, .20) * g, 0.); }`;

export interface Hall {
  /** Bu noktadaki komutanın devleti; boşluksa null. */
  pick: (px: number, py: number) => string | null;
  cheer: (id: string) => void;
  /** Telefonun eğimi, −1..1 */
  look: (x: number, y: number) => void;
  resize: () => void;
  run: (on: boolean) => void;
  dispose: () => void;
}

/** Resimdeki noktaya (kaynak pikseli) en yakın komutan. */
export function figureAt(x: number, y: number): string | null {
  return FIGURES.find(([, cx, top, foot, half]) => y > top - 12 && y < foot + 8 && Math.abs(x - cx) < half)?.[0] ?? null;
}

const picture = async (file: string) => {
  const im = new Image();
  im.src = `${BASE}menu/${file}`;
  await im.decode();
  return im;
};

export async function openHall(canvas: HTMLCanvasElement, stop: AbortSignal, onSlow: () => void): Promise<Hall | null> {
  const [art, map] = await Promise.all([picture('salon.webp'), picture('salon-harita.webp')]);
  if (stop.aborted) return null;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL2 yok');

  const program = (vert: string, frag: string) => {
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh) ?? 'gölgelendirici');
      gl.attachShader(pr, sh);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(pr) ?? 'gölgelendirici');
    const names = new Map<string, WebGLUniformLocation | null>();
    return { pr, u: (n: string) => { if (!names.has(n)) names.set(n, gl.getUniformLocation(pr, n)); return names.get(n)!; } };
  };
  const shape = (pr: WebGLProgram, name: string, data: Float32Array, size: number) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    return vao;
  };
  [art, map].forEach((im, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  });

  const face = program(FACE_VERT, FACE_FRAG);
  const quad = shape(face.pr, 'at', new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
  gl.useProgram(face.pr);
  gl.uniform1i(face.u('art'), 0);
  gl.uniform1i(face.u('map'), 1);
  gl.uniform1f(face.u('share'), SHARE);
  gl.uniform1f(face.u('bottom'), HALL.h * SHARE);
  gl.uniform4fv(face.u('flame'), new Float32Array(FLAMES.flat()));

  const spark = program(SPARK_VERT, SPARK_FRAG);
  const COUNT = 34;
  const seeds = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    const [x, y] = FLAMES[i % FLAMES.length];
    seeds.set([x + (Math.random() - 0.5) * 16, y - 6, Math.random(), Math.random()], i * 4);
  }
  const dust = shape(spark.pr, 'seed', seeds, 4);
  gl.useProgram(spark.pr);
  gl.uniform1f(spark.u('share'), SHARE);
  gl.blendFunc(gl.ONE, gl.ONE);

  const pace = new Pace();
  const fire = new Float32Array(FLAMES.length * 3);
  const eye = { x: 0, y: 0, tx: 0, ty: 0 };
  const hero = { x: 0, y: 0, tall: 1, from: -CHEER_MS };
  const born = performance.now();
  let step = 0;
  let last = 0;
  let touched = 0;
  let raf = 0;

  function resize() {
    const d = Math.min(window.devicePixelRatio, MENU_SHARPNESS[step] * 1.5); // tek dörtgen hafiftir: haritadan daha keskin
    // Resmin kendi çözünürlüğünden büyük çizmenin yararı yok
    const w = Math.min(art.width, Math.round(canvas.clientWidth * d));
    canvas.width = Math.max(1, w);
    canvas.height = Math.max(1, Math.round((w * canvas.clientHeight) / Math.max(1, canvas.clientWidth)));
    gl!.viewport(0, 0, canvas.width, canvas.height);
    draw(performance.now());
  }

  function draw(now: number) {
    const t = ((now - born) / 1000) % 3600;
    eye.x += (eye.tx - eye.x) * 0.06;
    eye.y += (eye.ty - eye.y) * 0.06;
    for (let i = 0; i < FLAMES.length; i++) {
      const s = i * 2.39;
      const beat = Math.sin(t * 6.1 + s) * 0.4 + Math.sin(t * 10.7 + s * 1.7) * 0.3 + Math.sin(t * 2.3 + s * 3.1) * 0.5;
      fire[i * 3] = beat * 0.15;
      fire[i * 3 + 1] = Math.sin(t * 3.3 + s) * 0.6 + Math.sin(t * 7.9 + s * 2) * 0.4;
      fire[i * 3 + 2] = beat * 0.12;
    }
    const k = (now - hero.from) / CHEER_MS;
    gl!.disable(gl!.BLEND);
    gl!.useProgram(face.pr);
    gl!.uniform1f(face.u('t'), t);
    gl!.uniform2f(face.u('look'), eye.x, eye.y * 0.6);
    gl!.uniform3fv(face.u('fire'), fire);
    gl!.uniform4f(face.u('hero'), hero.x, hero.y, hero.tall, k >= 0 && k < 1 ? Math.sin(Math.PI * Math.sqrt(k)) : 0);
    gl!.bindVertexArray(quad);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    gl!.enable(gl!.BLEND);
    gl!.useProgram(spark.pr);
    gl!.uniform1f(spark.u('t'), t);
    gl!.uniform1f(spark.u('unit'), canvas.width / 500);
    gl!.bindVertexArray(dust);
    gl!.drawArrays(gl!.POINTS, 0, COUNT);
  }

  // Tam hızda akarken ölçülür: yetişemeyen telefonda önce keskinlik iner, en sonda yerini kıpırtısız resme bırakır
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const quick = now - touched < BUSY_MS;
    if (now - last < (quick ? 10 : 30)) return; // 120 Hz ekranda iki karede bir
    last = now;
    draw(now);
    if (!quick) return pace.pause();
    const [verdict, steps] = pace.frame(now, step === MENU_SHARPNESS.length - 1);
    if (verdict === 'down') { step = Math.min(MENU_SHARPNESS.length - 1, step + steps); pace.rest(now, 1000); resize(); }
    if (verdict === 'stuck') onSlow();
  };

  resize();
  return {
    pick: (px, py) => {
      const b = canvas.getBoundingClientRect();
      return figureAt(((px - b.left) / b.width) * HALL.w, ((py - b.top) / b.height) * HALL.h * SHARE);
    },
    cheer: (id) => {
      const f = FIGURES.find(([who]) => who === id);
      if (!f) return;
      Object.assign(hero, { x: f[1], y: (f[2] + f[3]) / 2, tall: (f[3] - f[2]) * 0.62 });
      touched = hero.from = performance.now();
    },
    look: (x, y) => { eye.tx = x; eye.ty = y; },
    resize,
    run: (on) => {
      cancelAnimationFrame(raf);
      if (!on) return;
      last = touched = performance.now();
      pace.rest(last, 1500);
      raf = requestAnimationFrame(loop);
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // harita kendi çizimini açmadan ekran kartı boşalsın
    },
  };
}
