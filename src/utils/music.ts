/**
 * Arka plan müziği: oyuna özgü parçalar (public/audio/music, notaları scripts/music), Howler ile.
 * Ses seviyesi, sessize alma ve düello sırasındaki kısma sound.ts'ten gelir.
 */
import { Howl } from 'howler';
import { getMusicLevel, onMusicLevel } from './sound';

/** Sıra banners.ts içindeki `track` ile eşleşir. */
export const TRACKS = [
  { id: 0, name: { tr: 'Mehter Yürüyüşü', en: 'Janissary March' }, file: 'mehter.mp3', gain: 1 },
  { id: 1, name: { tr: 'Çöl Süvarileri', en: 'Desert Riders' }, file: 'kervan.mp3', gain: 1 },
  { id: 2, name: { tr: 'İsfahan Bahçeleri', en: 'Gardens of Isfahan' }, file: 'isfahan.mp3', gain: 1 },
  { id: 3, name: { tr: 'Habsburg Folyası', en: 'Habsburg Folia' }, file: 'folya.mp3', gain: 1 },
  { id: 4, name: { tr: 'Kral Alayı', en: 'The King\'s Parade' }, file: 'kral.mp3', gain: 1 },
  { id: 5, name: { tr: 'Rus Bozkırı', en: 'Russian Steppe' }, file: 'bozkir.mp3', gain: 1 },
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
