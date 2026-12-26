/**
 * Orta Çağ Arka Plan Müzik Motoru (Web Audio API Prosedürel Sentezleyici)
 * İki farklı Orta Çağ bestesi çalar:
 *  0) "Han & Parşömen" (D Dorian) — Sıcak lavta arpeji, Orta Çağ flütü (recorder), derin yaylı drone ve hafif bodhran davulu
 *  1) "Sefer Yürüyüşü" (A Aeolian) — Kararlı yürüyüş temposu, savaş davulu ritmi, lavta eşliği ve kahramanca korno/flüt melodisi
 */
import { getAudioContext, getMusicBus } from './sound';

export const TRACKS = [
  { id: 0, name: { tr: 'Han & Parşömen', en: 'Tavern & Parchment' }, bpm: 92 },
  { id: 1, name: { tr: 'Sefer Yürüyüşü', en: 'Campaign March' }, bpm: 108 },
] as const;

// MIDI -> Hz
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Beste 0: D Dorian (D4=62, E4=64, F4=65, G4=67, A4=69, B4=71, C5=72, D5=74) — 32 sekizlik adım
const TRACK0_MELODY: (number | null)[] = [
  62, null, 69, null, 67, 65, 64, null,
  65, null, 67, 69, 65, null, 62, null,
  69, null, 72, null, 71, 69, 67, null,
  65, 67, 64, null, 62, null, null, null,
];
const TRACK0_LUTE: (number | null)[] = [
  50, 57, 62, 57, 50, 57, 60, 57,
  53, 57, 60, 57, 50, 57, 62, 57,
  57, 62, 65, 62, 55, 59, 62, 59,
  53, 57, 60, 57, 50, 57, 62, 57,
];
const TRACK0_DRONE = [38, 38, 41, 38, 45, 43, 41, 38]; // Her 4 adımda 1 bas drone (D2/F2/A2/G2)

// Beste 1: A Aeolian (A4=69, B4=71, C5=72, D5=74, E5=76, F5=77, G5=79) — 32 sekizlik adım
const TRACK1_MELODY: (number | null)[] = [
  69, null, 69, 71, 72, null, 71, 69,
  67, null, 69, null, 64, null, null, null,
  72, null, 74, null, 76, 74, 72, 71,
  69, 71, 67, null, 69, null, null, null,
];
const TRACK1_LUTE: (number | null)[] = [
  45, 52, 57, 52, 48, 55, 60, 55,
  43, 50, 55, 50, 40, 47, 52, 47,
  48, 55, 60, 55, 45, 52, 57, 52,
  43, 50, 55, 50, 45, 52, 57, 52,
];
const TRACK1_DRONE = [33, 36, 31, 28, 36, 33, 31, 33];

let timer: number | null = null;
let step = 0;
let trackIdx = 0;
let running = false;

function playLute(c: AudioContext, out: GainNode, midi: number, t: number, vol = 0.14) {
  const o = c.createOscillator();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(hz(midi), t);
  f.type = 'lowpass';
  f.frequency.setValueAtTime(hz(midi) * 4.5, t);
  f.frequency.exponentialRampToValueAtTime(hz(midi) * 1.1, t + 0.35);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  o.connect(f).connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.45);
}

/** Orta Çağ tahta flütü (Recorder) / yumuşak üflemeli melodi. */
function playFlute(c: AudioContext, out: GainNode, midi: number, t: number, dur: number, vol = 0.13) {
  const o = c.createOscillator();
  const vib = c.createOscillator();
  const vibG = c.createGain();
  const f = c.createBiquadFilter();
  const g = c.createGain();

  o.type = 'sine';
  const base = hz(midi);
  o.frequency.setValueAtTime(base, t);
  vib.frequency.value = 5.2;
  vibG.gain.value = base * 0.008;
  vib.connect(vibG).connect(o.frequency);

  f.type = 'lowpass';
  f.frequency.value = base * 3;

  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.06);
  g.gain.setValueAtTime(vol * 0.85, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  o.connect(f).connect(g).connect(out);
  o.start(t);
  vib.start(t);
  o.stop(t + dur + 0.04);
  vib.stop(t + dur + 0.04);
}

/** Derin yaylı/hurdy-gurdy drone zemini. */
function playDrone(c: AudioContext, out: GainNode, midi: number, t: number, dur: number, vol = 0.09) {
  const o = c.createOscillator();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(hz(midi), t);
  f.type = 'lowpass';
  f.frequency.value = 240;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.18);
  g.gain.setValueAtTime(vol * 0.85, t + dur - 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Bodhran (Orta Çağ el davulu) ritmi. */
function playBodhran(c: AudioContext, out: GainNode, t: number, accent: boolean) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(accent ? 105 : 140, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  g.gain.setValueAtTime(accent ? 0.2 : 0.09, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.24);
}

function tick() {
  if (!running) return;
  const c = getAudioContext();
  const out = getMusicBus();
  if (!c || !out || c.state !== 'running') return;

  const trk = TRACKS[trackIdx];
  const stepSec = 60 / trk.bpm / 2; // 8'lik nota
  const t = c.currentTime + 0.04;
  const i = step % 32;

  const mel = trackIdx === 0 ? TRACK0_MELODY : TRACK1_MELODY;
  const lt = trackIdx === 0 ? TRACK0_LUTE : TRACK1_LUTE;
  const dr = trackIdx === 0 ? TRACK0_DRONE : TRACK1_DRONE;

  if (lt[i] != null) playLute(c, out, lt[i]!, t, 0.13);
  if (mel[i] != null) playFlute(c, out, mel[i]!, t, stepSec * 1.85, 0.12);
  if (i % 4 === 0) playDrone(c, out, dr[Math.floor(i / 4)], t, stepSec * 3.9, 0.085);

  if (trackIdx === 0) {
    if (i % 4 === 0) playBodhran(c, out, t, true);
    else if (i % 4 === 2) playBodhran(c, out, t, false);
  } else {
    // Sefer yürüyüşü: daha kararlı ritim
    if (i % 4 === 0) playBodhran(c, out, t, true);
    else if (i % 4 === 2 || i % 8 === 7) playBodhran(c, out, t, false);
  }

  step++;
}

export const music = {
  start() {
    if (running) return;
    running = true;
    const ms = (60 / TRACKS[trackIdx].bpm / 2) * 1000;
    tick();
    timer = window.setInterval(tick, ms);
  },
  stop() {
    running = false;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  },
  setTrack(idx: number) {
    trackIdx = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
    step = 0;
    if (running) {
      this.stop();
      this.start();
    }
  },
  getTrack() {
    return trackIdx;
  },
  isRunning() {
    return running;
  },
};
