/**
 * Kayıtlı (gerçek) ses efektleri. Dosyalar public/audio/sfx altında.
 * Hangi olayda hangi sesin çalacağını SOUNDS tablosundan değiştirebilirsin;
 * bir listede birden fazla dosya varsa her seferinde rastgele biri seçilir.
 */
export const SOUNDS = {
  click: ['interface1'],
  gold: ['coin', 'coin2'],
  clash: ['metal-ringing', 'metal-small1', 'metal-small2', 'steel1', 'steel2'],
  unsheathe: ['sword-unsheathe', 'sword-unsheathe2'],
  swing: ['swing'],
  armor: ['chainmail1'],
  wood: ['wood-small'],
  magic: ['magic1'],
  catapult: ['catapult'],
  wall: ['wall-break'],
  rubble: ['stones1', 'stones2'],
  crowd: ['crowd'],
  plant: ['plant'],
  cloth: ['cloth'],
  step: ['step1', 'step2'],
} as const;

export type SoundName = keyof typeof SOUNDS;

const buffers = new Map<string, AudioBuffer>();

export function loadSamples(ctx: AudioContext) {
  for (const file of new Set(Object.values(SOUNDS).flat())) {
    fetch(`${import.meta.env.BASE_URL}audio/sfx/${file}.wav`)
      .then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => buffers.set(file, buf))
      .catch((e) => console.warn('Ses yüklenemedi', e));
  }
}

/** Kaydı çalar. Henüz yüklenmediyse false döner; çağıran sentez sese düşebilir. */
export function playSample(c: AudioContext, out: AudioNode, name: SoundName, delay = 0, vol = 0.6): boolean {
  const files = SOUNDS[name];
  const buf = buffers.get(files[Math.floor(Math.random() * files.length)]);
  if (!buf) return false;
  const s = c.createBufferSource();
  s.buffer = buf;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(g).connect(out);
  s.start(c.currentTime + delay);
  return true;
}
