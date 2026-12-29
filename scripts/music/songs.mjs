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

/** Ezginin uzunluğu (sekizlik). */
const lenOf = (mel) => mel.split(/\s+/).reduce((n, tok) => n + (tok === '|' ? 0 : +/\/([\d.]+)/.exec(tok)[1]), 0);

/** Çeşitleme: uzun seslerin sonuna bir sonraki sese yürüyen geçit notası koyar; ezgi tanınır ama akar. */
function vary(mel) {
  const toks = mel.split(/\s+/), notes = toks.filter((x) => x !== '|');
  let k = 0;
  return toks.map((tok) => {
    if (tok === '|') return tok;
    const next = parseFloat(notes[++k]), m = /^(-?\d+)\/([23])(~?)(!?)$/.exec(tok.replace('!~', '~!'));
    if (!m || Number.isNaN(next)) return tok;
    const d = +m[1], gap = Math.round(next) - d;
    const step = gap === 0 ? d + 1 : Math.abs(gap) > 1 ? d + Math.sign(gap) : d - Math.sign(gap);
    return d + '/' + (m[2] - 1) + m[3] + m[4] + ' ' + step + '/1';
  }).join(' ');
}

/**
 * Bölümleri art arda dizer. Bölüm: [ölçü sayısı, ses gücü, (at, bars, ek) => ...]. ek: parça ekler.
 * tone: { low, high, gain } desibel; telefon hoparlörünün veremediği bası kısmak ve parçaları eşit güce getirmek için.
 * dyn: bölümlerin genel ses gücü; son bölüm girişin gücüne iner, parça başa dönerken sıçrama olmaz.
 */
function compose({ id, bpm, scale, bar, tone = {} }, sections) {
  const parts = [], dyn = [];
  let at = 0;
  for (const [bars, loud, fill] of sections) {
    const add = (p) => {
      if (p.mel && lenOf(p.mel) !== bars * bar) throw new Error(id + ': ezgi ' + lenOf(p.mel) + ', bölüm ' + bars * bar + ' sekizlik: ' + p.mel.slice(0, 40));
      parts.push({ at, ...p });
    };
    /** Vurmalı: her ölçü için [zaman, nota, güç]. */
    const beat = (p, f) => parts.push({ ...p, drum: rep(bars, (b) => f(b).map(([t, n, v]) => [at + b * bar + t, n, v])) });
    fill(add, beat, bars);
    dyn.push([at + bar / 2, loud], [at + (bars - 0.5) * bar, loud]);
    at += bars * bar;
  }
  return { id, bpm, scale, len: at, parts, dyn, tone };
}
const last = (b, xs) => (b % 4 === 3 ? xs : []);

/** Osmanlı: mehter yürüyüşü, Re hicaz. Giriş: uzaktan gelen davullar; köprü: ney ve kanun; sonra bütün takım. */
function mehter() {
  const A1 = '4/2! 4/1 3/1 4/2 5/1~ 4/1 | 3/2 2/1 3/1 4/4~ | 4/2! 5/1 6/1 5/2 4/1 3/1 | 2/1 3/1 2/1 1/1~ 0/4';
  const A2 = '0/2! 0/1 1/1 2/2 3/1~ 2/1 | 1/1 2/1 3/1 2/1 1/2~ 0/2 | 2/2! 3/1 4/1 3/1 2/1 1/1 2/1 | 1/2~ 1/1 -1/1 0/4';
  const B1 = '7/2! 7/1 6/1 7/2 8/1~ 7/1 | 6/1 5/1 6/1 7/1 6/2~ 4/2 | 5/2! 6/1 5/1 4/2 3/1 4/1 | 5/1 4/1 3/1 2/1 3/1 4/3~';
  const B2 = '7/2! 9/1 8/1 7/2 6/1 7/1 | 6/1 5/1 4/1 5/1 6/2~ 5/2 | 4/2! 5/1 4/1 3/1 2/1 3/1 4/1 | 3/1 2/1 1/1 2/1 0/4~';
  const C1 = '4/3 5/1 4/2 3/1 2/1 | 3/2~ 2/1 1/1 2/4 | 1/3 2/1 3/2 4/1 5/1 | 4/6~ r/2';
  const C2 = '7/3 6/1 5/2 4/1 5/1 | 6/2~ 5/1 4/1 5/4 | 4/2 3/1 2/1 3/2 2/1 1/1 | 1/2~ -1/2 0/4';
  const IN = 'r/8 | r/8 | 0/4 1/2 2/2 | 3/4~ 2/2 1/2 | 2/2 1/1 0/1 1/2 -1/2 | 0/6~ r/2';
  const OUT = '2/2 3/1 4/1 3/1 2/1 1/1 2/1 | 1/2~ 1/1 -1/1 0/4 | r/8 | r/8';
  // lvl 0: uzaktan, 1: köprü, 2: takım, 3: borularla, 4: koroyla tam
  const full = (m1, m2, lvl) => (add, beat, bars) => {
    const m = m1 + ' | ' + m2;
    add({ inst: I.zurna, mel: m, base: 74, vel: 86, pan: 42, vol: 72 });
    add({ inst: I.zurna, mel: m, base: 74, vel: 76, pan: 88, vol: 60, detune: 9, late: 0.018 });
    if (lvl > 2) add({ inst: I.trumpet, mel: m, base: 62, vel: 84, pan: 64, vol: 74 });
    if (lvl > 2) add({ inst: I.horns, chords: rep(bars, (b) => [[b % 4 === 3 ? [-1, 4] : [0, 4], 8]]), base: 50, vel: 66, vol: 62, pan: 30 });
    if (lvl > 3) add({ inst: I.choir, chords: rep(bars, (b) => [[b % 4 === 3 ? [1, 4] : [0, 4, 7], 8]]), base: 50, vel: 74, vol: 70, pan: 74, legato: 1.04 });
    if (lvl > 3) add({ inst: I.kanun, mel: vary(m1) + ' | ' + vary(m2), base: 74, vel: 66, vol: 62, pan: 98 });
    add({ inst: I.strings, chords: rep(bars, () => [[[0, 4, 7], 8]]), base: 38, vel: 62, vol: 66 });
    add({ inst: I.bass, mel: rep(bars, (b) => (b % 4 === 3 ? '0/2 -1/2 0/4' : b % 4 === 1 && lvl > 2 ? '0/2 4/2 3/1 2/1 1/2' : '0/3 0/1 4/2 0/2')).join(' '), base: 38, vel: 84, vol: 82 });
    drums(beat, 1, lvl > 2);
  };
  const drums = (beat, k, busy) => {
    beat({ inst: I.taiko, vol: 112 }, (b) => [[0, 41, 116 * k], [4, 41, 102 * k], ...last(b, [[6, 43, 90 * k], [7, 43, 96 * k]])]);
    beat({ inst: I.davul, vol: 104, pan: 46 }, (b) => [[0, 45, 110 * k], [2, 52, 74 * k], [3, 52, 80 * k], [4, 45, 100 * k], [6, 52, 78 * k], ...(busy && b % 2 ? [[5, 52, 60 * k], [7, 52, 66 * k]] : [])]);
    beat({ inst: I.tom, vol: 84, pan: 86 }, () => [2, 3, 6, 6.5, 7, 7.5].map((t) => [t, 69, (58 + (t === 3 ? 18 : 0)) * k]));
    beat({ inst: I.crash, vol: 60, pan: 74 }, (b) => [[0, 64, (b % 4 ? 46 : 78) * k], [4, 66, 40 * k]]);
  };
  const far = (mel) => (add, beat, bars) => {
    add({ inst: I.strings, chords: [[[0, 4, 7], bars * 8]], base: 38, vel: 56, vol: 66 });
    add({ inst: I.ney, mel, base: 62, vel: 78, vol: 92, legato: 1.05 });
    add({ inst: I.bass, mel: rep(bars, () => '0/8').join(' '), base: 38, vel: 66, vol: 74 });
    beat({ inst: I.taiko, vol: 112 }, (b) => [[0, 41, 74], [4, 41, 58], ...last(b, [[7, 43, 52]])]);
    beat({ inst: I.davul, vol: 104, pan: 46 }, () => [[0, 45, 56], [3, 52, 38], [6, 52, 42]]);
  };
  const bridge = (add, beat, bars) => {
    add({ inst: I.ney, mel: C1 + ' | ' + C2, base: 62, vel: 88, vol: 104, legato: 1.05, pan: 56 });
    add({ inst: I.cello, mel: C1 + ' | ' + C2, base: 50, vel: 66, vol: 80, legato: 1.04, pan: 84 });
    add({ inst: I.kanun, arp: rep(bars, (b) => [[b % 4 === 1 ? [0, 2, 4] : b % 4 === 3 ? [-1, 1, 4] : [0, 3, 4], 8]]), base: 62, vel: 54, vol: 82, pan: 32 });
    add({ inst: I.oohs, chords: rep(bars / 2, () => [[[0, 4], 16]]), base: 50, vel: 60, vol: 70, legato: 1.05 });
    add({ inst: I.strings, chords: rep(bars / 2, () => [[[0, 4, 7], 16]]), base: 38, vel: 54, vol: 66 });
    add({ inst: I.bass, mel: rep(bars, () => '0/4 4/4').join(' '), base: 38, vel: 70, vol: 78 });
    beat({ inst: I.davul, vol: 104, pan: 46 }, (b) => [[0, 45, 72], [4, 45, 56], [6, 52, 44], ...(b > 5 ? [[7, 52, 40 + b * 4]] : [])]);
    beat({ inst: I.tamb, vol: 54, pan: 96 }, () => [2, 6].map((t) => [t, 60, 44]));
  };
  return compose({ id: 'mehter', bpm: 92, scale: HICAZ, bar: 8, tone: { low: -5, gain: 0.4 } }, [
    [6, 1.15, far(IN)], [8, 0.92, full(A1, A2, 2)], [8, 1, full(A1, A2, 3)], [8, 1, full(B1, B2, 3)], [8, 1.08, bridge],
    [8, 0.96, full(vary(A1), vary(A2), 3)], [8, 1.05, full(B1, B2, 4)], [8, 1.05, full(A1, A2, 4)], [4, 1.15, far(OUT)],
  ]);
}

/** Memlük: ud, ney ve kanun; maksum usulü. Giriş: ud taksimi; köprü: kemençe ile ney söyleşir. */
function caravan() {
  const A = '0/1! 1/1 2/2 3/1 2/1 1/1 2/1 | 3/2 4/1 3/1 2/2~ 1/1 0/1 | 4/1! 5/1 4/1 3/1 4/2 3/1 2/1 | 1/1 2/1 1/1 -1/1 0/4~';
  const B = '4/2! 6/1 5/1 4/3~ 3/1 | 5/1 4/1 3/1 2/1 3/2~ 4/2 | 6/2! 7/1 6/1 5/1 4/1 5/2~ | 4/1 3/1 2/1 1/1 0/4';
  const C = '7/4 8/1 7/1 6/2~ | 7/3 6/1 5/1 4/3~ | 5/2 6/1 5/1 4/2 3/2~ | 2/1 3/1 2/1 1/1 0/4';
  const D1 = '0/4 1/2 2/2 | 3/4~ 2/2 1/2 | 2/3 3/1 4/2 3/2 | 2/2 1/2 0/4';
  const D2 = '4/4 5/2 6/2 | 7/4~ 6/2 5/2 | 6/3 5/1 4/2 3/2 | 4/2 2/2 1/2 0/2';
  const IN = '0/3 1/1 2/1 1/1 0/2 | r/8 | 4/3! 3/1 2/1 3/1 1/2~ | 0/4 r/4 | 7/3! 6/1 5/1 4/1 5/2~ | 4/2 3/1 2/1 3/4~ | 2/1 3/1 2/1 1/1 0/2 1/1 -1/1 | 0/4 0/1 1/1 2/1 4/1';
  const OUT = '4/1 5/1 4/1 3/1 4/2 3/1 2/1 | 1/1 2/1 1/1 -1/1 0/4~ | 0/2 1/1 2/1 1/4~ | 0/4 r/4';
  const play = (m, who, lvl = 1) => (add, beat, bars) => {
    const has = (x) => who.includes(x);
    if (has('oud')) add({ inst: I.oud, mel: m, base: 52, vel: 100, vol: 112, pan: 48 });
    if (has('kanun')) add({ inst: I.kanun, mel: m, base: 64, vel: 74, vol: 80, pan: 92, roll: true });
    if (has('ney')) add({ inst: I.ney, mel: m, base: 64, vel: 84, vol: 100, legato: 1.05 });
    if (has('fiddle')) add({ inst: I.fiddle, mel: m, base: 64, vel: 84, vol: 86, legato: 1.02, pan: 74 });
    if (has('str')) add({ inst: I.fastStr, mel: m, base: 64, vel: 72, vol: 80, legato: 1.03 });
    if (!has('oud')) add({ inst: I.oud, mel: rep(bars, (b) => (b % 2 ? '0/1 4/1 7/1 4/1 1/1 4/1 0/1 1/1' : '0/1 0/1 4/1 0/1 0/1 7/1 4/1 1/1')).join(' '), base: 40, vel: 78, vol: 92, pan: 48 });
    if (lvl > 1) add({ inst: I.oohs, chords: rep(bars / 2, () => [[[0, 4, 7], 16]]), base: 52, vel: 64, vol: 66, legato: 1.05, pan: 36 });
    add({ inst: I.bass, mel: rep(bars, (b) => (b % 4 === 3 ? '0/3 -1/1 0/2 1/2' : '0/3 0/1 4/2 0/2')).join(' '), base: 28, vel: 84, vol: 90 });
    add({ inst: I.strings, chords: rep(bars / 2, () => [[[0, 4], 16]]), base: 40, vel: 56, vol: 62, legato: 1.05 });
    maksum(beat, 1, lvl);
  };
  // Maksum: düm tek - tek düm - tek - (bongo/konga kiti darbuka yerine)
  const maksum = (beat, k, lvl) => {
    beat({ kit: 0, vol: 108, pan: 60 }, (b) => [[0, 64, 112], [1, 60, 84], [3, 60, 92], [4, 64, 106], [6, 60, 90], [2.5, 61, 42], [5, 61, 44], [5.5, 61, 40], [7, 61, 48], [7.5, 61, 44], ...(lvl > 1 ? [[1.5, 61, 46], [3.5, 61, 50]] : []), ...last(b, [[6.5, 60, 70], [7, 60, 76], [7.5, 60, 84]])].map(([t, n, v]) => [t, n, v * k]));
    beat({ inst: I.taiko, vol: 76 }, () => [[0, 45, 82 * k], [4, 45, 70 * k]]);
    beat({ inst: I.tamb, vol: 62, pan: 98 }, () => [1, 3, 5, 6, 7].map((t) => [t, 60, (t === 3 ? 62 : 40) * k]));
  };
  const free = (mel, k) => (add, beat, bars) => {
    add({ inst: I.oud, mel, base: 52, vel: 88, vol: 112, pan: 48 });
    add({ inst: I.strings, chords: [[[0, 4, 7], bars * 8]], base: 40, vel: 56, vol: 72 });
    add({ inst: I.bass, mel: rep(bars / 2, () => '0/16').join(' '), base: 28, vel: 66, vol: 84 });
    add({ inst: I.harp, mel: rep(bars / 2, () => 'r/8 7/1 9/1 11/1 14/1 r/4').join(' '), base: 52, vel: 46, vol: 74, pan: 96 });
    if (k) beat({ inst: I.tamb, vol: 62, pan: 98 }, (b) => (b < bars / 2 ? [[6, 60, 28]] : [[2, 60, 32], [6, 60, 38]]));
    beat({ inst: I.taiko, vol: 76 }, (b) => (k && b < 4 ? [] : [[0, 45, 58], [4, 45, 40]]));
  };
  const bridge = (add, beat, bars) => {
    const [r8, r32] = [' | r/32', 'r/32 | '];
    add({ inst: I.fiddle, mel: D1 + r8, base: 52, vel: 84, vol: 92, legato: 1.04, pan: 80 });
    add({ inst: I.ney, mel: r32 + D2, base: 64, vel: 88, vol: 104, legato: 1.05, pan: 44 });
    add({ inst: I.cello, mel: r32 + D1, base: 52, vel: 62, vol: 78, legato: 1.04, pan: 86 });
    add({ inst: I.kanun, arp: rep(bars, (b) => [[b % 4 === 1 ? [0, 3, 5] : [0, 2, 4], 8]]), base: 64, vel: 52, vol: 78, pan: 94 });
    add({ inst: I.strings, chords: rep(bars / 2, () => [[[0, 4, 7], 16]]), base: 40, vel: 60, vol: 70, legato: 1.05 });
    add({ inst: I.bass, mel: rep(bars, () => '0/5 0/3').join(' '), base: 28, vel: 76, vol: 88 });
    maksum(beat, 0.55, 1);
  };
  return compose({ id: 'kervan', bpm: 100, scale: HICAZ, bar: 8 }, [
    [8, 1, free(IN, 1)], [4, 0.9, play(A, 'oud')], [4, 0.95, play(A, 'oud+kanun')], [4, 0.95, play(C, 'ney')], [4, 1, play(B, 'fiddle')],
    [4, 1, play(A, 'oud+kanun')], [4, 1, play(C, 'ney+str')], [8, 0.98, bridge], [4, 0.96, play(vary(A), 'oud+ney')], [4, 1, play(vary(B), 'fiddle+kanun', 2)],
    [4, 1.04, play(C, 'ney+str+kanun', 2)], [4, 1.04, play(B, 'fiddle+str+oud', 2)], [4, 1.05, play(A, 'oud+kanun+ney+fiddle+str', 2)], [4, 1.05, play(vary(A), 'oud+kanun+fiddle+str', 2)], [4, 1, free(OUT, 0)],
  ]);
}

/** Safevî: İsfahan makamı havasında 6/8 saray dansı; santur, kemançe, ney ve def. Köprü: yaylılar ve arp. */
function isfahan() {
  const A = '4/2 5/1 4/1 3/1 2/1 | 3/2~ 2/1 1/2 0/1 | 2/1 3/1 4/1 5/2 4/1 | 4/6~ | 7/2! 6/1 5/1 4/1 3/1 | 4/2~ 3/1 2/2 1/1 | 2/1 1/1 0/1 1/2 -1/1 | 0/6~';
  const B = '7/3! 8/2 7/1 | 9/2~ 8/1 7/3 | 8/1 7/1 6/1 7/2 5/1 | 4/6~ | 5/2 6/1 7/2 8/1 | 7/1 6/1 5/1 4/3~ | 5/1 4/1 3/1 2/2 1/1 | 0/6~';
  const C = '0/3 2/2 3/1 | 4/6~ | 5/2 4/1 3/2 4/1 | 2/6~ | 3/3 4/2 5/1 | 4/2~ 3/1 2/2 3/1 | 1/2 2/1 -1/3 | 0/6';
  const D1 = '5/3 4/2 3/1 | 5/4 7/2 | 7/2 5/1 4/2 2/1 | 0/6 | 3/3 4/2 5/1 | 7/4 5/2 | 4/2 3/1 1/3 | 1/2 -1/4';
  const D2 = '4/3 2/2 4/1 | 7/6 | 8/2 7/1 5/3 | 7/2~ 5/1 3/3 | 2/2 3/1 5/3 | 5/2 4/1 3/3 | 2/2 1/1 -1/3 | 0/6';
  const IN = 'r/12 | 4/4 3/2 | 2/3 3/3 | 4/6~ | 2/3 1/2 0/1 | 1/3 -1/3 | 0/6';
  const OUT = '4/2 5/1 4/1 3/1 2/1 | 3/2~ 2/1 1/2 0/1 | 2/3 1/3 | 0/6~ | r/6 | 2/3 -1/3 | 0/6 | r/6';
  const [i, V, III, iv, VI] = [[0, 2, 4], [-3, -1, 1], [2, 4, 6], [3, 5, 7], [-2, 0, 2]];
  const cA = [[i, 24], [i, 12], [V, 6], [i, 6]], cB = [[i, 12], [V, 6], [III, 6], [iv, 6], [i, 6], [V, 6], [i, 6]], cC = [[i, 12], [iv, 6], [i, 6], [iv, 6], [i, 6], [V, 6], [i, 6]];
  const cD1 = [[iv, 12], [VI, 12], [iv, 12], [V, 12]], cD2 = [[i, 12], [iv, 12], [VI, 6], [iv, 6], [V, 6], [i, 6]];
  const low = (c) => c.map(([d, len]) => rep(len / 6, () => d[0] + '/3 ' + d[0] + '/2 ' + d[2] + '/1').join(' ')).join(' ');
  const def = (beat, k, busy) => {
    beat({ inst: I.taiko, vol: 92 }, (b) => [[0, 45, 100 * k], [3, 47, 74 * k], ...last(b, [[4, 47, 70 * k], [5, 47, 78 * k]])]);
    beat({ inst: I.tamb, vol: 70, pan: 92 }, () => [0, 2, 3, 5].map((t) => [t, 60, (t === 2 || t === 5 ? 62 : 44) * k]));
    if (busy) beat({ kit: 0, vol: 88, pan: 34 }, (b) => [[0, 64, 84 * k], [2, 60, 62 * k], [3, 60, 74 * k], [4.5, 61, 44 * k], [5, 60, 58 * k], ...last(b, [[5.5, 60, 66 * k]])]);
  };
  const play = (m, c, who, k = 1, busy = false) => (add, beat, bars) => {
    const has = (x) => who.includes(x);
    if (has('santur')) add({ inst: I.kanun, mel: m, base: 62, vel: 88, vol: 100, pan: 44, roll: true });
    else add({ inst: I.kanun, arp: c, base: 62, vel: 58, vol: 100, pan: 44 });
    if (has('kemance')) add({ inst: I.fiddle, mel: m, base: 62, vel: 82, vol: 84, legato: 1.03, pan: 80 });
    if (has('ney')) add({ inst: I.ney, mel: m, base: 62, vel: 86, vol: 104, legato: 1.05 });
    if (has('str')) add({ inst: I.fastStr, mel: m, base: 62, vel: 72, vol: 80, legato: 1.03 });
    if (has('arp')) add({ inst: I.harp, arp: c, base: 74, vel: 48, vol: 80, pan: 100 });
    if (has('koro')) add({ inst: I.oohs, chords: c, base: 62, vel: 62, vol: 66, legato: 1.05, pan: 60 });
    add({ inst: I.sitar, mel: rep(bars, () => '0/2 0/1 4/1 0/1 7/1').join(' '), base: 38, vel: 66, vol: 62, pan: 94 });
    add({ inst: I.strings, chords: c, base: 50, vel: 56, vol: 66, legato: 1.04 });
    add({ inst: I.bass, mel: low(c), base: 38, vel: 78, vol: 84 });
    def(beat, k, busy);
  };
  const soft = (mel) => (add, beat, bars) => {
    add({ inst: I.kanun, mel, base: 62, vel: 76, vol: 100, pan: 44, roll: true });
    add({ inst: I.harp, arp: [[i, bars * 6 - 12], [V, 6], [i, 6]], base: 62, vel: 46, vol: 80, pan: 100 });
    add({ inst: I.strings, chords: [[i, bars * 6 - 12], [V, 6], [i, 6]], base: 50, vel: 50, vol: 66, legato: 1.04 });
    add({ inst: I.bass, mel: rep(bars, () => '0/6').join(' '), base: 38, vel: 62, vol: 80 });
    beat({ inst: I.tamb, vol: 70, pan: 92 }, () => [[0, 60, 24], [3, 60, 32]]);
  };
  const bridge = (add, beat, bars) => {
    const c = [...cD1, ...cD2], rest = 'r/48';
    add({ inst: I.cello, mel: D1 + ' | ' + rest, base: 50, vel: 84, vol: 100, legato: 1.04, pan: 76 });
    add({ inst: I.ney, mel: rest + ' | ' + D2, base: 62, vel: 88, vol: 104, legato: 1.05, pan: 52 });
    add({ inst: I.fastStr, mel: rest + ' | ' + D2, base: 50, vel: 66, vol: 78, legato: 1.04, pan: 80 });
    add({ inst: I.harp, arp: c, base: 62, vel: 58, vol: 86, pan: 34 });
    add({ inst: I.strings, chords: c, base: 50, vel: 62, vol: 72, legato: 1.05 });
    add({ inst: I.oohs, chords: c, base: 50, vel: 52, vol: 58, legato: 1.05, pan: 90 });
    add({ inst: I.bass, mel: c.map(([d, len]) => rep(len / 6, () => d[0] + '/6').join(' ')).join(' '), base: 38, vel: 74, vol: 84 });
    beat({ inst: I.tamb, vol: 70, pan: 92 }, (b) => [[2, 60, 34], [5, 60, b > bars / 2 ? 46 : 36]]);
    beat({ inst: I.taiko, vol: 92 }, (b) => (b < bars / 2 ? [[0, 45, 44]] : [[0, 45, 62], [3, 47, 46]]));
  };
  return compose({ id: 'isfahan', bpm: 108, scale: HARMONIC_MINOR, bar: 6 }, [
    [8, 0.95, soft(IN)], [8, 0.88, play(A, cA, 'santur', 0.8)], [8, 0.95, play(A, cA, 'santur+kemance')], [8, 1, play(B, cB, 'kemance')], [8, 0.92, play(C, cC, 'ney', 0.6)],
    [8, 1, play(B, cB, 'kemance+str', 1, true)], [16, 0.86, bridge], [8, 0.95, play(vary(A), cA, 'santur+ney+arp')], [8, 1, play(C, cC, 'kemance+str+arp', 0.9, true)],
    [8, 1.05, play(B, cB, 'kemance+str+koro', 1, true)], [8, 1.05, play(A, cA, 'santur+kemance+ney+str+koro', 1, true)], [8, 1.05, soft(OUT)],
  ]);
}

/** Habsburg: 17. yüzyılın anonim La Folia akor dizisi üstüne tema, çeşitlemeler, ağır köprü ve tören bitişi */
function folia() {
  const T = '0/2 0/3! 1/1 | 1/2 -0.5/4 | 0/2 0/3! 1/1 | 1/6 | 2/2 2/3! 3/1 | 3/2 1/4';
  const T1 = T + ' | 0/2 2/1 1/1 0/2 | -0.5/6', T2 = T + ' | 2/1 1/1 0/2 -0.5/2 | 0/6';
  const V = '0/1! 1/1 2/1 1/1 2/1 0/1 | 1/1 -0.5/1 1/1 2/1 3/1 1/1 | 2/1! 3/1 4/1 3/1 4/1 2/1 | 3/1 1/1 3/1 4/1 5/1 3/1 | 4/1! 5/1 6/1 5/1 6/1 4/1 | 5/1 3/1 5/1 4/1 3/1 1/1';
  const V1 = V + ' | 2/1 4/1 3/1 2/1 1/1 0/1 | -0.5/2 1/2 4/2', V2 = V + ' | 2/1 4/1 3/1 1/1 -0.5/1 1/1 | 0/6';
  const W = '4/4 3/1 2/1 | 1/4 -0.5/2 | 0/4 2/1 4/1 | 3/6 | 4/4 5/1 6/1 | 5/1 3/5 | 2/3 4/3 | 4/2 1/2 -0.5/2';
  const X = '0/1! 2/1 4/1 7/1 4/1 2/1 | -0.5/1 1/1 4/1 6.5/1 4/1 1/1 | 0/1! 2/1 4/1 7/1 4/1 2/1 | -1/1 1/1 3/1 6/1 3/1 1/1 | 2/1! 4/1 6/1 9/1 6/1 4/1 | 1/1 3/1 6/1 8/1 6/1 3/1 | 2/1 0/1 -0.5/2 1/2 | 0/6';
  const i = [0, 2, 4], D = [-3, -0.5, 1], VII = [-1, 1, 3], III = [2, 4, 6];
  const c0 = [[i, 6], [D, 6], [i, 6], [VII, 6], [III, 6], [VII, 6]];
  const c1 = [...c0, [i, 6], [D, 6]], c2 = [...c0, [i, 2], [D, 4], [i, 6]];
  const low = (c) => c.map(([d, len]) => (len === 6 ? d[0] + '/2 ' + d[0] + '/4' : d[0] + '/' + len)).join(' ');
  const play = (m, c, lvl, who) => (add, beat) => {
    const has = (x) => who.includes(x);
    if (has('lavta')) add({ inst: I.oud, mel: m, base: 62, vel: 92, vol: 108, pan: 48 });
    if (has('cello')) add({ inst: I.cello, mel: m, base: 50, vel: 74, vol: 88, legato: 1.03, pan: 78 });
    if (has('klavsen')) add({ inst: I.harpsi, mel: m, base: 74, vel: 82, vol: 84, pan: 46 });
    if (has('keman')) add({ inst: I.fastStr, mel: m, base: 62, vel: 78, vol: 80, pan: 80 });
    if (has('obua')) add({ inst: I.oboe, mel: m, base: 62, vel: 82, vol: 86, pan: 58, legato: 1.02 });
    if (has('ust')) add({ inst: I.fastStr, mel: X, base: 74, vel: 60, vol: 66, pan: 98 }); // temanın üstünde akan ikinci ses
    if (has('boru')) {
      add({ inst: I.trumpet, mel: m, base: 62, vel: 96, vol: 92, pan: 52 });
      add({ inst: I.choir, mel: m, base: 62, vel: 84, vol: 88, legato: 1.05, pan: 74 });
      add({ inst: I.horns, chords: c, base: 50, vel: 76, vol: 74, pan: 88 });
    }
    add({ inst: I.harp, arp: c, base: 62, vel: 54, vol: 74, pan: 92 });
    add({ inst: I.organ, chords: c, base: 50, vel: 40 + lvl * 8, vol: 40 + lvl * 6, legato: 1.02 });
    add({ inst: I.strings, chords: c, base: 50, vel: 50 + lvl * 7, vol: 74, legato: 1.03 });
    add({ inst: I.bass, mel: low(c), base: 38, vel: 74 + lvl * 4, vol: 88 });
    if (lvl) beat({ inst: I.timpani, vol: 92 }, (b) => [[0, 38, 60 + lvl * 10], [2, b % 2 ? 45 : 38, 50 + lvl * 10], ...(b === 7 ? [[4, 45, 60 + lvl * 8], [5, 45, 66 + lvl * 8]] : [])]);
    if (lvl > 1) beat({ inst: I.tamb, vol: 58, pan: 98 }, () => [2, 4, 5].map((t) => [t, 60, t === 2 ? 60 : 42]));
  };
  const bridge = (add, beat) => {
    add({ inst: I.cello, mel: W, base: 50, vel: 86, vol: 104, legato: 1.05, pan: 70 });
    add({ inst: I.oohs, chords: c1, base: 62, vel: 60, vol: 72, legato: 1.05, pan: 50 });
    add({ inst: I.oud, arp: c1, base: 50, vel: 62, vol: 96, pan: 36 });
    add({ inst: I.strings, chords: c1, base: 50, vel: 52, vol: 70, legato: 1.05, pan: 84 });
    add({ inst: I.bass, mel: low(c1), base: 38, vel: 68, vol: 84 });
    beat({ inst: I.timpani, vol: 92 }, (b) => (b > 5 ? [[0, b % 2 ? 45 : 38, 44 + b * 3]] : []));
  };
  const intro = (add) => {
    const c = [[i, 6], [D, 6], [i, 6], [D, 6]];
    add({ inst: I.oud, arp: c, base: 50, vel: 74, vol: 96, pan: 36 });
    add({ inst: I.harp, mel: 'r/6 | 4/1 6.5/1 8/4 | r/6 | 1/1 4/1 6.5/4', base: 62, vel: 56, vol: 80, pan: 92 });
    add({ inst: I.strings, chords: c, base: 50, vel: 46, vol: 70, legato: 1.04 });
    add({ inst: I.bass, mel: '0/6 -3/6 0/6 -3/6', base: 38, vel: 62, vol: 84 });
  };
  return compose({ id: 'folya', bpm: 84, scale: MINOR, bar: 6 }, [
    [4, 0.95, intro], [8, 0.86, play(T1, c1, 0, 'lavta')], [8, 0.92, play(T2, c2, 1, 'lavta+cello')], [8, 0.96, play(V1, c1, 2, 'klavsen')], [8, 1, play(V2, c2, 3, 'klavsen+keman')],
    [8, 0.84, bridge], [8, 0.95, play(X, c2, 2, 'klavsen+lavta')], [8, 1, play(T2, c2, 3, 'obua+cello+ust')], [8, 1.06, play(T2, c2, 4, 'boru+ust')], [8, 0.92, play(T2, c2, 0, 'lavta')],
  ]);
}

/** Fransa: noktalı ritimli saray yürüyüşü; obua, klavsen ve trampet. Köprü: minöre geçen yaylılar. */
function parade() {
  const A1 = '0/3! 1/1 2/3 3/1 | 4/2 4/1 5/1 4/4 | 3/3! 2/1 1/3 2/1 | 3/1 2/1 1/1 0/1 1/4~';
  const A2 = '0/3! 1/1 2/3 3/1 | 4/2 5/1 6/1 7/4 | 6/1 5/1 4/2 3/1 2/1 1/2 | 2/1 1/2~ 1/1 0/4';
  const B1 = '4/3! 4/1 7/3 6/1 | 5/1 6/1 7/1 5/1 4/4 | 3/3! 3/1 5/3 4/1 | 3/1 2/1 1/1 2/1 1/4~';
  const B2 = '7/3! 8/1 9/2 8/1 7/1 | 6/1 7/1 8/1 6/1 4/4 | 5/2! 4/1 3/1 2/2 3/1 1/1 | 2/1 1/2~ 1/1 0/4';
  const C1 = '2/3! 3/1 4/2 2/2 | 1/2 2/1 1/1 -1/4 | 0/3 1/1 2/2 0/2 | 1/2 2/1 1/1 1/4~';
  const C2 = '5/3! 4/1 2/2 4/2 | 3/2 5/2 4/4 | 3/3 2/1 1/2 3/2 | 4/2 3/1 2/1 1/4~';
  const IN = 'r/16 | 4/3 5/1 4/4 | 2/3 3/1 2/4 | r/16 | 3/2 2/2 1/4 | 1/2 -1/2 0/4';
  const OUT = '6/1 5/1 4/2 3/1 2/1 1/2 | 2/1 1/2~ 1/1 0/4 | r/16';
  const [t, s, d, ii, vi, iii] = [[0, 2, 4], [3, 5, 7], [-3, -1, 1], [1, 3, 5], [-2, 0, 2], [2, 4, 6]];
  const a = [[t, 8], [t, 8], [d, 8], [d, 8], [t, 8], [t, 8], [s, 4], [d, 4], [d, 4], [t, 4]];
  const b = [[t, 8], [s, 4], [t, 4], [s, 8], [d, 8], [t, 8], [d, 8], [s, 4], [ii, 4], [d, 4], [t, 4]];
  const c = [[vi, 8], [iii, 8], [s, 8], [d, 8], [vi, 8], [s, 4], [t, 4], [ii, 8], [d, 8]];
  const low = (ch) => ch.map(([x, len]) => rep(len / 4, () => x[0] + '/3 ' + x[0] + '/1').join(' ')).join(' ');
  const snare = (beat, k) => beat({ kit: 48, vol: 70 }, (n) => [[0, 38, 80], [3, 38, 54], [4, 38, 74], [6, 38, 52], [6.5, 38, 44], [7, 38, 62], ...last(n, [[5, 38, 56], [5.5, 38, 50], [7.5, 38, 66]])].map(([x, y, v]) => [x, y, v * k]));
  const kettle = (beat, k = 1) => beat({ inst: I.timpani, vol: 92 }, (n) => [[0, 43, 96 * k], [4, n % 2 ? 38 : 43, 80 * k], ...last(n, [[7, 38, 84 * k]])]);
  const play = (m, ch, lvl) => (add, beat) => {
    add({ inst: lvl ? I.oboe : I.flute, mel: m, base: lvl ? 67 : 79, vel: 84, vol: lvl ? 90 : 100, pan: 48 });
    if (lvl) add({ inst: I.bassoon, mel: m, base: 55, vel: 72, vol: 74, pan: 80 });
    if (lvl > 1) add({ inst: I.fastStr, mel: m, base: 67, vel: 78, vol: 80, pan: 84 });
    if (lvl > 2) add({ inst: I.trumpet, mel: m, base: 67, vel: 90, vol: 84 });
    if (lvl > 2) add({ inst: I.fastStr, mel: m, base: 67, shift: -2, vel: 66, vol: 68, pan: 30, legato: 1.02 }); // üçlü aralıkla ikinci keman
    if (lvl > 3) add({ inst: I.horns, chords: ch, base: 55, vel: 74, vol: 70, pan: 92 });
    if (lvl > 3) add({ inst: I.choir, chords: ch, base: 55, vel: 70, vol: 64, legato: 1.03, pan: 64 });
    add({ inst: I.harpsi, arp: ch, base: 67, vel: 62, vol: lvl ? 66 : 88, pan: 36 });
    add({ inst: I.strings, chords: ch, base: 55, vel: 54 + Math.min(lvl, 3) * 8, vol: 72, legato: 1.02 });
    add({ inst: lvl ? I.cello : I.pizz, mel: low(ch), base: 43, vel: 82, vol: 92 });
    if (lvl > 1) add({ inst: I.bass, mel: low(ch), base: 31, vel: 72, vol: 76 });
    snare(beat, lvl ? 1 : 0.4);
    if (lvl) kettle(beat);
  };
  const soft = (m, ch) => (add, beat) => {
    add({ inst: I.flute, mel: m, base: 79, vel: 72, vol: 96, pan: 48 });
    add({ inst: I.harpsi, arp: ch, base: 67, vel: 54, vol: 84, pan: 36 });
    add({ inst: I.harp, arp: ch, base: 55, vel: 46, vol: 74, pan: 94 });
    add({ inst: I.strings, chords: ch, base: 55, vel: 48, vol: 70, legato: 1.03 });
    add({ inst: I.pizz, mel: low(ch), base: 43, vel: 70, vol: 88 });
    snare(beat, 0.34);
  };
  const bridge = (add, beat) => {
    const [x, r] = [C1 + ' | ', 'r/32'];
    add({ inst: I.cello, mel: x + r, base: 55, vel: 86, vol: 100, legato: 1.04, pan: 76 });
    add({ inst: I.oboe, mel: r + ' | ' + C2, base: 67, vel: 84, vol: 92, legato: 1.03, pan: 48 });
    add({ inst: I.fastStr, mel: r + ' | ' + C2, base: 55, vel: 66, vol: 76, legato: 1.03, pan: 82 });
    add({ inst: I.harp, arp: c, base: 67, vel: 56, vol: 82, pan: 32 });
    add({ inst: I.strings, chords: c, base: 55, vel: 58, vol: 72, legato: 1.04 });
    add({ inst: I.bass, mel: c.map(([y, len]) => y[0] + '/' + len).join(' '), base: 43, vel: 72, vol: 82 });
    beat({ inst: I.timpani, vol: 92 }, (n) => (n > 5 ? [[0, 38, 50 + n * 3], [4, 38, 44 + n * 3]] : n % 2 ? [[4, 38, 40]] : []));
  };
  const cIn = [[t, 8], [t, 8], [t, 8], [t, 8], [s, 8], [d, 8], [s, 4], [d, 4], [d, 4], [t, 4]], cOut = [[s, 4], [d, 4], [d, 4], [t, 4], [t, 8], [t, 8]];
  return compose({ id: 'kral', bpm: 100, scale: MAJOR, bar: 8, tone: { gain: -1.2 } }, [
    [8, 0.98, soft(IN, cIn)], [8, 0.92, play(A1 + ' | ' + A2, a, 1)], [8, 1, play(B1 + ' | ' + B2, b, 2)], [8, 0.88, play(A1 + ' | ' + A2, a, 0)], [8, 0.86, bridge],
    [8, 0.98, play(vary(A1) + ' | ' + vary(A2), a, 2)], [8, 1.04, play(B1 + ' | ' + B2, b, 3)], [8, 1.05, play(A1 + ' | ' + A2, a, 4)], [4, 1, soft(OUT, cOut)],
  ]);
}

/** Rus bozkırı: erkek korosu, balalayka tremolosu, gusli ve çanlar. Köprü: bozkırda tek başına kaval ve viyolonsel. */
function steppe() {
  const A = '0/2 2/2 4/3 3/1 | 2/2 1/2 2/4 | 3/2 5/2 4/2 3/2 | 2/1 1/1 -1/2 0/4';
  const B = '7/3! 6/1 5/2 4/2 | 5/2 6/2 4/4 | 3/3 4/1 5/2 3/2 | 4/2 2/2 1/2 4/2';
  const C = '7/3! 8/1 9/2 8/1 7/1 | 6/2 7/2 4/4 | 5/2 4/2 3/2 2/2 | 1/2 -1/2 0/4';
  const D1 = '4/3 5/1 6/2 4/2 | 3/3 1/1 3/4 | 2/3 3/1 4/2 2/2 | 1/2 2/2 1/4';
  const D2 = '6/3 7/1 8/2 6/2 | 7/2 5/2 5/4 | 4/3 3/1 2/2 4/2 | 3/2 1/2 -0.5/4';
  const [i, v, iv, V, VI, III, VII] = [[0, 2, 4], [-3, -1, 1], [3, 5, 7], [-3, -0.5, 1], [-2, 0, 2], [2, 4, 6], [-1, 1, 3]];
  const cA = [[i, 8], [[-1, 1, 4], 8], [iv, 8], [v, 4], [i, 4]];
  const cB = [[i, 4], [[5, 7, 9], 4], [iv, 4], [III, 4], [iv, 8], [[4, 6, 8], 8]];
  const cC = [[[0, 4, 7], 8], [III, 8], [iv, 8], [v, 4], [i, 4]];
  const cD = [[III, 8], [VII, 8], [VI, 8], [v, 8], [III, 8], [iv, 8], [i, 8], [V, 8]];
  const bell = (beat, k = 1) => beat({ inst: I.bells, vol: 70, hold: 8, pan: 32 }, (b) => (b === 0 ? [[0, 45, 72 * k]] : []));
  const play = (m, c, lvl) => (add, beat, bars) => {
    add({ inst: I.choir, mel: m, base: 45, vel: 78 + lvl * 7, vol: 104, legato: 1.05, pan: 54 });
    add({ inst: I.choir, chords: c, base: 45, vel: 58 + lvl * 5, vol: 76, legato: 1.05, pan: 82 });
    if (lvl > 1) add({ inst: I.mandolin, mel: m, base: 69, vel: 62 + lvl * 4, vol: 74, roll: true, pan: 94 });
    if (lvl > 2) add({ inst: I.fastStr, mel: m, base: 57, vel: 82, vol: 86, legato: 1.03 });
    if (lvl > 3) add({ inst: I.horns, mel: m, base: 57, vel: 84, vol: 80 });
    if (lvl > 4) add({ inst: I.trumpet, mel: m, base: 57, vel: 80, vol: 70, pan: 44 });
    add({ inst: I.kanun, arp: c, base: 57, vel: 60, vol: 74, pan: 34 });
    add({ inst: I.strings, chords: c, base: 33, vel: 66, vol: 74, legato: 1.04 });
    if (lvl > 1) beat({ inst: I.taiko, vol: 92 }, () => [[0, 40, Math.min(114, 84 + lvl * 6)], [4, 43, 64 + lvl * 5], ...(lvl > 2 ? [[6, 43, 70], [7, 43, 78]] : [])]);
    if (lvl > 3) beat({ inst: I.tamb, vol: 54, pan: 98 }, () => [2, 3, 6].map((t) => [t, 60, 48]));
    bell(beat, bars > 1 ? 1 : 0);
  };
  const plain = (mel, c) => (add, beat) => {
    add({ inst: I.oohs, chords: c, base: 45, vel: 66, vol: 84, legato: 1.05, pan: 76 });
    add({ inst: I.kanun, arp: c, base: 57, vel: 54, vol: 74, pan: 34 });
    add({ inst: I.mandolin, mel, base: 69, vel: 56, vol: 74, roll: true, pan: 94 });
    add({ inst: I.strings, chords: c, base: 33, vel: 58, vol: 74, legato: 1.04 });
    beat({ inst: I.taiko, vol: 92 }, () => [[0, 40, 48]]);
    bell(beat, 1.1);
  };
  const bridge = (add, beat) => {
    add({ inst: I.flute, mel: D1 + ' | r/32', base: 69, vel: 80, vol: 98, legato: 1.05, pan: 46 });
    add({ inst: I.cello, mel: 'r/32 | ' + D2, base: 45, vel: 90, vol: 106, legato: 1.05, pan: 74 });
    add({ inst: I.fastStr, mel: 'r/32 | ' + D2, base: 57, vel: 62, vol: 74, legato: 1.04, pan: 88 });
    add({ inst: I.harp, arp: cD, base: 57, vel: 56, vol: 82, pan: 34 });
    add({ inst: I.strings, chords: cD, base: 45, vel: 56, vol: 72, legato: 1.05 });
    add({ inst: I.oohs, chords: cD, base: 45, vel: 50, vol: 66, legato: 1.05, pan: 90 });
    add({ inst: I.bass, mel: cD.map(([d]) => d[0] + '/8').join(' '), base: 33, vel: 70, vol: 82 });
    beat({ inst: I.taiko, vol: 92 }, (b) => (b < 4 ? [] : [[0, 40, 50 + b * 4], [4, 43, 38 + b * 4]]));
  };
  return compose({ id: 'bozkir', bpm: 80, scale: MINOR, bar: 8 }, [
    [4, 1.3, plain('r/16 | 4/3 3/1 2/2 1/2 | 2/1 1/1 -1/2 0/4', [[i, 16], [iv, 8], [v, 4], [i, 4]])], [4, 1.15, play(A, cA, 1)], [4, 1.08, play(A, cA, 2)], [4, 1, play(B, cB, 3)], [4, 1, play(C, cC, 3)],
    [8, 0.84, bridge], [4, 0.94, play(vary(A), cA, 2)], [4, 1, play(B, cB, 4)], [4, 1, play(C, cC, 4)], [4, 0.96, play(A, cA, 3)], [4, 1.05, play(B, cB, 5)], [4, 1.05, play(C, cC, 5)],
    [4, 1.35, plain('3/2 5/2 4/2 3/2 | 2/1 1/1 -1/2 0/4 | r/16', [[iv, 8], [v, 4], [i, 4], [i, 16]])],
  ]);
}

export const SONGS = [mehter(), caravan(), isfahan(), folia(), parade(), steppe()];
