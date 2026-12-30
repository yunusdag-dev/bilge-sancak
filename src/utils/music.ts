/**
 * Arka plan müziği: maçta art arda çalan altı parça, düello müziği ve maç dışında çalan menü müziği (public/audio/music).
 * Efektlerden ayrı, büyük arabellekli bir AudioContext kullanır: harita kaydırılırken işlemci
 * meşgul olsa bile ses kesilmez. Her parça ~28 sn'lik dilimlere bölünmüştür; bellekte yalnızca çalan
 * dilim ile sıradaki durur (~20 MB), parça üç dakikaya yaklaşsa da artmaz.
 */
import { getMusicLevel, onMusicLevel, registerContext } from './sound';

/** Devletlerin müzikleri. Sıra banners.ts içindeki `track` ile eşleşir. */
export const TRACKS = [
  { id: 0, name: { tr: 'Mehter Yürüyüşü', en: 'Janissary March' } },
  { id: 1, name: { tr: 'Çöl Süvarileri', en: 'Desert Riders' } },
  { id: 2, name: { tr: 'İsfahan Bahçeleri', en: 'Gardens of Isfahan' } },
  { id: 3, name: { tr: 'Habsburg Sarayı', en: 'Habsburg Court' } },
  { id: 4, name: { tr: 'Kral Alayı', en: 'The King\'s Parade' } },
  { id: 5, name: { tr: 'Rus Bozkırı', en: 'Russian Steppe' } },
] as const;

/** Altı devletin parçaları TRACKS sırasında, sonra menü ve düello müziği. part: bir dilimin örnek sayısı, scripts/music/album.mjs yazar. */
export const PIECES = [
  { file: 'mehter2', part: 907747 },
  { file: 'kervan2', part: 1029000 },
  { file: 'isfahan2', part: 1029000 },
  { file: 'folya2', part: 1023842 },
  { file: 'kral2', part: 1024779 },
  { file: 'bozkir2', part: 1020186 },
  { file: 'menu', part: 658640 },
  { file: 'duello', part: 661500 },
];

/** Saniye. Müzik gecikmeyi umursamaz; tarayıcı izin verdiği en büyük arabelleği seçer. */
const LATENCY = 0.2;
const FADE = 0.9;
/** Parça bitip sıradaki başlarken: sönme, arada kalan nefes ve giriş süresi. */
const OUTRO = 2.5;
const BREATH = 0.4;
const INTRO = 0.6;
const RETRY_MS = 4000;
/** scripts/music/album.mjs ile aynı olmalı: dilim sayısı, örnekleme hızı ve her dilimin iki ucundaki pay. */
const PARTS = 6;
const RATE = 44100;
const PAD = 0.25;
/** Dilimler bu kadar üst üste biner; iki uçta da aynı ses olduğundan geçiş duyulmaz. */
const BLEND = 0.03;
/** Sıradaki dilim, başlamasına bu kadar kala hazırlanır. */
const LEAD = 12;

const MENU = TRACKS.length;
const DUEL = MENU + 1;
/** Maçta seçilen devletten başlayıp altı parça sırayla döner; menü ve düello müziği kendini tekrarlar. */
const after = (idx: number) => (idx >= MENU ? idx : (idx + 1) % TRACKS.length);

let ctx: AudioContext | null = null;
type Scene = 'menu' | 'match' | 'duel';
/** Parçanın bir yeri: hangi dilim ve o dilimin kaçıncı saniyesi. */
interface Spot { idx: number; part: number; skip: number }
interface Voice { idx: number; start: number; marks: { idx: number; part: number; at: number }[]; gain: GainNode; live: Set<AudioBufferSourceNode>; timer: number }
let current: Voice | null = null;
let trackIdx = 0;
let scene: Scene = 'menu';
/** Düelloya girip çıkarken iki müzik de kaldığı yerden sürer. */
const left: Partial<Record<Scene, Spot>> = {};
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
  const res = await fetch(`${import.meta.env.BASE_URL}audio/music/${PIECES[idx].file}-${part + 1}.mp3`);
  if (!res.ok) throw new Error(`${res.status}`);
  return c.decodeAudioData(await res.arrayBuffer());
}

/** Bir dilimi `at` anında başlatır; önceki dilim aynı anda söner. `lead`: giriş süresi. Son dilim yavaşça biter.
 *  skip: dilimin ortasından başlarken atlanan süre; `at` o zaman da dilimin başıdır (geçmişte kalır). */
function ring(v: Voice, buffer: AudioBuffer, at: number, part: number, lead: number, skip = 0) {
  const c = v.gain.context;
  v.marks = [...v.marks.slice(-1), { idx: v.idx, part, at }];
  const length = PIECES[v.idx].part / RATE;
  const last = part === PARTS - 1;
  const tail = last ? 0 : BLEND;
  const src = c.createBufferSource();
  const edge = c.createGain();
  src.buffer = buffer;
  src.connect(edge).connect(v.gain);
  edge.gain.setValueAtTime(lead ? 0 : 1, at + skip);
  if (lead) edge.gain.linearRampToValueAtTime(1, at + skip + lead);
  edge.gain.setValueAtTime(1, at + length - (last ? OUTRO : 0));
  edge.gain.linearRampToValueAtTime(0, at + length + tail);
  src.start(at + skip, PAD + skip, length + tail - skip);
  v.live.add(src);
  src.onended = () => {
    src.disconnect();
    edge.disconnect();
    v.live.delete(src);
    if (current !== v && !v.live.size) v.gain.disconnect();
  };
}

/** Çalan dilimden sonra gelen: aynı parçanın devamı ya da sıradaki parçanın başı. */
function advance(v: Voice, part: number, at: number) {
  const end = at + PIECES[v.idx].part / RATE;
  if (part + 1 < PARTS) return follow(v, v.idx, part + 1, end);
  follow(v, after(v.idx), 0, end + BREATH);
}

/** Sıradaki dilimi vaktinde hazırlar. Saat olarak ses donanımınınki kullanılır: uygulama arka plandayken o da durur. */
function follow(v: Voice, idx: number, part: number, at: number) {
  const c = v.gain.context as AudioContext;
  const wait = at - LEAD - c.currentTime;
  v.timer = window.setTimeout(async () => {
    if (current !== v) return;
    if (at - LEAD - c.currentTime > 0.5) return follow(v, idx, part, at);
    try {
      const buffer = await load(c, idx, part);
      if (current !== v) return;
      const start = Math.max(at, c.currentTime + 0.05); // hazırlık geciktiyse kaldığı yerden sürer
      v.idx = idx;
      ring(v, buffer, start, part, part ? BLEND : INTRO);
      advance(v, part, start);
    } catch (e) {
      console.warn('Müzik yüklenemedi', e);
      v.timer = window.setTimeout(() => { if (current === v) follow(v, idx, part, at); }, RETRY_MS);
    }
  }, Math.max(0, wait * 1000));
}

async function play() {
  const mine = ++request;
  const idx = scene === 'menu' ? MENU : scene === 'duel' ? DUEL : trackIdx;
  const c = context();
  if (c.state !== 'running' && !document.hidden) void c.resume().catch(() => {});
  if (current?.start === idx) return ramp(current.gain, getMusicLevel(), FADE);
  release();
  const from: Spot = left[scene] ?? { idx, part: 0, skip: 0 };
  try {
    const buffer = await load(c, from.idx, from.part);
    if (mine !== request) return; // bu arada parça değişti ya da müzik kapandı
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(c.destination);
    const v: Voice = { idx: from.idx, start: idx, marks: [], gain, live: new Set(), timer: 0 };
    current = v;
    const at = c.currentTime + 0.05 - from.skip;
    ring(v, buffer, at, from.part, 0, from.skip);
    advance(v, from.part, at);
    ramp(gain, getMusicLevel(), FADE);
  } catch (e) {
    console.warn('Müzik yüklenemedi', e);
    setTimeout(() => { if (mine === request && running) void play(); }, RETRY_MS);
  }
}

onMusicLevel((level) => {
  if (running && current) ramp(current.gain, level, 0.3);
});

/** Çalan müziğin yerini saklar. Dilim bitmek üzereyse sonraki dilimin başı alınır. */
function remember() {
  if (!current) return;
  const now = current.gain.context.currentTime;
  const mark = [...current.marks].reverse().find((m) => m.at <= now);
  if (!mark) return;
  const skip = now - mark.at;
  if (skip < PIECES[mark.idx].part / RATE - OUTRO - 1) left[scene] = { idx: mark.idx, part: mark.part, skip };
  else left[scene] = mark.part + 1 < PARTS ? { idx: mark.idx, part: mark.part + 1, skip: 0 } : { idx: after(mark.idx), part: 0, skip: 0 };
}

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
    delete left.match;
    if (running) void play();
  },
  /** Menünün ve düellonun müziği ayrıdır. Yeni maçta devletin parçası baştan başlar, düellodan çıkınca kaldığı yerden sürer. */
  setScene(next: Scene) {
    if (next === scene) return;
    if (next === 'menu') { delete left.match; delete left.duel; } else if (scene !== 'menu') remember();
    scene = next;
    if (running) void play();
  },
  getTrack() {
    return trackIdx;
  },
  isRunning() {
    return running;
  },
};
