/** Deniz geçişlerinin haritada çizilecek uçları: iki kıyının birbirine en yakın noktaları. Kıyıları neredeyse değen geçiş çizilmez. */
const MIN_GAP = 3;
const points = (d) => [...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);

export function seaRoutes(regions, links) {
  const land = new Map(regions.map((r) => [r.id, points(r.d)]));
  return links.flatMap(([a, b]) => {
    let best = [Infinity];
    for (const p of land.get(a)) for (const q of land.get(b)) {
      const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      if (d < best[0]) best = [d, p, q];
    }
    return Math.sqrt(best[0]) < MIN_GAP ? [] : [{ a, b, from: best[1], to: best[2] }];
  });
}
