/** Kenarları birleşen bulutsu gürültü (0..1): patlama, su, bulut ve toprak dokuları bundan çıkar. */
export function fbm(size: number, layers: [cells: number, weight: number][], seed: number): Float32Array {
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const out = new Float32Array(size * size);
  for (const [n, weight] of layers) {
    const v = Float32Array.from({ length: n * n }, rnd);
    // Sütunların karışım payı bir kez hesaplanır
    const col = Array.from({ length: size }, (_, i) => { const g = (i / size) * n; const a = Math.floor(g); const k = g - a; return [a, (a + 1) % n, k * k * (3 - 2 * k)]; });
    for (let y = 0; y < size; y++) {
      const [y0, y1, ky] = col[y];
      for (let x = 0; x < size; x++) {
        const [x0, x1, kx] = col[x];
        const top = v[y0 * n + x0] + (v[y0 * n + x1] - v[y0 * n + x0]) * kx;
        const low = v[y1 * n + x0] + (v[y1 * n + x1] - v[y1 * n + x0]) * kx;
        out[y * size + x] += (top + (low - top) * ky) * weight;
      }
    }
  }
  return out;
}
