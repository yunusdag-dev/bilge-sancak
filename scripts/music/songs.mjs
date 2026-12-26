/**
 * Oyunun özgün müzikleri: nota olarak yazılmış altı parça, her devlete bir tane.
 * Ezgi biçimi: "derece/süre" (süre: sekizlik). Derece 0 = karar sesi, 7 = bir oktav üstü,
 * .5 = yarım ses tizi (6.5 = yeden ses), r = sus, sondaki ~ = üstten çarpma (süsleme), ! = vurgu. | yalnızca okunurluk içindir.
 */
export const HICAZ = [0, 1, 4, 5, 7, 8, 10];
export const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const MINOR = [0, 2, 3, 5, 7, 8, 10];

// GeneralUser GS çalgıları [banka, program]
const I = {
  zurna: [0, 111], trumpet: [0, 56], horns: [0, 60], brass: [0, 61], trombone: [0, 57], tuba: [0, 58],
  choir: [0, 52], oohs: [0, 53], strings: [0, 49], fastStr: [0, 48], tremolo: [0, 44], cello: [0, 42], bass: [0, 43],
  harp: [0, 46], bells: [8, 14], oud: [0, 24], kanun: [0, 15], ney: [0, 77], fiddle: [0, 110], mandolin: [16, 25],
  taiko: [0, 116], davul: [8, 116], tom: [0, 117], timpani: [0, 47], tamb: [12, 119], crash: [11, 119], oboe: [0, 68],
  organ: [0, 19], harpsi: [0, 6], sitar: [0, 104],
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

/** Memlük: ud, ney ve kanun; maksum usulü */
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

/** Safevî: İsfahan makamı havasında 6/8 saray dansı; santur, kemançe, ney ve def */
function isfahan() {
  const A = '4/2 5/1 4/1 3/1 2/1 | 3/2~ 2/1 1/2 0/1 | 2/1 3/1 4/1 5/2 4/1 | 4/6~ | 7/2! 6/1 5/1 4/1 3/1 | 4/2~ 3/1 2/2 1/1 | 2/1 1/1 0/1 1/2 -1/1 | 0/6~';
  const B = '7/3! 8/2 7/1 | 9/2~ 8/1 7/3 | 8/1 7/1 6/1 7/2 5/1 | 4/6~ | 5/2 6/1 7/2 8/1 | 7/1 6/1 5/1 4/3~ | 5/1 4/1 3/1 2/2 1/1 | 0/6~';
  const C = '0/3 2/2 3/1 | 4/6~ | 5/2 4/1 3/2 4/1 | 2/6~ | 3/3 4/2 5/1 | 4/2~ 3/1 2/2 3/1 | 1/2 2/1 -1/3 | 0/6';
  const cA = [[[0, 2, 4], 24], [[0, 2, 4], 12], [[-3, -1, 1], 6], [[0, 2, 4], 6]];
  const cB = [[[0, 2, 4], 12], [[-3, -1, 1], 6], [[2, 4, 6], 6], [[3, 5, 7], 6], [[0, 2, 4], 6], [[-3, -1, 1], 6], [[0, 2, 4], 6]];
  const cC = [[[0, 2, 4], 12], [[3, 5, 7], 6], [[0, 2, 4], 6], [[3, 5, 7], 6], [[0, 2, 4], 6], [[-3, -1, 1], 6], [[0, 2, 4], 6]];
  const form = [[A, cA, 'santur'], [A, cA, 'santur+kemance'], [B, cB, 'kemance'], [C, cC, 'ney'], [B, cB, 'kemance+str'], [A, cA, 'all']];
  const parts = [];
  form.forEach(([m, c, who], i) => {
    const at = 12 + i * 48, has = (x) => who.includes(x) || who === 'all';
    if (has('santur')) parts.push({ inst: I.kanun, at, mel: m, base: 62, vel: 88, vol: 100, pan: 48, roll: true });
    else parts.push({ inst: I.kanun, at, arp: c, base: 62, vel: 58, vol: 100, pan: 48 });
    if (has('kemance')) parts.push({ inst: I.fiddle, at, mel: m, base: 62, vel: 82, vol: 84, legato: 1.03, pan: 78 });
    if (has('ney')) parts.push({ inst: I.ney, at, mel: m, base: 62, vel: 86, vol: 104, legato: 1.05 });
    if (has('str')) parts.push({ inst: I.fastStr, at, mel: m, base: 62, vel: 72, vol: 80, legato: 1.03 });
    parts.push({ inst: I.sitar, at, mel: rep(8, () => '0/2 0/1 4/1 0/1 7/1').join(' '), base: 38, vel: 66, vol: 66, pan: 92 });
    parts.push({ inst: I.strings, at, chords: c, base: 50, vel: i ? 58 : 44, vol: 66, legato: 1.04 });
    parts.push({ inst: I.bass, at, mel: c.map(([d, len]) => rep(len / 6, () => `${d[0]}/3 ${d[0]}/2 ${d[2]}/1`).join(' ')).join(' '), base: 38, vel: 78, vol: 84 });
  });
  const bars = 50;
  const quiet = (b) => b >= 26 && b < 34; // ney bölümünde def geri çekilir
  parts.push({ inst: I.taiko, drum: rep(bars, (b) => [[0, 45, 100], [3, 47, 74], ...(b % 4 === 3 ? [[4, 47, 70], [5, 47, 78]] : [])].map(([t, n, v]) => [b * 6 + t, n, quiet(b) ? v * 0.6 : v])), vol: 92 });
  parts.push({ inst: I.tamb, drum: rep(bars, (b) => [0, 2, 3, 5].map((t) => [b * 6 + t, 60, (t === 2 || t === 5 ? 62 : 44) * (quiet(b) ? 0.6 : 1)])), vol: 70, pan: 90 });
  return { id: 'isfahan', bpm: 108, scale: HARMONIC_MINOR, len: bars * 6, parts };
}

/** Habsburg: 17. yüzyılın anonim La Folia akor dizisi üstüne tema, çeşitleme ve tören bitişi */
function folia() {
  const T = '0/2 0/3! 1/1 | 1/2 -0.5/4 | 0/2 0/3! 1/1 | 1/6 | 2/2 2/3! 3/1 | 3/2 1/4';
  const T1 = T + ' | 0/2 2/1 1/1 0/2 | -0.5/6', T2 = T + ' | 2/1 1/1 0/2 -0.5/2 | 0/6';
  const V = '0/1! 1/1 2/1 1/1 2/1 0/1 | 1/1 -0.5/1 1/1 2/1 3/1 1/1 | 2/1! 3/1 4/1 3/1 4/1 2/1 | 3/1 1/1 3/1 4/1 5/1 3/1 | 4/1! 5/1 6/1 5/1 6/1 4/1 | 5/1 3/1 5/1 4/1 3/1 1/1';
  const V1 = V + ' | 2/1 4/1 3/1 2/1 1/1 0/1 | -0.5/2 1/2 4/2', V2 = V + ' | 2/1 4/1 3/1 1/1 -0.5/1 1/1 | 0/6';
  const i = [0, 2, 4], D = [-3, -0.5, 1], VII = [-1, 1, 3], III = [2, 4, 6];
  const c0 = [[i, 6], [D, 6], [i, 6], [VII, 6], [III, 6], [VII, 6]];
  const c1 = [...c0, [i, 6], [D, 6]], c2 = [...c0, [i, 2], [D, 4], [i, 6]];
  const form = [[T1, c1, 0], [T2, c2, 1], [V1, c1, 2], [V2, c2, 3], [T2, c2, 4]];
  const parts = [];
  form.forEach(([m, c, lvl], k) => {
    const at = k * 48;
    if (lvl < 2) parts.push({ inst: I.oud, at, mel: m, base: 62, vel: 92, vol: 108, pan: 52 });
    if (lvl === 1) parts.push({ inst: I.cello, at, mel: m, base: 50, vel: 74, vol: 88, legato: 1.03, pan: 76 });
    if (lvl === 2 || lvl === 3) parts.push({ inst: I.harpsi, at, mel: m, base: 74, vel: 82, vol: 84, pan: 50 });
    if (lvl === 3) parts.push({ inst: I.fastStr, at, mel: m, base: 62, vel: 78, vol: 80, pan: 76 });
    if (lvl === 4) {
      parts.push({ inst: I.trumpet, at, mel: m, base: 62, vel: 96, vol: 92, pan: 54 });
      parts.push({ inst: I.choir, at, mel: m, base: 62, vel: 84, vol: 88, legato: 1.05, pan: 72 });
      parts.push({ inst: I.horns, at, chords: c, base: 50, vel: 76, vol: 74, pan: 84 });
    }
    parts.push({ inst: I.harp, at, arp: lvl < 4 ? c.filter(([, len]) => len > 0) : c, base: 62, vel: 54, vol: 74, pan: 88 });
    parts.push({ inst: I.organ, at, chords: c, base: 50, vel: 40 + lvl * 8, vol: 40 + lvl * 6, legato: 1.02 });
    parts.push({ inst: I.strings, at, chords: c, base: 50, vel: 50 + lvl * 7, vol: 74, legato: 1.03 });
    parts.push({ inst: I.bass, at, mel: c.map(([d, len]) => (len === 6 ? `${d[0]}/2 ${d[0]}/4` : `${d[0]}/${len}`)).join(' '), base: 38, vel: 74 + lvl * 4, vol: 88 });
    if (lvl) parts.push({ inst: I.timpani, drum: rep(8, (b) => [[at + b * 6, 38, 60 + lvl * 10], [at + b * 6 + 2, b % 2 ? 45 : 38, 50 + lvl * 10], ...(b === 7 ? [[at + 46, 45, 60 + lvl * 8], [at + 47, 45, 66 + lvl * 8]] : [])]), vol: 92 });
    if (lvl > 1) parts.push({ inst: I.tamb, drum: rep(8, (b) => [2, 4, 5].map((t) => [at + b * 6 + t, 60, t === 2 ? 60 : 42])), vol: 58, pan: 96 });
  });
  return { id: 'folya', bpm: 84, scale: MINOR, len: 5 * 48, parts };
}

/** Fransa: noktalı ritimli saray yürüyüşü; obua, klavsen ve trampet */
function parade() {
  const A1 = '0/3! 1/1 2/3 3/1 | 4/2 4/1 5/1 4/4 | 3/3! 2/1 1/3 2/1 | 3/1 2/1 1/1 0/1 1/4~';
  const A2 = '0/3! 1/1 2/3 3/1 | 4/2 5/1 6/1 7/4 | 6/1 5/1 4/2 3/1 2/1 1/2 | 2/1 1/2~ 1/1 0/4';
  const B1 = '4/3! 4/1 7/3 6/1 | 5/1 6/1 7/1 5/1 4/4 | 3/3! 3/1 5/3 4/1 | 3/1 2/1 1/1 2/1 1/4~';
  const B2 = '7/3! 8/1 9/2 8/1 7/1 | 6/1 7/1 8/1 6/1 4/4 | 5/2! 4/1 3/1 2/2 3/1 1/1 | 2/1 1/2~ 1/1 0/4';
  const t = [0, 2, 4], s = [3, 5, 7], d = [-3, -1, 1], ii = [1, 3, 5];
  const a1 = [[t, 8], [t, 8], [d, 8], [d, 8]], a2 = [[t, 8], [t, 8], [s, 4], [d, 4], [d, 4], [t, 4]];
  const b1 = [[t, 8], [s, 4], [t, 4], [s, 8], [d, 8]], b2 = [[t, 8], [d, 8], [s, 4], [ii, 4], [d, 4], [t, 4]];
  const form = [[A1, a1, 1], [A2, a2, 2], [B1, b1, 1], [B2, b2, 2], [A1, a1, 0], [A2, a2, 0], [B1, b1, 3], [B2, b2, 3]];
  const parts = [];
  form.forEach(([m, c, lvl], i) => {
    const at = 16 + i * 32;
    parts.push({ inst: lvl ? I.oboe : I.flute, at, mel: m, base: lvl ? 67 : 79, vel: 84, vol: lvl ? 90 : 100, pan: 52 });
    if (lvl) parts.push({ inst: I.bassoon, at, mel: m, base: 55, vel: 72, vol: 74, pan: 76 });
    if (lvl > 1) parts.push({ inst: I.fastStr, at, mel: m, base: 67, vel: 78, vol: 80, pan: 80 });
    if (lvl > 2) parts.push({ inst: I.trumpet, at, mel: m, base: 67, vel: 92, vol: 86 });
    parts.push({ inst: I.harpsi, at, arp: c, base: 67, vel: 62, vol: lvl ? 66 : 88, pan: 40 });
    parts.push({ inst: I.strings, at, chords: c, base: 55, vel: 54 + lvl * 8, vol: 72, legato: 1.02 });
    parts.push({ inst: lvl ? I.cello : I.pizz, at, mel: c.map(([x, len]) => rep(len / 4, () => `${x[0]}/3 ${x[0]}/1`).join(' ')).join(' '), base: 43, vel: 82, vol: 92 });
  });
  const bars = 34, quiet = (b) => b >= 18 && b < 26; // flüt ve klavsen bölümü
  parts.push({ kit: 48, drum: rep(bars, (b) => [[0, 38, 80], [3, 38, 54], [4, 38, 74], [6, 38, 52], [6.5, 38, 44], [7, 38, 62], ...(b % 4 === 3 ? [[5, 38, 56], [5.5, 38, 50], [7.5, 38, 66]] : [])].map(([x, n, v]) => [b * 8 + x, n, quiet(b) ? v * 0.4 : v])), vol: 70 });
  parts.push({ inst: I.timpani, drum: rep(bars, (b) => (quiet(b) ? [] : [[b * 8, 43, 96], [b * 8 + 4, b % 2 ? 38 : 43, 80], ...(b % 4 === 3 ? [[b * 8 + 7, 38, 84]] : [])])), vol: 92 });
  return { id: 'kral', bpm: 100, scale: MAJOR, len: bars * 8, parts };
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

export const SONGS = [mehter(), caravan(), isfahan(), folia(), parade(), steppe()];
