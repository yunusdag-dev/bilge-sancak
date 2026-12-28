/** Her deniz noktasının en yakın karaya uzaklığı (nokta birimiyle; kara = 0). Doğrusal sürede tam sonuç verir. */
export function distances(land: Uint8Array, w: number, h: number): Float32Array {
  const FAR = 1e12;
  const out = new Float64Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = land[i] ? 0 : FAR;
  const n = Math.max(w, h);
  const [line, from, at] = [new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
  const sweep = (start: number, step: number, count: number) => {
    for (let i = 0; i < count; i++) line[i] = out[start + i * step];
    let k = 0;
    from[0] = 0;
    at[0] = -Infinity;
    at[1] = Infinity;
    for (let q = 1; q < count; q++) {
      const cross = (r: number) => (line[q] + q * q - line[r] - r * r) / (2 * (q - r));
      let s = cross(from[k]);
      while (s <= at[k]) s = cross(from[--k]);
      from[++k] = q;
      at[k] = s;
      at[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (at[k + 1] < q) k++;
      out[start + q * step] = (q - from[k]) ** 2 + line[from[k]];
    }
  };
  for (let x = 0; x < w; x++) sweep(x, w, h);
  for (let y = 0; y < h; y++) sweep(y * w, 1, w);
  return Float32Array.from(out, (d) => Math.sqrt(d));
}
