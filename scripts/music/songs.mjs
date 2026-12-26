/**
 * Oyunun özgün müzikleri: nota olarak yazılmış beş parça.
 * Ezgi biçimi: "derece/süre" (süre: sekizlik). Derece 0 = karar sesi, 7 = bir oktav üstü,
 * r = sus, sondaki ~ = üstten çarpma (süsleme), ! = vurgu. | yalnızca okunurluk içindir.
 */
export const HICAZ = [0, 1, 4, 5, 7, 8, 10];
export const DOUBLE_HARMONIC = [0, 1, 4, 5, 7, 8, 11];
export const DORIAN = [0, 2, 3, 5, 7, 9, 10];
export const MINOR = [0, 2, 3, 5, 7, 8, 10];

// GeneralUser GS çalgıları [banka, program]
const I = {
  zurna: [0, 111], trumpet: [0, 56], horns: [0, 60], brass: [0, 61], trombone: [0, 57], tuba: [0, 58],
  choir: [0, 52], oohs: [0, 53], strings: [0, 49], fastStr: [0, 48], tremolo: [0, 44], cello: [0, 42], bass: [0, 43],
  harp: [0, 46], bells: [8, 14], oud: [0, 24], kanun: [0, 15], ney: [0, 77], fiddle: [0, 110], mandolin: [16, 25],
  taiko: [0, 116], davul: [8, 116], tom: [0, 117], timpani: [0, 47], tamb: [12, 119], crash: [11, 119], oboe: [0, 68],
  flute: [0, 73], pizz: [0, 45], bassoon: [0, 70],
};

const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

/** Osmanlı: mehter yürüyüşü, Re hicaz */
function mehter() {
  const A1 = '4/2! 4/1 3/1 4/2 5/1~ 4/1 | 3/2 2/1 3/1 4/4~ | 4/2! 5/1 6/1 5/2 4/1 3/1 | 2/1 3/1 2/1 1/1~ 0/4';
  const A2 = '0/2! 0/1 1/1 2/2 3/1~ 2/1 | 1/1 2/1 3/1 2/1 1/2~ 0/2 | 2/2! 3/1 4/1 3/1 2/1 1/1 2/1 | 1/2~ 1/1 -1/1 0/4';
  const B1 = '7/2! 7/1 6/1 7/2 8/1~ 7/1 | 6/1 5/1 6/1 7/1 6/2~ 4/2 | 5/2! 6/1 5/1 4/2 3/1 4/1 | 5/1 4/1 3/1 2/1 3/1 4/3~';
  const B2 = '7/2! 9/1 8/1 7/2 6/1 7/1 | 6/1 5/1 4/1 5/1 6/2~ 5/2 | 4/2! 5/1 4/1 3/1 2/1 3/1 4/1 | 3/1 2/1 1/1 2/1 0/4~';
  const form = [A1, A2, A1, A2, B1, B2, A1, A2];
  const parts = [];
  form.forEach((m, i) => {
    const at = 16 + i * 32;
    parts.push({ inst: I.zurna, at, mel: m, base: 74, vel: 88, pan: 45, vol: 74 });
    parts.push({ inst: I.zurna, at, mel: m, base: 74, vel: 78, pan: 85, vol: 62, detune: 9, late: 0.018 });
    if (i % 4 > 1 || i > 3) parts.push({ inst: I.trumpet, at, mel: m, base: 62, vel: 84, pan: 64, vol: 74 });
    parts.push({ inst: I.strings, at, chords: rep(4, () => [[[0, 4, 7], 8]]), base: 38, vel: 62, vol: 66 });
    parts.push({ inst: I.bass, at, mel: rep(4, (b) => (b % 4 === 3 ? '0/2 -1/2 0/4' : '0/3 0/1 4/2 0/2')).join(' '), base: 38, vel: 84, vol: 82 });
  });
  const bars = 34;
  parts.push({ inst: I.taiko, drum: rep(bars, (b) => [[0, 41, 118], [4, 41, 104], ...(b % 4 === 3 ? [[6, 43, 90], [7, 43, 96]] : [])].map(([t, n, v]) => [b * 8 + t, n, v])), vol: 112 });
  parts.push({ inst: I.davul, drum: rep(bars, (b) => [[0, 45, 110], [2, 52, 74], [3, 52, 80], [4, 45, 100], [6, 52, 78]].map(([t, n, v]) => [b * 8 + t, n, v])), vol: 104, pan: 50 });
  parts.push({ inst: I.tom, drum: rep(bars, (b) => [2, 3, 6, 6.5, 7, 7.5].map((t) => [b * 8 + t, 69, 58 + (t === 3 ? 18 : 0)])), vol: 84, pan: 84 });
  parts.push({ inst: I.crash, drum: rep(bars, (b) => [[b * 8, 64, b % 4 ? 46 : 78], [b * 8 + 4, 66, 40]]), vol: 60, pan: 74 });
  return { id: 'mehter', bpm: 92, scale: HICAZ, len: bars * 8, parts };
}

/** Bizans: dem sesi (ison) üstünde koro, çift harmonik makam */
function byzantium() {
  const A = '0/3 1/1 2/4 | 3/2 2/1 1/1 2/4~ | 4/3 5/1 4/2 3/2 | 2/2 1/2~ 0/4';
  const B = '4/2 5/2 6/2 7/2 | 7/3 6/1 5/2 4/2~ | 5/2 4/1 3/1 2/2 3/2 | 1/3~ 2/1 0/4';
  const C = '7/4 8/2 7/2 | 6/2 5/1 6/1 7/4~ | 5/2 6/1 5/1 4/2 3/1 2/1 | 3/2 1/2~ 0/4';
  const parts = [];
  const form = [[A, 'cello'], [A, 'choir'], [B, 'choir'], [C, 'oboe'], [B, 'choir'], [A, 'all']];
  form.forEach(([m, who], i) => {
    const at = 8 + i * 32;
    if (who === 'cello') parts.push({ inst: I.cello, at, mel: m, base: 50, vel: 82, vol: 100, legato: 1.04 });
    if (who === 'oboe') { parts.push({ inst: I.oboe, at, mel: m, base: 62, vel: 76, vol: 82, legato: 1.02 }); parts.push({ inst: I.oohs, at, chords: [[[0, 4], 16], [[0, 5], 8], [[0, 4], 8]], base: 50, vel: 58, vol: 74 }); }
    if (who === 'choir' || who === 'all') { parts.push({ inst: I.choir, at, mel: m, base: 50, vel: 90, vol: 104, legato: 1.06, pan: 56 }); parts.push({ inst: I.choir, at, mel: m, base: 62, vel: 62, vol: 70, legato: 1.06, pan: 76 }); }
    if (who === 'all') parts.push({ inst: I.strings, at, mel: m, base: 62, vel: 74, vol: 84, legato: 1.05 });
    parts.push({ inst: I.harp, at, mel: rep(4, (b) => (b === 3 ? '0/1 4/1 7/1 9/1 7/1 4/1 2/1 1/1' : '0/1 4/1 7/1 8/1 9/1 8/1 7/1 4/1')).join(' '), base: 50, vel: i ? 56 : 44, vol: 78, pan: 88 });
  });
  const len = 8 + 6 * 32;
  parts.push({ inst: I.choir, chords: rep(len / 16, () => [[[0, 4], 16]]), at: 0, base: 38, vel: 74, vol: 84, legato: 1.08 });
  parts.push({ inst: I.strings, chords: rep(len / 16, () => [[[0, 7], 16]]), at: 0, base: 26, vel: 66, vol: 72, legato: 1.08 });
  parts.push({ inst: I.bells, drum: rep(7, (i) => [[i * 32 + (i ? 8 - 32 + 0 : 0), 50, 82], [i * 32 + (i ? -20 : 4), 57, 52]]).filter(([t]) => t >= 0), vol: 72, pan: 40, hold: 8 });
  parts.push({ inst: I.timpani, drum: rep(5, (i) => [[40 + i * 32, 38, 78], [40 + i * 32 + 24, 38, 60], [40 + i * 32 + 28, 45, 64]]), vol: 88 });
  return { id: 'bizans', bpm: 66, scale: DOUBLE_HARMONIC, len, parts };
}

/** Roma: lejyon yürüyüşü, beşli aralıklı borular */
function rome() {
  const F = '0/3! 0/1 4/4 | 4/1 5/1 4/1 3/1 4/4 | 7/3! 6/1 4/2 5/2 | 4/2 3/1 1/1 0/4';
  const G = '2/3! 3/1 4/2 2/2 | 3/2 4/1 5/1 4/4 | 6/3! 5/1 4/2 3/2 | 2/1 3/1 1/2 0/4';
  const H = '4/2 6/2 7/4 | 8/2 7/1 6/1 4/4 | 5/2 7/2 8/2 9/2 | 8/2 6/2 7/4';
  const L = '0/2 2/2 4/2 7/2 | 6/2 4/2 3/4 | 2/2 4/2 5/2 4/2 | 3/2 1/2 0/4';
  const ch = [[[0, 4, 7, 9], 8], [[-1, 1, 3, 6], 8], [[2, 4, 6, 9], 8], [[0, 4, 7, 9], 8]];
  const parts = [];
  const form = [F, F, G, L, H, F, G, H];
  form.forEach((m, i) => {
    const at = 16 + i * 32, soft = m === L;
    if (soft) {
      parts.push({ inst: I.flute, at, mel: m, base: 74, vel: 76, vol: 88 });
      parts.push({ inst: I.harp, at, mel: rep(4, () => '0/1 4/1 7/1 9/1 7/1 4/1 7/1 4/1').join(' '), base: 50, vel: 68, vol: 92 });
    } else {
      parts.push({ inst: i > 3 ? I.trumpet : I.horns, at, mel: m, base: 62, vel: 98, vol: 100, pan: 54 });
      parts.push({ inst: I.trombone, at, mel: m, base: 50, vel: 90, vol: 88, pan: 76 });
      if (i > 0) parts.push({ inst: I.horns, at, mel: m, base: 62, vel: 78, vol: 78, shift: -3, pan: 44 });
      if (i > 3) parts.push({ inst: I.fastStr, at, mel: m, base: 74, vel: 84, vol: 78 });
      parts.push({ inst: I.tuba, at, mel: rep(4, (b) => (b % 2 ? '0/2 0/2 4/2 0/2' : '0/3 0/1 0/2 4/2')).join(' '), base: 38, vel: 90, vol: 88 });
    }
    parts.push({ inst: I.strings, at, chords: ch, base: 50, vel: soft ? 58 : 72, vol: 78, legato: 1.03 });
  });
  const bars = 34;
  parts.push({ kit: 48, drum: rep(bars, (b) => { const q = b >= 14 && b < 18; return [[0, 38, 84], [2, 38, 56], [3, 38, 62], [4, 38, 80], [6, 38, 60], [6.5, 38, 50], [7, 38, 66], [7.5, 38, 56]].map(([t, n, v]) => [b * 8 + t, n, q ? v * 0.45 : v]); }), vol: 74 });
  parts.push({ inst: I.timpani, drum: rep(bars, (b) => (b >= 14 && b < 18 ? [] : [[b * 8, 38, 108], [b * 8 + 4, b % 2 ? 45 : 38, 92], ...(b % 4 === 3 ? [[b * 8 + 6, 45, 88], [b * 8 + 7, 45, 96]] : [])])), vol: 104 });
  parts.push({ inst: I.crash, drum: form.flatMap((m, i) => (m === L ? [] : [[16 + i * 32, 60, 74]])), vol: 58 });
  return { id: 'roma', bpm: 104, scale: DORIAN, len: bars * 8, parts };
}

/** Orta Doğu: ud, ney ve kanun; maksum usulü */
function caravan() {
  const A = '0/1! 1/1 2/2 3/1 2/1 1/1 2/1 | 3/2 4/1 3/1 2/2~ 1/1 0/1 | 4/1! 5/1 4/1 3/1 4/2 3/1 2/1 | 1/1 2/1 1/1 -1/1 0/4~';
  const B = '4/2! 6/1 5/1 4/3~ 3/1 | 5/1 4/1 3/1 2/1 3/2~ 4/2 | 6/2! 7/1 6/1 5/1 4/1 5/2~ | 4/1 3/1 2/1 1/1 0/4';
  const C = '7/4 8/1 7/1 6/2~ | 7/3 6/1 5/1 4/3~ | 5/2 6/1 5/1 4/2 3/2~ | 2/1 3/1 2/1 1/1 0/4';
  const parts = [];
  const form = [[A, 'oud'], [A, 'oud+kanun'], [C, 'ney'], [B, 'fiddle'], [A, 'oud+kanun'], [C, 'ney+str'], [B, 'fiddle+kanun'], [A, 'all']];
  form.forEach(([m, who], i) => {
    const at = 16 + i * 32, has = (x) => who.includes(x) || who === 'all';
    if (has('oud')) parts.push({ inst: I.oud, at, mel: m, base: 52, vel: 100, vol: 112, pan: 50 });
    if (has('kanun')) parts.push({ inst: I.kanun, at, mel: m, base: 64, vel: 74, vol: 80, pan: 90, roll: true });
    if (has('ney')) parts.push({ inst: I.ney, at, mel: m, base: 64, vel: 84, vol: 100, legato: 1.05 });
    if (has('fiddle')) parts.push({ inst: I.fiddle, at, mel: m, base: 64, vel: 84, vol: 86, legato: 1.02, pan: 70 });
    if (has('str')) parts.push({ inst: I.fastStr, at, mel: m, base: 64, vel: 72, vol: 80, legato: 1.03 });
    if (!who.startsWith('oud')) parts.push({ inst: I.oud, at, mel: rep(4, () => '0/1 0/1 4/1 0/1 0/1 7/1 4/1 1/1').join(' '), base: 40, vel: 78, vol: 92, pan: 50 });
    parts.push({ inst: I.bass, at, mel: rep(4, () => '0/3 0/1 4/2 0/2').join(' '), base: 28, vel: 84, vol: 90 });
    parts.push({ inst: I.strings, at, chords: rep(2, () => [[[0, 4], 16]]), base: 40, vel: 56, vol: 62, legato: 1.05 });
  });
  const bars = 34;
  // Maksum: düm tek - tek düm - tek - (bongo/konga kiti darbuka yerine)
  parts.push({ kit: 0, drum: rep(bars, (b) => [[0, 64, 112], [1, 60, 84], [3, 60, 92], [4, 64, 106], [6, 60, 90], [2.5, 61, 42], [5, 61, 44], [5.5, 61, 40], [7, 61, 48], [7.5, 61, 44], ...(b % 4 === 3 ? [[6.5, 60, 70], [7, 60, 76], [7.5, 60, 84]] : [])].map(([t, n, v]) => [b * 8 + t, n, v])), vol: 108, pan: 60 });
  parts.push({ inst: I.taiko, drum: rep(bars, (b) => [[b * 8, 45, 82], [b * 8 + 4, 45, 70]]), vol: 76 });
  parts.push({ inst: I.tamb, drum: rep(bars - 2, (b) => [1, 3, 5, 6, 7].map((t) => [(b + 2) * 8 + t, 60, t === 3 ? 62 : 40])), vol: 62, pan: 96 });
  return { id: 'kervan', bpm: 100, scale: HICAZ, len: bars * 8, parts };
}

/** Rus bozkırı: erkek korosu, balalayka tremolosu, gusli ve çanlar */
function steppe() {
  const A = '0/2 2/2 4/3 3/1 | 2/2 1/2 2/4 | 3/2 5/2 4/2 3/2 | 2/1 1/1 -1/2 0/4';
  const B = '7/3! 6/1 5/2 4/2 | 5/2 6/2 4/4 | 3/3 4/1 5/2 3/2 | 4/2 2/2 1/2 4/2';
  const C = '7/3! 8/1 9/2 8/1 7/1 | 6/2 7/2 4/4 | 5/2 4/2 3/2 2/2 | 1/2 -1/2 0/4';
  const cA = [[[0, 2, 4], 8], [[-1, 1, 4], 8], [[3, 5, 7], 8], [[-3, -1, 1], 4], [[0, 2, 4], 4]];
  const cB = [[[0, 2, 4], 4], [[5, 7, 9], 4], [[3, 5, 7], 4], [[2, 4, 6], 4], [[3, 5, 7], 8], [[4, 6, 8], 8]];
  const cC = [[[0, 4, 7], 8], [[2, 4, 6], 8], [[3, 5, 7], 8], [[-3, -1, 1], 4], [[0, 2, 4], 4]];
  const parts = [];
  const form = [[A, cA, 1], [A, cA, 2], [B, cB, 3], [C, cC, 3], [A, cA, 2], [B, cB, 4], [C, cC, 4]];
  form.forEach(([m, c, lvl], i) => {
    const at = 8 + i * 32;
    parts.push({ inst: I.choir, at, mel: m, base: 45, vel: 78 + lvl * 7, vol: 104, legato: 1.05, pan: 58 });
    parts.push({ inst: I.choir, at, chords: c, base: 45, vel: 58 + lvl * 5, vol: 76, legato: 1.05, pan: 78 });
    if (lvl > 1) parts.push({ inst: I.mandolin, at, mel: m, base: 69, vel: 62 + lvl * 4, vol: 74, roll: true, pan: 90 });
    if (lvl > 2) parts.push({ inst: I.fastStr, at, mel: m, base: 57, vel: 82, vol: 86, legato: 1.03 });
    if (lvl > 3) parts.push({ inst: I.horns, at, mel: m, base: 57, vel: 84, vol: 80 });
    parts.push({ inst: I.kanun, at, arp: c, base: 57, vel: 60, vol: 74, pan: 40 });
    parts.push({ inst: I.strings, at, chords: c, base: 33, vel: 66, vol: 74, legato: 1.04 });
    if (lvl > 1) parts.push({ inst: I.taiko, drum: rep(4, (b) => [[at + b * 8, 40, 84 + lvl * 6], [at + b * 8 + 4, 43, 64 + lvl * 5], ...(lvl > 2 ? [[at + b * 8 + 6, 43, 70], [at + b * 8 + 7, 43, 78]] : [])]), vol: 92 });
  });
  const len = 8 + 7 * 32;
  parts.push({ inst: I.bells, drum: [[0, 45, 84], [4, 52, 62], ...rep(6, (i) => [[40 + i * 32, 45, 66]])], vol: 70, hold: 8, pan: 36 });
  return { id: 'bozkir', bpm: 80, scale: MINOR, len, parts };
}

export const SONGS = [mehter(), byzantium(), rome(), caravan(), steppe()];
