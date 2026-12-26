/**
 * Arka plan müziği: kayıtlı parçalar (public/audio/music), Howler ile.
 * Ses seviyesi, sessize alma ve düello sırasındaki kısma sound.ts'ten gelir.
 */
import { Howl } from 'howler';
import { getMusicLevel, onMusicLevel } from './sound';

export const TRACKS = [
  { id: 0, name: { tr: 'Panayır Yeri', en: 'Village Fair' }, file: 'fair-loop.ogg', gain: 1 },
  { id: 1, name: { tr: 'Kral Sofrası', en: "King's Feast" }, file: 'kings-feast.mp3', gain: 0.35 },
] as const;

const FADE_MS = 900;
const howls = new Map<number, Howl>();
let trackIdx = 0;
let running = false;

function howl(idx: number): Howl {
  let h = howls.get(idx);
  if (!h) {
    h = new Howl({ src: [`${import.meta.env.BASE_URL}audio/music/${TRACKS[idx].file}`], loop: true, volume: 0 });
    howls.set(idx, h);
  }
  return h;
}

function fadeIn() {
  const h = howl(trackIdx);
  h.off('fade');
  if (!h.playing()) h.play();
  h.fade(h.volume(), getMusicLevel() * TRACKS[trackIdx].gain, FADE_MS);
}

function fadeOut(idx: number) {
  const h = howls.get(idx);
  if (!h) return;
  h.off('fade');
  h.once('fade', () => h.stop());
  h.fade(h.volume(), 0, FADE_MS);
}

onMusicLevel((level) => {
  if (!running) return;
  const h = howl(trackIdx);
  h.fade(h.volume(), level * TRACKS[trackIdx].gain, 300);
});

export const music = {
  start() {
    if (running) return;
    running = true;
    fadeIn();
  },
  stop() {
    running = false;
    fadeOut(trackIdx);
  },
  setTrack(idx: number) {
    const next = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
    if (next === trackIdx) return;
    const prev = trackIdx;
    trackIdx = next;
    if (running) {
      fadeOut(prev);
      fadeIn();
    }
  },
  getTrack() {
    return trackIdx;
  },
  isRunning() {
    return running;
  },
};
