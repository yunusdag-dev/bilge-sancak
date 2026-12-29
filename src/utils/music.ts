/**
 * Arka plan müziği: oyuna özgü parçalar (public/audio/music, notaları scripts/music).
 * Efektlerden ayrı, büyük arabellekli bir AudioContext kullanır: harita kaydırılırken işlemci
 * meşgul olsa bile ses kesilmez. Her parça ~28 sn'lik dilimlere bölünmüştür; bellekte yalnızca çalan
 * dilim ile sıradaki durur (~20 MB), parça üç dakikaya yaklaşsa da artmaz.
 */
import { getMusicLevel, onMusicLevel, registerContext } from './sound';

/** Sıra banners.ts içindeki `track` ile eşleşir. part: bir dilimin örnek sayısı (render.mjs yazar). */
export const TRACKS = [
  { id: 0, name: { tr: 'Mehter Yürüyüşü', en: 'Janissary March' }, file: 'mehter', part: 1265478 },
  { id: 1, name: { tr: 'Çöl Süvarileri', en: 'Desert Riders' }, file: 'kervan', part: 1199520 },
  { id: 2, name: { tr: 'İsfahan Bahçeleri', en: 'Gardens of Isfahan' }, file: 'isfahan', part: 1274000 },
  { id: 3, name: { tr: 'Habsburg Folyası', en: 'Habsburg Folia' }, file: 'folya', part: 1197000 },
  { id: 4, name: { tr: 'Kral Alayı', en: 'The King\'s Parade' }, file: 'kral', part: 1199520 },
  { id: 5, name: { tr: 'Rus Bozkırı', en: 'Russian Steppe' }, file: 'bozkir', part: 1234800 },
] as const;

/** Saniye. Müzik gecikmeyi umursamaz; tarayıcı izin verdiği en büyük arabelleği seçer. */
const LATENCY = 0.2;
const FADE = 0.9;
const RETRY_MS = 4000;
/** scripts/music/render.mjs ile aynı olmalı: dilim sayısı, örnekleme hızı ve her dilimin iki ucundaki pay. */
const PARTS = 6;
const RATE = 44100;
const PAD = 0.25;
/** Dilimler bu kadar üst üste biner; iki uçta da aynı ses olduğundan geçiş duyulmaz. */
const BLEND = 0.03;
/** Sıradaki dilim, başlamasına bu kadar kala hazırlanır. */
const LEAD = 12;

let ctx: AudioContext | null = null;
interface Voice { idx: number; gain: GainNode; live: Set<AudioBufferSourceNode>; timer: number }
let current: Voice | null = null;
let trackIdx = 0;
let running = false;
let request = 0; // her çalma/durdurma isteği öncekini geçersiz kılar

function context(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: LATENCY });
    registerContext(ctx, () => running);
  }
  return ctx;
}

function ramp(g: GainNode, to: number, seconds: number) {
  const now = g.context.currentTime;
  g.gain.cancelScheduledValues(now);
  g.gain.setTargetAtTime(to, now, seconds / 4);
}

function release() {
  if (!current) return;
  const { gain, live, timer } = current;
  current = null;
  window.clearTimeout(timer);
  ramp(gain, 0, FADE);
  const end = gain.context.currentTime + FADE;
  live.forEach((src) => src.stop(end)); // sonuncusu bitince bütün düğümler bırakılır (ring)
}

async function load(c: AudioContext, idx: number, part: number): Promise<AudioBuffer> {
  const res = await fetch(`${import.meta.env.BASE_URL}audio/music/${TRACKS[idx].file}-${part + 1}.mp3`);
  if (!res.ok) throw new Error(`${res.status}`);
  return c.decodeAudioData(await res.arrayBuffer());
}

/** Bir dilimi `at` anında başlatır; önceki dilim aynı anda söner. */
function ring(v: Voice, buffer: AudioBuffer, at: number, first: boolean) {
  const c = v.gain.context;
  const length = TRACKS[v.idx].part / RATE;
  const src = c.createBufferSource();
  const edge = c.createGain();
  src.buffer = buffer;
  src.connect(edge).connect(v.gain);
  edge.gain.setValueAtTime(first ? 1 : 0, at);
  if (!first) edge.gain.linearRampToValueAtTime(1, at + BLEND);
  edge.gain.setValueAtTime(1, at + length);
  edge.gain.linearRampToValueAtTime(0, at + length + BLEND);
  src.start(at, PAD, length + BLEND);
  v.live.add(src);
  src.onended = () => {
    src.disconnect();
    edge.disconnect();
    v.live.delete(src);
    if (current !== v && !v.live.size) v.gain.disconnect();
  };
}

/** Sıradaki dilimi vaktinde hazırlar. Saat olarak ses donanımınınki kullanılır: uygulama arka plandayken o da durur. */
function follow(v: Voice, part: number, at: number) {
  const c = v.gain.context as AudioContext;
  const wait = at - LEAD - c.currentTime;
  v.timer = window.setTimeout(async () => {
    if (current !== v) return;
    if (at - LEAD - c.currentTime > 0.5) return follow(v, part, at);
    try {
      const buffer = await load(c, v.idx, part);
      if (current !== v) return;
      const start = Math.max(at, c.currentTime + 0.05); // hazırlık geciktiyse kaldığı yerden sürer
      ring(v, buffer, start, false);
      follow(v, (part + 1) % PARTS, start + TRACKS[v.idx].part / RATE);
    } catch (e) {
      console.warn('Müzik yüklenemedi', e);
      v.timer = window.setTimeout(() => { if (current === v) follow(v, part, at); }, RETRY_MS);
    }
  }, Math.max(0, wait * 1000));
}

async function play() {
  const mine = ++request;
  const idx = trackIdx;
  const c = context();
  if (c.state !== 'running' && !document.hidden) void c.resume().catch(() => {});
  if (current?.idx === idx) return ramp(current.gain, getMusicLevel(), FADE);
  release();
  try {
    const buffer = await load(c, idx, 0);
    if (mine !== request) return; // bu arada parça değişti ya da müzik kapandı
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(c.destination);
    const v: Voice = { idx, gain, live: new Set(), timer: 0 };
    current = v;
    const at = c.currentTime + 0.05;
    ring(v, buffer, at, true);
    follow(v, 1, at + TRACKS[idx].part / RATE);
    ramp(gain, getMusicLevel(), FADE);
  } catch (e) {
    console.warn('Müzik yüklenemedi', e);
    setTimeout(() => { if (mine === request && running) void play(); }, RETRY_MS);
  }
}

onMusicLevel((level) => {
  if (running && current) ramp(current.gain, level, 0.3);
});

export const music = {
  start() {
    if (running) return;
    running = true;
    void play();
  },
  stop() {
    if (!running) return;
    running = false;
    const mine = ++request;
    release();
    // Kapalıyken ses donanımını boşuna açık tutma
    setTimeout(() => { if (mine === request) void ctx?.suspend().catch(() => {}); }, FADE * 1000 + 100);
  },
  setTrack(idx: number) {
    const next = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
    if (next === trackIdx) return;
    trackIdx = next;
    if (running) void play();
  },
  getTrack() {
    return trackIdx;
  },
  isRunning() {
    return running;
  },
};
