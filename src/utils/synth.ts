/**
 * Dosyasız savaş sesleri: patlama, yarılan taş, kılıç kılıca. Dalga bir kez hesaplanıp saklanır;
 * telefon çalarken yalnızca hazır sesi okur. Saf işlevlerdir, tarayıcı olmadan sınanır.
 */
const TAU = Math.PI * 2;

const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 2 ** 32) * 2 - 1;
};

/** En yüksek nokta `peak` olur, başı ve sonu çıtlamaz. */
function finish(d: Float32Array<ArrayBuffer>, rate: number, peak: number): Float32Array<ArrayBuffer> {
  let top = 1e-6;
  for (const v of d) top = Math.max(top, Math.abs(v));
  const tail = Math.floor(rate * 0.04);
  for (let i = 0; i < d.length; i++) d[i] *= (peak / top) * Math.min(1, (d.length - 1 - i) / tail);
  return d;
}

/** Havan topu: kuru çatlama, göğse vuran gövde, uzayan gürleme, dökülen kırıntı. Küçük hoparlörde de duyulsun diye gövde bastan orta seslere taşar. */
export function explosion(rate: number, seed = 1): Float32Array<ArrayBuffer> {
  const d = new Float32Array(Math.floor(rate * 2.3));
  const rnd = dice(seed);
  let [low, low2, deep, high, phase, grit] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < d.length; i++) {
    const t = i / rate;
    const n = rnd();
    // Kesim sıklığı patlamayla açılır, saniye içinde kapanır
    const cut = 1 - Math.exp((-TAU * (90 + 5200 * Math.exp(-t * 9) + 480 * Math.exp(-t * 1.8))) / rate);
    low += (n - low) * cut;
    low2 += (low - low2) * cut;
    deep += (n - deep) * (1 - Math.exp((-TAU * 120) / rate));
    high = n - low;
    phase += (TAU * (34 + 92 * Math.exp(-t * 11))) / rate;
    const crack = high * Math.exp(-t * 70) * 0.9;
    const body = low2 * 2.6 * Math.exp(-t * 3.4) * Math.min(1, t * 900);
    const thump = Math.sin(phase) * Math.exp(-t * 4.2) * 1.15;
    const roll = deep * 5 * Math.exp(-t * 1.7) * Math.min(1, t * 6) * (0.75 + 0.25 * Math.sin(t * 23 + seed));
    // Seyrek düşen kırıntılar
    if (t > 0.18 && Math.abs(rnd()) < 0.0011 * Math.exp(-t * 0.8)) grit = 0.5 * Math.exp(-t);
    grit *= Math.exp(-420 / rate);
    d[i] = Math.tanh((crack + body + thump + roll) * 1.7) + n * grit * 0.7;
  }
  return finish(d, rate, 0.95);
}

/** Yarılan taş: birbirini kovalayan keskin çıtırtılar, her biri kendi tınısıyla */
export function stoneCrack(rate: number, seed = 2): Float32Array<ArrayBuffer> {
  const d = new Float32Array(Math.floor(rate * 0.95));
  const rnd = dice(seed);
  let at = 0.004;
  for (let k = 0; k < 17 && at < 0.8; k++) {
    const loud = (k === 0 ? 1 : 0.32 + Math.abs(rnd()) * 0.5) * Math.exp(-at * 2.4);
    const tone = 480 + Math.abs(rnd()) * 1900;
    const fade = 60 + Math.abs(rnd()) * 130;
    const from = Math.floor(at * rate);
    let last = 0;
    for (let i = 0; i < rate * 0.09 && from + i < d.length; i++) {
      const t = i / rate;
      const n = rnd();
      d[from + i] += loud * Math.exp(-t * fade) * ((n - last) * 0.7 + Math.sin(TAU * tone * t) * 0.55 + Math.sin(TAU * tone * 0.37 * t) * 0.5);
      last = n;
    }
    at += 0.018 + Math.abs(rnd()) * 0.075 * (1 + k * 0.12);
  }
  // İlk çıtırtı ötekileri bastırmasın
  for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * 2.4);
  return finish(d, rate, 0.8);
}

/** Kılıç kılıca: çeliğin uyumsuz çınlaması ve ağızların birbirinden sıyrılması */
export function bladeClash(rate: number, seed = 3): Float32Array<ArrayBuffer> {
  const d = new Float32Array(Math.floor(rate * 1.05));
  const rnd = dice(seed);
  const root = 1250 + Math.abs(rnd()) * 650;
  const ring = [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.21].map((r, i) => ({ f: root * r * (1 + rnd() * 0.02), beat: 3 + Math.abs(rnd()) * 9, a: 0.62 / (1 + i * 0.42), fade: 3.6 + i * 1.7 }));
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate;
    const n = rnd();
    const edge = n - last; // tiz gürültü
    last = n;
    let v = edge * 0.85 * Math.exp(-t * 160) + edge * 0.17 * Math.exp(-(((t - 0.075) / 0.045) ** 2));
    for (const p of ring) if (p.f < rate * 0.45) v += Math.sin(TAU * p.f * t) * p.a * Math.exp(-t * p.fade) * (0.8 + 0.2 * Math.cos(TAU * p.beat * t));
    d[i] = Math.tanh(v * Math.min(1, t * 2500) * 0.85);
  }
  return finish(d, rate, 0.75);
}

const RECIPES = { explosion, stoneCrack, bladeClash };
export type SynthName = keyof typeof RECIPES;
const ready = new Map<string, AudioBuffer>();
const VOICES = 5; // art arda patlamalar aynı duyulmasın

function voice(c: AudioContext, name: SynthName, n: number): AudioBuffer {
  const key = `${name}${n}`;
  let b = ready.get(key);
  if (!b) {
    const rate = 48000;
    const wave = RECIPES[name](rate, n * 37 + 5);
    b = c.createBuffer(1, wave.length, rate);
    b.copyToChannel(wave, 0);
    ready.set(key, b);
  }
  return b;
}

const eachVoice = (c: AudioContext) => (Object.keys(RECIPES) as SynthName[]).flatMap((name) => Array.from({ length: VOICES }, (_, n) => () => voice(c, name, n)));

/** İlk patlamada takılma olmasın diye sesler boş anlarda tek tek hazırlanır. */
export function warmSynth(c: AudioContext) {
  const jobs = eachVoice(c);
  const next = () => { jobs.shift()?.(); if (jobs.length) setTimeout(next, 120); };
  setTimeout(next, 1500);
}

/** Yükleniyor ekranında kalan seslerin hepsi bitirilir: hazırlık maçın ilk saniyelerine sarkıp haritayı takmasın. */
export async function finishSynth(c: AudioContext) {
  for (const job of eachVoice(c)) {
    job();
    await new Promise((r) => setTimeout(r, 0));
  }
}

export function playSynth(c: AudioContext, out: AudioNode, name: SynthName, delay: number, vol: number) {
  const s = c.createBufferSource();
  s.buffer = voice(c, name, Math.floor(Math.random() * VOICES));
  s.playbackRate.value = 0.92 + Math.random() * 0.16;
  const g = c.createGain();
  g.gain.value = vol;
  const p = c.createStereoPanner();
  p.pan.value = (Math.random() - 0.5) * 0.7;
  s.connect(g).connect(p).connect(out);
  s.start(c.currentTime + delay);
}
