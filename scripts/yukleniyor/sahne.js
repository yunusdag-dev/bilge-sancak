/** Yükleniyor ekranının döngüsü: Yunus DAĞ'ın tasarladığı baykuş, komutanlar gelmeden önceki salonda. 12 saniyede başa döner. */
const SURE = 12, TAM = (Math.PI * 2) / SURE;
const q = new URLSearchParams(location.search);
const W = Number(q.get('en') ?? 1008), H = Math.round((W * 16) / 9);
const c = document.getElementById('c');
c.width = W; c.height = H;
const gl = c.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: false });
const ALEV = [[57, 362, 15, 120], [378, 363, 15, 120], [699, 364, 15, 120], [94, 520, 13, 95], [51, 596, 10, 65], [14.5, 638, 10, 65], [680, 534, 13, 95], [721.5, 570, 11, 65], [747.5, 642, 10, 65]];
const N = ALEV.length;
const VERT = `#version 300 es
in vec2 at; out vec2 p; void main(){ p = at * vec2(756., 1344.); gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 p; out vec4 color;
uniform sampler2D art, map; uniform float t, tilt, breath, lid, wide, glow; uniform vec4 flame[${N}]; uniform vec3 fire[${N}];
const vec2 SIZE = vec2(756., 1344.); const float W0 = ${TAM.toFixed(8)};
float hash(vec2 q){ return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float cloud(float s){ return noise(p * vec2(.018, .040) + vec2(-s * .10, 0.)) * .6 + noise(p * vec2(.045, .085) + vec2(-s * .17, s * .02)) * .4; }
void main(){
  vec2 q = p;
  // Baş: boyundan döner, omuza doğru yumuşakça durur
  vec2 h = (q - vec2(371., 548.)) / vec2(104., 84.);
  float hw = 1. - smoothstep(.82, 1.5, length(h));
  float an = tilt * hw; vec2 pv = vec2(371., 612.), r = q - pv;
  q = pv + mat2(cos(an), -sin(an), sin(an), cos(an)) * r;
  // Nefes: göğüs yanlara açılır, baş belli belirsiz yükselir; ayaklar kıpırdamaz
  vec2 b = (q - vec2(403., 705.)) / vec2(132., 150.);
  float bw = (1. - smoothstep(.35, 1.2, length(b))) * smoothstep(885., 800., q.y);
  q -= (q - vec2(403., 740.)) * bw * breath * vec2(.022, .010);
  q.y += breath * 1.1 * hw;
  // Tüy kalem cereyanla salınır
  float tw = smoothstep(735., 610., p.y) * smoothstep(565., 590., p.x) * smoothstep(662., 645., p.x) * smoothstep(575., 595., p.y);
  q.x += tw * 1.5 * sin(t * W0 * 5.);
  // Gözler: bebeği karanlıkta büyür
  vec4 eyes = vec4(338.4, 547.6, 405.5, 547.6); const float R = 16.6;
  float side = q.x < 372. ? -1. : 1.; vec2 eye = side < 0. ? eyes.xy : eyes.zw, d0 = q - eye; float dl = length(d0);
  vec2 look = q;
  if (dl < 13.8) look = eye + d0 * pow(max(dl, .01) / 13.8, wide * (1. - smoothstep(9., 13.8, dl)));
  float light = 1.; vec3 warm = vec3(0.); vec2 f = look;
  for (int i = 0; i < ${N}; i++) {
    vec2 d = p - flame[i].xy;
    float r2 = dot(d, d), k = r2 / (flame[i].w * flame[i].w);
    if (k > 4.) continue;
    float g = exp(-k * 1.6);
    light += fire[i].x * g;
    float s = flame[i].z, core = exp(-(d.x*d.x*2.4 + (d.y + s*.2)*(d.y + s*.2)*.55) / (s*s*.5));
    f += core * vec2(fire[i].y * smoothstep(s * .7, -s, d.y) * s * .34, (d.y - s * .6) * fire[i].z);
    warm += vec3(1., .52, .16) * (exp(-r2 / (s * s * 5.)) * (.13 + fire[i].x * .5) + g * .035);
  }
  vec3 col = texture(art, f / SIZE).rgb;
  // Gözün turuncusu mum ışığıyla parlar
  float iris = (1. - smoothstep(12.8, 14.6, dl)) * smoothstep(.12, .45, col.r - col.b);
  col *= 1. + iris * glow; col += vec3(1., .42, .06) * iris * glow * .10;
  // Göz kapağı: yukarıdan iner, alttan hafifçe karşılanır; rengi yanağın tüyünden, kaşın üstüne taşmaz
  if (lid > .001 && dl < R * 1.35) {
    float hx = sqrt(max(0., R * R * 1.12 - d0.x * d0.x)), in0 = -d0.x * side;
    float brow = smoothstep(-.8, 1.4, d0.y + 15.4 - max(0., in0 + 4.6) * .64);
    float edge = mix(-hx - 1., hx * .50, lid), low = mix(hx + 2., hx * .50, smoothstep(.45, 1., lid));
    float cover = max(smoothstep(.7, -.7, d0.y - edge), smoothstep(-.7, .7, d0.y - low)) * (1. - smoothstep(R * 1.02, R * 1.30, dl)) * brow;
    vec2 from = vec2(eye.x + side * (32. - abs(d0.x) * .38 + (d0.x * side) * .22), eye.y + 2. + d0.y * .95);
    vec3 skin = texture(art, from / SIZE).rgb * vec3(1.04, 1., .95);
    vec2 n = vec2(d0.x, d0.y + 3.) / R;
    skin *= .62 + .50 * exp(-dot(n, n) * 1.3);
    skin *= 1. - .22 * exp(-pow((d0.y + hx * .62) / 1.5, 2.));
    skin *= 1. - .70 * exp(-pow((d0.y - edge) / 1.25, 2.)) * smoothstep(R * 1.12, R * .8, abs(d0.x));
    col = mix(col, skin, cover);
  }
  float sky = texture(map, p / SIZE).g;
  if (sky > .02) {
    float a = t / ${SURE}., n = mix(cloud(t), cloud(t - ${SURE}.), a); n = .5 + (n - .5) / sqrt(a*a + (1.-a)*(1.-a));
    col += sky * vec3(.10, .15, .25) * (smoothstep(.36, .86, n) - .22);
    vec2 cell = floor(p / 13.), in13 = fract(p / 13.) - .5; float hh = hash(cell);
    if (hh > .84 && p.y < 330.) col += sky * vec3(.75, .85, 1.) * exp(-dot(in13, in13) * 190.) * (.35 + .65 * abs(sin(t * W0 * floor(1. + hh * 3.) + hh * 40.))) * (1. - smoothstep(.4, .75, n));
  }
  float ray = (p.x - 190.) - (p.y - 250.) * .42;
  col += vec3(.20, .30, .48) * exp(-ray * ray / 2600.) * smoothstep(300., 480., p.y) * smoothstep(960., 560., p.y) * (.13 + .04 * sin(t * W0 * 2.));
  color = vec4(col * light + warm, 1.);
}`;
const TOZ_VERT = `#version 300 es
in vec4 seed; in float dust; out float a; out float cold; uniform float t, unit;
const float W0 = ${TAM.toFixed(8)};
void main(){
  float n = 1. + step(.62, seed.z), k = fract(seed.w + t * n / ${SURE}.);
  vec2 at;
  if (dust < .5) { at = seed.xy + vec2(sin(t * W0 * (2. + n) + seed.w * 30.) * (5. + 20. * k) + (seed.z - .5) * 60. * k, -k * (120. + 190. * seed.z)); a = smoothstep(0., .08, k) * pow(1. - k, 1.6) * (.65 + .35 * sin(t * W0 * floor(6. + 6. * seed.z) + seed.w * 50.)); gl_PointSize = (3. + 4.5 * seed.z) * unit; }
  else { at = seed.xy + vec2(sin(t * W0 + seed.w * 40.) * 26. + 40. * k, cos(t * W0 * 2. + seed.z * 40.) * 9. - 46. * k); a = sin(3.1416 * k) * (.16 + .22 * seed.z); gl_PointSize = (2.2 + 3.6 * seed.w) * unit; }
  cold = dust; gl_Position = vec4(at.x / 378. - 1., 1. - at.y / 672., 0., 1.);
}`;
const TOZ_FRAG = `#version 300 es
precision mediump float; in float a, cold; out vec4 color;
void main(){ vec2 d = gl_PointCoord - .5; float g = exp(-dot(d, d) * 15.) * a; color = vec4(mix(vec3(1., .58, .20), vec3(.95, .86, .70), cold) * g, 0.); }`;
const prog = (v, f) => { const pr = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(k); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(pr, sh); } gl.linkProgram(pr); return { pr, u: (n) => gl.getUniformLocation(pr, n) }; };
const alan = (pr, ad, veri, boy, adim = 0, bas = 0) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(veri), gl.STATIC_DRAW); const at = gl.getAttribLocation(pr, ad); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, boy, gl.FLOAT, false, adim, bas); };
const doku = (n, im) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); };
const tuval = (w, h) => { const a = document.createElement('canvas'); a.width = w; a.height = h; const g = a.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return [a, g]; };

const im = new Image(); im.src = './baykus.webp'; await im.decode();
// Ana menü resmiyle aynı keskinleştirme
const [art, g] = tuval(1296, 2304); g.drawImage(im, 0, 0, 1296, 2304);
{ const [, k] = tuval(1296, 2304); k.filter = 'blur(1.6px)'; k.drawImage(art, 0, 0); const A = g.getImageData(0, 0, 1296, 2304), B = k.getImageData(0, 0, 1296, 2304).data, d = A.data; for (let i = 0; i < d.length; i++) if ((i & 3) < 3) d[i] += (d[i] - B[i]) * 0.75; g.putImageData(A, 0, 0); }
// Gökyüzü: pencerelerin içindeki mavi, ay hariç değil
const [gok, gg] = tuval(756, 1344);
{ const [, s] = tuval(756, 1344); s.drawImage(im, 0, 0, 756, 1344); const S = s.getImageData(0, 0, 756, 1344).data, [ham, hg] = tuval(756, 1344), U = hg.createImageData(756, 1344);
  for (let y = 78; y < 437; y++) for (let x = 128; x < 632; x++) { if (x > 250 && x < 508) continue; const i = (y * 756 + x) * 4; if (S[i + 2] - S[i] > 20 && S[i + 2] > 38) { U.data[i + 1] = 255; U.data[i + 3] = 255; } }
  hg.putImageData(U, 0, 0); gg.fillRect(0, 0, 756, 1344); gg.filter = 'blur(1.4px)'; gg.drawImage(ham, 0, 0); }
doku(0, art); doku(1, gok);

const yuz = prog(VERT, FRAG), va = gl.createVertexArray(); gl.bindVertexArray(va); alan(yuz.pr, 'at', [0, 0, 1, 0, 0, 1, 1, 1], 2);
gl.useProgram(yuz.pr); gl.uniform1i(yuz.u('art'), 0); gl.uniform1i(yuz.u('map'), 1); gl.uniform4fv(yuz.u('flame'), ALEV.flat());
let tohum = 7; const rast = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647; };
const toz = prog(TOZ_VERT, TOZ_FRAG), vb = gl.createVertexArray(), veri = [], tur = [];
for (let i = 0; i < 36; i++) { const [x, y] = ALEV[i % N]; veri.push(x + (rast() - 0.5) * 14, y - 6, rast(), rast()); tur.push(0); }
for (let i = 0; i < 70; i++) { veri.push(60 + rast() * 640, 430 + rast() * 480, rast(), rast()); tur.push(1); }
gl.bindVertexArray(vb); alan(toz.pr, 'seed', veri, 4); alan(toz.pr, 'dust', tur, 1);
gl.viewport(0, 0, W, H); gl.blendFunc(gl.ONE, gl.ONE);

const yumusak = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Göz kırpma: hızlı kapanır, biraz yavaş açılır */
const kirp = (t, at) => yumusak(at, at + 0.11, t) * (1 - yumusak(at + 0.15, at + 0.38, t));
window.kare = (i, fps) => {
  const t = (i / fps) % SURE, fire = [];
  for (let k = 0; k < N; k++) { const s = k * 2.39, S = (n, f) => Math.sin(t * TAM * n + s * f); const beat = S(12, 1) * 0.4 + S(20, 1.7) * 0.3 + S(4, 3.1) * 0.5; fire.push(beat * 0.15, S(6, 1) * 0.6 + S(15, 2) * 0.4, beat * 0.12); }
  gl.disable(gl.BLEND); gl.useProgram(yuz.pr); gl.bindVertexArray(va);
  gl.uniform1f(yuz.u('t'), t); gl.uniform3fv(yuz.u('fire'), fire);
  gl.uniform1f(yuz.u('breath'), 0.5 - 0.5 * Math.cos(t * TAM * 3));
  gl.uniform1f(yuz.u('tilt'), 0.052 * (yumusak(2.3, 3.3, t) - yumusak(5.4, 6.6, t)) - 0.034 * (yumusak(7.6, 8.5, t) - yumusak(10.4, 11.5, t)));
  gl.uniform1f(yuz.u('lid'), Math.max(kirp(t, 1.35), kirp(t, 5.3), kirp(t, 9.2), kirp(t, 9.75)));
  gl.uniform1f(yuz.u('wide'), 0.34 * (yumusak(1.9, 2.5, t) - yumusak(4.2, 5.2, t)));
  gl.uniform1f(yuz.u('glow'), 0.16 + 0.12 * Math.sin(t * TAM * 2) + 0.05 * Math.sin(t * TAM * 11));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.enable(gl.BLEND); gl.useProgram(toz.pr); gl.bindVertexArray(vb); gl.uniform1f(toz.u('t'), t); gl.uniform1f(toz.u('unit'), W / 500);
  gl.drawArrays(gl.POINTS, 0, tur.length);
};
window.kare(0, 30);
window.hazir = true;
