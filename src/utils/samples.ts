/**
 * Kayıtlı (gerçek) ses efektleri. Dosyalar public/audio/sfx altında.
 * Hangi olayda hangi sesin çalacağını SOUNDS tablosundan değiştirebilirsin;
 * bir listede birden fazla dosya varsa her seferinde rastgele biri seçilir.
 */
export const SOUNDS = {
  click: ['interface1'],
  gold: ['coin', 'coin2', 'coin3'],
  clash: ['metal-ringing', 'metal-small1', 'metal-small2', 'metal-small3', 'steel1', 'steel2', 'steel3'],
  unsheathe: ['sword-unsheathe', 'sword-unsheathe2', 'sword-unsheathe3', 'sword-unsheathe4', 'sword-unsheathe5'],
  swing: ['swing', 'swing2', 'swing3'],
  armor: ['chainmail1', 'chainmail2'],
  wood: ['wood-small'],
  magic: ['magic1'],
  catapult: ['catapult'],
  wall: ['wall-break'],
  rubble: ['stones1', 'stones2', 'stones3'],
  crowd: ['crowd', 'crowd2', 'crowd3'],
  plant: ['plant'],
  cloth: ['cloth'],
  step: ['step1', 'step2'],
  // Gerçek çalgı kayıtlarıyla çalınan çağrılar (scripts/music/cagrilar.mjs)
  callCorrect: ['cagri-dogru'],
  callWrong: ['cagri-yanlis'],
  callCharge: ['cagri-hucum'],
  callDefend: ['cagri-savunma'],
  callHold: ['cagri-pustu'],
  callStreak: ['cagri-seri'],
  callConquer: ['cagri-fetih'],
  callVictory: ['cagri-zafer'],
  callDefeat: ['cagri-yenilgi'],
  harp: ['cagri-arp'],
  anvil: ['cagri-ors'],
  drum: ['cagri-davul', 'cagri-davul2'],
  pulse: ['cagri-nabiz'],
} as const;

export type SoundName = keyof typeof SOUNDS;

const buffers = new Map<string, AudioBuffer>();
let loading: Promise<unknown> = Promise.resolve();
/** Başlatılmış ses indirmesinin bitişi */
export const samplesReady = () => loading;

/** Dosyalar sırayla, dörderli iner: açılışta oyunun kendisi beklemez. Çalmaya hazır olanlar hemen kullanılır. */
export function loadSamples(ctx: AudioContext): Promise<unknown> {
  const queue = [...new Set(Object.values(SOUNDS).flat())];
  const next = async (): Promise<void> => {
    const file = queue.shift();
    if (!file) return;
    await fetch(`${import.meta.env.BASE_URL}audio/sfx/${file}.wav`)
      .then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((buf) => buffers.set(file, buf))
      .catch((e) => console.warn('Ses yüklenemedi', e));
    return next();
  };
  return (loading = Promise.all([next(), next(), next(), next()]));
}

/** Hep aynı tınıda çalınması gerekenler: ezgiler ve arayüz tıklaması. */
const isTune = (name: SoundName) => /^(call|harp|anvil|click|pulse)/.test(name);

/**
 * Kaydı çalar. Henüz yüklenmediyse false döner; çağıran sentez sese düşebilir.
 * Savaş sesleri her seferinde biraz başka tonda ve yerde duyulur: arka arkaya çalınca makine gibi tekrarlamaz.
 */
export function playSample(c: AudioContext, out: AudioNode, name: SoundName, delay = 0, vol = 0.6, rate = 1): boolean {
  const files = SOUNDS[name];
  const buf = buffers.get(files[Math.floor(Math.random() * files.length)]);
  if (!buf) return false;
  const s = c.createBufferSource();
  s.buffer = buf;
  const g = c.createGain();
  g.gain.value = vol;
  if (isTune(name)) {
    s.playbackRate.value = rate;
    s.connect(g).connect(out);
  } else {
    s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const p = c.createStereoPanner();
    p.pan.value = (Math.random() - 0.5) * 0.6;
    s.connect(g).connect(p).connect(out);
  }
  s.start(c.currentTime + delay);
  return true;
}
