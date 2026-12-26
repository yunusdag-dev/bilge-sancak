/**
 * Arka plan müziği: oyuna özgü parçalar (public/audio/music, notaları scripts/music).
 * Efektlerden ayrı, büyük arabellekli bir AudioContext kullanır: harita kaydırılırken işlemci
 * meşgul olsa bile ses kesilmez. Bellekte yalnızca çalan parça tutulur (çözülmüş hali ~30 MB).
 */
import { getMusicLevel, onMusicLevel, registerContext } from './sound';

/** Sıra banners.ts içindeki `track` ile eşleşir. */
export const TRACKS = [
  { id: 0, name: { tr: 'Mehter Yürüyüşü', en: 'Janissary March' }, file: 'mehter.mp3' },
  { id: 1, name: { tr: 'Çöl Süvarileri', en: 'Desert Riders' }, file: 'kervan.mp3' },
  { id: 2, name: { tr: 'İsfahan Bahçeleri', en: 'Gardens of Isfahan' }, file: 'isfahan.mp3' },
  { id: 3, name: { tr: 'Habsburg Folyası', en: 'Habsburg Folia' }, file: 'folya.mp3' },
  { id: 4, name: { tr: 'Kral Alayı', en: 'The King\'s Parade' }, file: 'kral.mp3' },
  { id: 5, name: { tr: 'Rus Bozkırı', en: 'Russian Steppe' }, file: 'bozkir.mp3' },
] as const;

/** Saniye. Müzik gecikmeyi umursamaz; tarayıcı izin verdiği en büyük arabelleği seçer. */
const LATENCY = 0.2;
const FADE = 0.9;
const RETRY_MS = 4000;

let ctx: AudioContext | null = null;
let current: { idx: number; src: AudioBufferSourceNode; gain: GainNode } | null = null;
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
  const { src, gain } = current;
  current = null;
  ramp(gain, 0, FADE);
  src.stop(src.context.currentTime + FADE);
  src.onended = () => { src.disconnect(); gain.disconnect(); };
}

async function play() {
  const mine = ++request;
  const idx = trackIdx;
  const c = context();
  if (c.state !== 'running' && !document.hidden) void c.resume().catch(() => {});
  if (current?.idx === idx) return ramp(current.gain, getMusicLevel(), FADE);
  release();
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}audio/music/${TRACKS[idx].file}`);
    if (!res.ok) throw new Error(`${res.status}`);
    const buffer = await c.decodeAudioData(await res.arrayBuffer());
    if (mine !== request) return; // bu arada parça değişti ya da müzik kapandı
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buffer;
    src.loop = true;
    gain.gain.value = 0;
    src.connect(gain).connect(c.destination);
    src.start();
    current = { idx, src, gain };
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
