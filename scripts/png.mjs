import zlib from 'node:zlib';

/** 8 bit, geçmeli olmayan PNG'yi okur; (u, v) noktasının rengini veren fonksiyon döner. */
export function png(b) {
  let w, h, type, plte;
  const idat = [];
  for (let p = 8; p < b.length;) {
    const n = b.readUInt32BE(p);
    const t = b.toString('latin1', p + 4, p + 8);
    const d = b.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error('desteklenmeyen PNG'); }
    if (t === 'PLTE') plte = d;
    if (t === 'IDAT') idat.push(d);
    p += n + 12;
  }
  const ch = { 2: 3, 3: 1, 6: 4 }[type];
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(w * h * ch);
  const row = w * ch;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const a = i >= ch ? px[y * row + i - ch] : 0;
      const u = y ? px[(y - 1) * row + i] : 0;
      const c = y && i >= ch ? px[(y - 1) * row + i - ch] : 0;
      const q = a + u - c;
      const [pa, pb, pc] = [Math.abs(q - a), Math.abs(q - u), Math.abs(q - c)];
      const add = [0, a, u, (a + u) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? u : c][f];
      px[y * row + i] = raw[y * (row + 1) + 1 + i] + add;
    }
  }
  return (u, v) => {
    const x = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * h)));
    const o = (y * w + x) * ch;
    return type === 3 ? [...plte.subarray(px[o] * 3, px[o] * 3 + 3)] : [px[o], px[o + 1], px[o + 2]];
  };
}
