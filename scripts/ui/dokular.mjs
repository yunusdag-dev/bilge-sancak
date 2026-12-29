// Arayüz dokuları: ceviz ahşap, parşömen, pirinç çerçeve, kâğıt pusula, balmumu mühür. Hepsi buradaki hesapla üretilir (kendi eserimiz).
// node scripts/ui/dokular.mjs  → public/ui/*.webp
import { spawnSync } from 'node:child_process';
const OUT = 'public/ui/';
const mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), st = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Kenarları birleşen değer gürültüsü: px, py karelik dönem. */
const noise = (x, y, px, py, s) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), m = (a, n) => ((a % n) + n) % n;
  return mix(mix(hash(m(X, px), m(Y, py), s), hash(m(X + 1, px), m(Y, py), s), u), mix(hash(m(X, px), m(Y + 1, py), s), hash(m(X + 1, px), m(Y + 1, py), s), u), v); };
const fbm = (u, v, fx, fy, s, o = 4) => { let a = 0.5, r = 0, t = 0; for (let i = 0; i < o; i++) { r += a * noise(u * fx, v * fy, fx, fy, s + i * 17); t += a; a *= 0.5; fx *= 2; fy *= 2; } return r / t; };
const ramp = (stops, t) => { t = cl(t); for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, c] = stops[i - 1], [b, d] = stops[i], k = (t - a) / (b - a); return c.map((x, j) => mix(x, d[j], k)); } return stops.at(-1)[1]; };
const save = (name, w, h, px, q = 88) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-c:v', 'libwebp', '-quality', q, '-compression_level', '6', `${OUT}${name}.webp`], { input: px }); if (r.status) throw Error(r.stderr); };
/** Her piksel 2×2 örneklenir: f(x, y) → [r, g, b, a] (0-255, a 0-1). */
const draw = (name, w, h, f, q) => { const out = Buffer.alloc(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, a = 0; for (const [i, j] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const c = f(x + i, y + j); r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; } const o = (y * w + x) * 4; if (a > 0) { out[o] = cl(r / a, 0, 255); out[o + 1] = cl(g / a, 0, 255); out[o + 2] = cl(b / a, 0, 255); out[o + 3] = Math.round(a * 63.75); } } save(name, w, h, out, q); };
const over = (top, bot) => { const a = top[3] + bot[3] * (1 - top[3]); return a ? [0, 1, 2].map((i) => (top[i] * top[3] + bot[i] * bot[3] * (1 - top[3])) / a).concat(a) : [0, 0, 0, 0]; };
/** Kabartmadan ışık: sol üstte mum. */
const normal = (H, x, y, k, e = 0.6) => { const a = (H(x - e, y) - H(x + e, y)) * k, b = (H(x, y - e) - H(x, y + e)) * k, l = Math.hypot(a, b, 1); return [a / l, b / l, 1 / l]; };
const BRASS = [[0, [24, 13, 5]], [0.26, [72, 44, 17]], [0.5, [146, 100, 42]], [0.68, [198, 150, 72]], [0.85, [246, 214, 140]], [1, [255, 246, 214]]];
const brass = (n, x, y, w, h, s) => { const l = 0.5 - n[1] * 0.42 - n[0] * 0.26, stain = fbm(x / w, y / h, 5, 5, s, 4) - 0.5, br = hash(Math.floor(x * 1.3), Math.floor(y * 1.3), s) - 0.5; return ramp(BRASS, l + stain * 0.34 + br * 0.04); };
const walnut = (u, v, s, tone = 0) => { // damar u yönünde uzar
  const warp = fbm(u, v, 2, 3, s, 3) * 0.16, ring = Math.sin((v * 1 + warp) * Math.PI * 2 * 7 + fbm(u, v, 3, 6, s + 5) * 5) * 0.5 + 0.5, fine = fbm(u, v, 5, 90, s + 9, 3), pore = st(0.7, 0.86, noise(u * 22, v * 170, 22, 170, s + 3));
  const t = 0.34 + ring * 0.2 + (fine - 0.5) * 0.5 - pore * 0.1 + tone;
  return ramp([[0, [20, 11, 6]], [0.3, [48, 27, 15]], [0.55, [82, 48, 26]], [0.8, [122, 76, 42]], [1, [156, 104, 60]]], t);
};

// 1. Ceviz tahtalar (döşeme, 768 × 768): dört tahta, aralarında oluk
draw('ahsap', 768, 768, (x, y) => { const n = 4, ph = 768 / n, i = Math.floor(y / ph), v = y / ph - i, u = x / 768, d = Math.min(v, 1 - v) * ph, butt = 768 * [0.22, 0.71, 0.46, 0.9][i], dx = Math.abs(x - butt);
  const c = walnut(u, (y / 768), 11 + i * 31, (hash(i, 3, 5) - 0.5) * 0.12), e = Math.min(d, dx), dark = st(0, 5, e), lip = v * ph > 3 && v * ph < 7 && dx > 5 ? 1.22 : 1;
  const nail = [[butt - 20, 0.5], [butt + 20, 0.5]].map(([a, b]) => Math.hypot(x - a, (v - b) * ph)).reduce((a, b) => Math.min(a, b)), nk = nail < 6 ? 0.45 + 0.5 * cl((-(v - 0.5) * ph + 3) / 8) : 1 - 0.35 * (1 - st(6, 12, nail));
  return [...c.map((k) => k * mix(0.18, 1, dark) * lip * nk), 1]; }, 80);

// 2. Parşömen (döşeme, 768 × 768)
const sheet = (x, y, w, s = 3) => { const u = x / w, v = y / w, big = fbm(u, v, 3, 3, s, 5), fib = fbm(u, v, 40, 70, s + 40, 2), spot = st(0.8, 0.9, noise(u * 34, v * 34, 34, 34, s + 71)) * noise(u * 9, v * 9, 9, 9, s + 5), t = 0.62 + (big - 0.5) * 0.75 + (fib - 0.5) * 0.24 - spot * 0.16; return ramp([[0, [186, 150, 96]], [0.35, [214, 184, 130]], [0.65, [233, 209, 160]], [1, [246, 229, 190]]], t); };
draw('parsomen', 768, 768, (x, y) => [...sheet(x, y, 768), 1], 82);

// 3. Çerçeve (dokuz parça; 3 piksel = 1 birim, köşe 36 birim)
{ const K = 3, C = 36, M = 20, N = C * 2 + M, S = N * K, R = 13;
  const rr = (x, y, i, r) => { const q = N / 2 - i - r, a = Math.abs(x - N / 2) - q, b = Math.abs(y - N / 2) - q; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; }; // < 0 içeride
  const cap = (x, y, ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, t = cl(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r; };
  const plate = (x, y) => { const u = Math.min(x, N - x), v = Math.min(y, N - y); return Math.max(rr(x, y, 0.2, R), Math.min(Math.hypot(u - 12.5, v - 12.5) - 10.5, cap(u, v, 8, 6.2, 25, 6.2, 6.2), cap(u, v, 6.2, 8, 6.2, 25, 6.2), Math.hypot(u - 31, v - 6.2) - 3.4, Math.hypot(u - 6.2, v - 31) - 3.4)); };
  const HP = (x, y) => { const d = -plate(x, y), u = Math.min(x, N - x), v = Math.min(y, N - y); let h = st(0, 1.5, d) * 1.5; h -= 0.5 * (st(2, 2.5, d) - st(2.9, 3.4, d));
    const c = Math.hypot(u - 12, v - 12), an = Math.atan2(v - 12, u - 12); h += c < 6.4 ? 0.5 + 1.5 * Math.sqrt(Math.max(0, 1 - (c / 6.4) ** 2)) * (0.72 + 0.28 * Math.cos(an * 8)) : 0; if (c < 1.9) h += 1.1 * Math.sqrt(1 - (c / 1.9) ** 2);
    for (const [a, b] of [[24.5, 6.2], [6.2, 24.5]]) { const r = Math.hypot(u - a, v - b); if (r < 1.9) h += 1.5 * Math.sqrt(1 - (r / 1.9) ** 2); } return h; };
  const HB = (x, y) => { const o = -rr(x, y, 0, R), w = (a, b) => Math.sqrt(Math.max(0, 1 - ((o - a) / b) ** 2)); return w(1.1, 1.1) * 1.3 + w(12.3, 1.3) * 1.6; };
  draw('cerceve', S, S, (X, Y) => { const x = X / K, y = Y / K, o = -rr(x, y, 0, R); if (o < 0) return [0, 0, 0, 0];
    const shade = (d, w, a) => [20, 9, 2, a * (1 - st(0, w, d)) ** 1.4]; let c = [0, 0, 0, 0];
    if (o > 13.6) c = shade(o - 13.6, 9, 0.5);
    else if (o < 2.2 || o > 11) c = [...brass(normal(HB, x, y, 1), X, Y, S, S, 7), 1];
    else { const m = (o - 6.6) / 4.4, horiz = Math.min(y, N - y) < Math.min(x, N - x), edgeFar = horiz ? cl((Math.min(x, N - x) - C) / 1) : cl((Math.min(y, N - y) - C) / 1);
      const w = horiz ? walnut(x / N / 3 , y / N * 0.9, 77, 0.06) : walnut(y / N / 3, x / N * 0.9, 78, 0.03); void edgeFar;
      const lift = (y < x === y < N - x ? 1 : 0); c = [...w.map((k) => k * (1.12 - 0.5 * Math.abs(m) ** 3) * (1 - 0.28 * st(-1, 1, m) * (y > N / 2 || !lift ? 0 : 1))), 1]; }
    const p = plate(x, y); if (p > 0 && p < 3) c = over([12, 5, 0, 0.55 * (1 - st(0, 3, p))], c); if (p <= 0) c = [...brass(normal(HP, x, y, 0.95), X, Y, S, S, 19).map((k) => k * (0.7 + 0.3 * st(0, 1, -p))), 1];
    return c; }, 90); }

// 4. Pirinç inci dizisi (yatay döşeme): şerit ve panel kenarı
{ const K = 3, P = 10, Hh = 9; const HH = (x, y) => { const r = (y - 4.5), bar = Math.abs(r) > 3 ? Math.sqrt(Math.max(0, 1 - ((Math.abs(r) - 3.75) / 0.75) ** 2)) : 0, d = Math.hypot((((x % P) + P) % P) - P / 2, r); return bar * 0.8 + (d < 2.6 ? 2.4 * Math.sqrt(1 - (d / 2.6) ** 2) : 0) + (Math.hypot(Math.min(((x % P) + P) % P, P - (((x % P) + P) % P)), r) < 1 ? 0.8 : 0); };
  draw('inci', P * 8 * K, Hh * K, (X, Y) => { const x = X / K, y = Y / K, n = normal(HH, x, y, 1, 0.3), flat = HH(x, y) < 0.05; return [...brass(n, X, Y, P * 8 * K, P * 8 * K, 5).map((k) => k * (flat ? 0.42 : 1)), 1]; }, 90); }

// 5. Kâğıt pusula (dokuz parça; köşe 14 birim): şıklar ve bölge adı. Dört hâli var
{ const K = 3, C = 14, M = 60, N = C * 2 + M, S = N * K;
  const edge = (x, y) => { const j = (a, s) => (noise(a / 3.1, 0.5, 64, 4, s) - 0.5) * 1.7 + (noise(a / 0.9, 0.5, 128, 4, s + 9) - 0.5) * 0.7, q = Math.min(x - 1.6 + j(y, 1), N - 1.6 - x + j(y, 2), y - 1.6 + j(x, 3), N - 2.6 - y + j(x, 4)), u = Math.min(x, N - x), v = Math.min(y, N - y), k = 5 - Math.min(u, v) > 0 && u + v < 7.4 ? (u + v - 7.4) * 0.7 + 1.2 : 9; return Math.min(q, k); };
  const tint = { '': null, '-altin': [255, 196, 70, 0.62], '-yesil': [96, 164, 84, 0.78], '-kirmizi': [206, 92, 70, 0.74] };
  for (const [k, c] of Object.entries(tint)) draw(`pusula${k}`, S, S, (X, Y) => { const x = X / K, y = Y / K, e = edge(x, y); if (e < 0) { const s = edge(x - 0.2, y - 1.6); return [24, 10, 0, s > 0 ? 0.42 * st(0, 1.6, s) : 0]; }
    let p = sheet(X * 1.3, Y * 1.3, 768, 8).map((v) => v * 1.03 + 4); if (c) p = p.map((v, i) => mix(v, (v / 236) * c[i] * 1.02, c[3])); const burn = 1 - st(0, 3.2, e); return [...p.map((v, i) => mix(v, v * [0.55, 0.42, 0.3][i], burn * 0.8)), 1]; }, 90); }

// 6. Balmumu mühür (harfin altına)
{ const S = 132, H = (x, y) => { const a = Math.atan2(y - 66, x - 66), r = Math.hypot(x - 66, y - 66), R = 58 + 2.2 * Math.sin(a * 3 + 1) + 1.8 * Math.sin(a * 5 + 2.4) + 1.1 * Math.sin(a * 8), d = R - r; return d < 0 ? -1 : 13 * Math.sqrt(1 - (1 - cl(d / 15)) ** 2) - 9 * st(58 - 40, 58 - 34, 58 - r) + (r < 33 && r > 30 ? 1.6 : 0) + fbm(x / S, y / S, 7, 7, 4, 3) * 2.2; };
  draw('muhur', S, S, (x, y) => { const h = H(x, y); if (h < 0) return [30, 5, 0, H(x - 1, y - 5) > 0 ? 0.4 : 0]; const n = normal(H, x, y, 0.42, 1), l = cl(n[2] * 0.62 - n[1] * 0.5 - n[0] * 0.34), sp = cl(n[2] * 0.55 - n[1] * 0.66 - n[0] * 0.44) ** 26; return [mix(58, 196, l) + sp * 120, mix(6, 34, l) + sp * 95, mix(8, 34, l) + sp * 80, 1]; }, 90); }

// 7. Pirinç halka (yuvarlak düğmeler): içi koyu mine
{ const S = 144, H = (x, y) => { const r = Math.hypot(x - 72, y - 72), a = Math.atan2(y - 72, x - 72), t = 1 - ((r - 60) / 10) ** 2; return (t > 0 ? 11 * Math.sqrt(t) + (Math.abs(r - 60) < 5 ? 1.5 * Math.cos(a * 28) : 0) : 0); };
  draw('halka', S, S, (x, y) => { const r = Math.hypot(x - 72, y - 72); if (r > 70) return [0, 0, 0, 0]; if (r > 50) return [...brass(normal(H, x, y, 0.32, 0.8), x, y, S, S, 23), 1]; const g = cl((y - 22) / 100), sh = 1 - 0.6 * (1 - st(0, 12, 50 - r)); return [mix(74, 30, g) * sh, mix(47, 17, g) * sh, mix(29, 9, g) * sh, 1]; }, 90); }
