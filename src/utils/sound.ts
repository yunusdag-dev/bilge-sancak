/**
 * Sinematik Orta Çağ Ses Motoru (Web Audio API)
 * - Master DynamicsCompressor + Yapay Taş Salon Yankısı (ConvolverNode Reverb)
 * - Borazan, davul, çan, lavta ve arp gerçek çalgı kayıtlarıdır (samples.ts); dosya henüz inmediyse aynı ezgi kodla üretilir
 * - Katmanlı kılıç çarpışması, patlama, taş ve mancınık efektleri
 * - Ayrı SFX ses seviyesi ve sessize alma kontrolü
 */
import { MOTION, TRAVEL } from '../map3d/timing';
import { loadSamples, playSample, type SoundName } from './samples';
import { playSynth, warmSynth, type SynthName } from './synth';

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let reverbNode: ConvolverNode | null = null;

let sfxEnabled = true;
let sfxVolume = 0.85;
let musicEnabled = true;
let musicVolume = 0.45;
let ducked = false;

/** Paylaşılan AudioContext ve master efekt zincirini döndürür. */
export function getAudioContext(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.18;
      comp.connect(ctx.destination);

      // Yapay Orta Çağ taş salonu / açık alan yankısı (2,2 sn; tizler taşta daha çabuk söner)
      reverbNode = ctx.createConvolver();
      const len = Math.floor(ctx.sampleRate * 2.2);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let soft = 0;
        for (let i = 0; i < len; i++) {
          const k = i / len;
          soft += (Math.random() * 2 - 1 - soft) * (0.85 - 0.72 * Math.sqrt(k));
          d[i] = soft * Math.pow(1 - k, 3.4);
        }
      }
      reverbNode.buffer = ir;
      const revGain = ctx.createGain();
      revGain.gain.value = 0.34;
      reverbNode.connect(revGain).connect(comp);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxEnabled ? sfxVolume : 0;
      sfxBus.connect(comp);
      sfxBus.connect(reverbNode);

      registerContext(ctx);
      void loadSamples(ctx);
      warmSynth(ctx);
    }
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const contexts: { c: AudioContext; wanted: () => boolean }[] = [];
let paused = false;

/**
 * Ses bağlamını yaşam döngüsüne bağlar. Android; arama, bildirim veya uygulama değişiminde bağlamı
 * kendisi durdurabilir ve ilk uyandırma denemesi boşa gidebilir. O yüzden durum her değiştiğinde yeniden denenir.
 */
export function registerContext(c: AudioContext, wanted: () => boolean = () => true) {
  contexts.push({ c, wanted });
  c.addEventListener('statechange', () => {
    if (c.state !== 'running') setTimeout(wakeAudio, 400);
  });
}

/** Çalması gerektiği halde durmuş olan sesleri uyandırır. Sık çağrılması zararsızdır. */
export function wakeAudio() {
  if (paused || document.hidden) return;
  for (const { c, wanted } of contexts) {
    if (c.state !== 'running' && c.state !== 'closed' && wanted()) void c.resume().catch(() => {});
  }
}

/** Uygulama arka plana geçince tüm sesi durdurur, dönünce sürdürür. */
export function setAudioPaused(p: boolean) {
  paused = p;
  if (!p) return wakeAudio();
  for (const { c } of contexts) void c.suspend().catch(() => {});
}

const musicListeners: ((level: number) => void)[] = [];

/** Müziğin şu anki hedef ses seviyesi (0-1). */
export function getMusicLevel(): number {
  return musicEnabled ? musicVolume * (ducked ? 0.35 : 1) : 0;
}

export function onMusicLevel(fn: (level: number) => void) {
  musicListeners.push(fn);
}

export function applyAudioSettings(cfg: { sfxOn?: boolean; sfxVol?: number; musicOn?: boolean; musicVol?: number }) {
  if (cfg.sfxOn !== undefined) sfxEnabled = cfg.sfxOn;
  if (cfg.sfxVol !== undefined) sfxVolume = cfg.sfxVol;
  if (cfg.musicOn !== undefined) musicEnabled = cfg.musicOn;
  if (cfg.musicVol !== undefined) musicVolume = cfg.musicVol;

  if (ctx && sfxBus) {
    sfxBus.gain.setTargetAtTime(sfxEnabled ? sfxVolume : 0, ctx.currentTime, 0.03);
  }
  updateMusicGain();
}

/** Düello açılınca müziği yumuşakça kısar (ducking). */
export function setMusicDucked(d: boolean) {
  ducked = d;
  updateMusicGain();
}

function updateMusicGain() {
  musicListeners.forEach((fn) => fn(getMusicLevel()));
}

/** Geriye dönük uyumluluk */
export function setMuted(m: boolean) {
  applyAudioSettings({ sfxOn: !m });
}

function ready(): { c: AudioContext; out: GainNode } | null {
  if (!sfxEnabled) return null;
  const c = getAudioContext();
  if (!c || !sfxBus) return null;
  return { c, out: sfxBus };
}

/** Kayıtlı efekti, efekt seviyesi ve yankı zincirinden çalar. */
function sample(name: SoundName, delay = 0, vol = 0.6, rate = 1): boolean {
  const r = ready();
  return r ? playSample(r.c, r.out, name, delay, vol, rate) : false;
}

/** Kodla üretilen patlama, çatlama ve kılıç sesini çalar. */
function synth(name: SynthName, delay = 0, vol = 0.6) {
  const r = ready();
  if (r) playSynth(r.c, r.out, name, delay, vol);
}

/** Zengin detuned pirinç savaş borazanı (War Horn). */
function warHorn(freq: number, dur: number, delay = 0, vol = 0.22, bendTo?: number) {
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const t0 = c.currentTime + delay;

  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.Q.value = 2.8;
  f.frequency.setValueAtTime(freq * 1.5, t0);
  f.frequency.exponentialRampToValueAtTime(freq * 5.2, t0 + 0.14);
  f.frequency.exponentialRampToValueAtTime(freq * 2.4, t0 + dur);

  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.08);
  g.gain.setValueAtTime(vol * 0.9, t0 + dur * 0.72);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  f.connect(g).connect(out);

  // 3 katmanlı detuned brass osilatörü
  const ratios: [OscillatorType, number, number][] = [
    ['sawtooth', 1, 0],
    ['sawtooth', 1.006, 0.5],
    ['triangle', 0.5, 0],
  ];
  for (const [type, mult] of ratios) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq * mult, t0);
    if (bendTo) o.frequency.exponentialRampToValueAtTime(bendTo * mult, t0 + dur * 0.85);
    o.connect(f);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
  }
}

/** Derin savaş davulu (Taiko / Medieval War Drum). */
function warDrum(freq = 115, delay = 0, vol = 0.42) {
  if (sample('drum', delay, Math.min(1, vol * 1.5), Math.min(1.7, Math.max(0.75, freq / 105)))) return;
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t0);
  o.frequency.exponentialRampToValueAtTime(34, t0 + 0.28);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + 0.42);
  // Tok deri vuruş tıkırtısı
  noiseBurst(0.06, delay, vol * 0.35, 650, 180, 'lowpass');
}

/** Çelik kılıç çarpışması (FM metalik tını + kıvılcım sürtünmesi). */
function steelClash(baseFreq = 2200, delay = 0, vol = 0.2) {
  if (sample('clash', delay, vol * 3)) return;
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const t0 = c.currentTime + delay;
  const ratios = [1, 1.41, 1.73, 2.38, 3.12];
  ratios.forEach((ratio, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = i % 2 === 0 ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(baseFreq * ratio, t0);
    o.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 0.96, t0 + 0.32);
    g.gain.setValueAtTime(vol / (i + 1.1), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34 / (i * 0.35 + 1));
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + 0.38);
  });
  noiseBurst(0.14, delay, vol * 1.1, 6800, 1900, 'bandpass');
}

/** Orta Çağ katedral/kale çanı. */
function bell(freq: number, dur = 0.9, delay = 0, vol = 0.17) {
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const t0 = c.currentTime + delay;
  const partials = [0.5, 1, 1.19, 2.01, 2.76, 4.07];
  partials.forEach((p, idx) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * p, t0);
    g.gain.setValueAtTime(vol / (idx + 1), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur / (idx * 0.45 + 1));
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + dur + 0.06);
  });
}

/** Orta Çağ lavta / arp teli. */
function lute(freq: number, delay = 0, vol = 0.2) {
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const o2 = c.createOscillator();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  o.type = 'triangle';
  o2.type = 'sawtooth';
  o.frequency.setValueAtTime(freq, t0);
  o2.frequency.setValueAtTime(freq * 2, t0);
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq * 7, t0);
  f.frequency.exponentialRampToValueAtTime(freq * 1.3, t0 + 0.4);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
  o.connect(f);
  o2.connect(f);
  f.connect(g).connect(out);
  o.start(t0);
  o2.start(t0);
  o.stop(t0 + 0.58);
  o2.stop(t0 + 0.58);
}

/** Filtreli gürültü patlaması (kılıç çekme, taş yıkımı, ok vınlaması). */
function noiseBurst(dur: number, delay = 0, vol = 0.25, freqStart = 2000, freqEnd = 800, type: BiquadFilterType = 'bandpass') {
  const r = ready();
  if (!r) return;
  const { c, out } = r;
  const t0 = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.25);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = type === 'bandpass' ? 2.4 : 0.9;
  f.frequency.setValueAtTime(freqStart, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t0);
}

export const sfx = {
  /** Parşömen / ahşap tıklama */
  click: () => {
    if (!sample('click', 0, 0.45)) warDrum(270, 0, 0.11);
  },

  /** Son 3 saniye nabız davulu */
  tick: () => {
    if (!sample('pulse', 0, 0.45)) warDrum(195, 0, 0.18);
  },

  /** DOĞRU CEVAP: Net, görkemli zafer akoru (lavta + parlak pirinç boru + hafif kılıç parlaklığı) */
  correct: () => {
    sample('unsheathe', 0, 0.3);
    if (sample('callCorrect', 0, 0.62)) return;
    warDrum(140, 0, 0.22);
    lute(392.0, 0, 0.2);       // G4
    lute(493.88, 0.06, 0.2);   // B4
    lute(587.33, 0.12, 0.22);  // D5
    lute(783.99, 0.18, 0.22);  // G5
    warHorn(392.0, 0.32, 0.08, 0.14, 587.33);
    bell(1174.66, 0.45, 0.16, 0.08);
  },

  /** YANLIŞ CEVAP: Net yenilgi hissi (kalkan çatlağı + ağır davul + karanlık minör borazan düşüşü) */
  wrong: () => {
    synth('stoneCrack', 0, 0.6);
    if (sample('callWrong', 0, 0.68)) return;
    warDrum(85, 0, 0.4);
    warHorn(196.0, 0.25, 0.02, 0.18);          // G3
    warHorn(155.56, 0.55, 0.22, 0.2, 130.81);  // Eb3 -> C3 karanlık düşüş
  },

  /** Altın sikke kesesi şıngırtısı */
  gold: () => {
    if (sample('gold', 0, 0.7)) return;
    bell(1920, 0.28, 0, 0.09);
    bell(2480, 0.3, 0.06, 0.09);
    bell(3120, 0.35, 0.13, 0.08);
  },

  /** SALDIRI BAŞLANGICI: Savaş davulları + kılıç çekme + ardışık çelik çarpışması + hücum borazanı */
  attackCharge: () => {
    // Kılıç çekme + 3 çelik kılıç çarpışması!
    sample('unsheathe', 0.02, 0.7); // kınından sıyırma
    sample('swing', 0.3, 0.6);
    steelClash(2100, 0.16, 0.22);
    steelClash(2650, 0.34, 0.24);
    steelClash(1850, 0.5, 0.18);
    // Davullar (DUM-dum-DUM!) ve hücum borazanı
    if (sample('callCharge', 0, 0.75)) return;
    warDrum(110, 0, 0.42);
    warDrum(135, 0.14, 0.3);
    warDrum(105, 0.28, 0.46);
    warHorn(220, 0.65, 0.22, 0.22, 329.63); // A3 -> E4
  },

  /** SAVUNMA BAŞLANGICI: Kale uyarı çanı + kalkan duvarı kilitlenme + pes savunma borusu */
  defendBrace: () => {
    steelClash(1450, 0.24, 0.16); // Zırh/kalkan kilitleme
    if (sample('callDefend', 0, 0.72)) return;
    bell(440, 1.1, 0, 0.18);      // Derin kale uyarı çanı
    bell(440, 1.0, 0.34, 0.15);
    warDrum(85, 0.12, 0.45);      // Kalkanların yere vurulması
    warDrum(80, 0.28, 0.42);
    warHorn(146.83, 0.75, 0.35, 0.2, 130.81); // D3 -> C3 ağır savunma borusu
  },

  /** Kılıç çarpışması */
  sword: () => {
    synth('bladeClash', 0, 0.5);
    steelClash(2300, 0, 0.2);
    synth('bladeClash', 0.19, 0.38);
  },

  /** İki birlik birbirine girer: haritadaki üç kıvılcımla aynı anda üç vuruş */
  skirmish: (vol = 1) => {
    for (const [at, v] of [[0.1, 0.5], [0.27, 0.42], [0.46, 0.55]]) {
      sample('swing', Math.max(0, at - 0.09), 0.35 * vol);
      synth('bladeClash', at, v * vol);
      sample('clash', at, 0.4 * vol);
    }
    sample('armor', 0.3, 0.35 * vol);
  },

  /** SAVUNMA BAŞARILI / PÜSKÜRTME: Ağır kalkan bloğu + çelik sektirme + zafer çanı */
  defendSuccess: () => {
    synth('bladeClash', 0.1, 0.45);
    synth('bladeClash', 0.27, 0.35);
    steelClash(1650, 0.04, 0.2);
    if (sample('callHold', 0, 0.72)) return;
    warDrum(100, 0, 0.42);
    bell(587.33, 0.85, 0.14, 0.16);
    bell(880, 0.75, 0.26, 0.12);
    warHorn(293.66, 0.45, 0.22, 0.16);
  },

  /** Kalkan kırılması */
  shieldBreak: () => {
    warDrum(90, 0, 0.44);
    synth('stoneCrack', 0, 0.6);
    noiseBurst(0.42, 0.03, 0.3, 1200, 220, 'lowpass');
    steelClash(1300, 0.05, 0.2);
  },

  /** Kale suru / mancınık yıkımı */
  crumble: () => {
    warDrum(70, 0, 0.48);
    noiseBurst(0.95, 0.06, 0.42, 750, 130, 'lowpass');
    noiseBurst(0.6, 0.28, 0.28, 1700, 320, 'bandpass');
    warDrum(65, 0.32, 0.35);
  },

  /** Birliğin yürüyüşü: haritadaki adımlarla aynı anda zırh şakırtısı ve davul */
  march: () => {
    const beat = 1 / MOTION.stepsPerSecond;
    for (let i = 0; i * beat < TRAVEL; i++) {
      sample('step', i * beat, i % 2 ? 0.2 : 0.28);
      warDrum(i % 2 ? 120 : 95, i * beat, i % 2 ? 0.16 : 0.26);
    }
  },

  /** Sancak yere saplanır: gümleme, dökülen taş ve dalgalanan bez */
  plant: () => {
    warDrum(70, 0, 0.6);
    synth('stoneCrack', 0.02, 0.4);
    if (!sample('plant', 0, 0.9)) noiseBurst(0.12, 0, 0.3, 500, 120, 'lowpass');
    sample('rubble', 0.05, 0.4);
    sample('cloth', 0.16, 0.55);
  },

  /** Mancınığın kolu boşalır, gülle havayı yarar */
  catapult: () => {
    if (!sample('catapult', 0, 0.8)) warDrum(160, 0, 0.35);
    sample('swing', 0.1, 0.5);
    noiseBurst(0.4, 0.08, 0.12, 900, 300);
  },

  /** Gülle sura çarpar, taşlar dökülür */
  wallBreak: () => {
    synth('explosion', 0, 0.95);
    synth('explosion', 0.13, 0.4); // haritadaki ikinci, küçük patlama
    synth('stoneCrack', 0.05, 0.55);
    if (!sample('wall', 0.02, 0.75)) return sfx.crumble();
    sample('rubble', 0.28, 0.55);
    sample('rubble', 0.62, 0.35);
  },

  /** Başkentin surları: ard arda üç patlama ve uzun yıkım */
  downfall: () => {
    synth('explosion', 0, 1);
    synth('explosion', 0.2, 0.6);
    synth('explosion', 0.36, 0.7);
    synth('stoneCrack', 0.08, 0.6);
    sample('wall', 0.05, 0.8);
    sample('rubble', 0.45, 0.5);
    sample('rubble', 0.85, 0.35);
  },

  /** Giriş ekranında komutana dokununca: kından çekilen kılıç ve zırh */
  salute: () => {
    sample('unsheathe', 0, 0.6);
    sample('armor', 0.12, 0.4);
  },

  /** Askerlerin zafer bağırışı */
  cheer: () => { sample('crowd', 0, 0.5); },

  /** Kale Dikme: Örs üstünde çekiç darbeleri + taş yerleşme */
  build: () => {
    sample('wood', 0.05, 0.8);
    sample('wood', 0.27, 0.8);
    sample('armor', 0.46, 0.35);
    if (sample('anvil', 0, 0.55)) return;
    bell(1180, 0.28, 0, 0.15);
    warDrum(145, 0, 0.26);
    bell(1260, 0.28, 0.22, 0.15);
    warDrum(145, 0.22, 0.26);
    bell(1560, 0.48, 0.44, 0.17);
  },

  /** %50 Eleme Jokeri: gizemli arp */
  joker: () => {
    sample('magic', 0, 0.45);
    if (sample('harp', 0, 0.5)) return;
    lute(523.25, 0, 0.18);
    lute(659.25, 0.07, 0.18);
    lute(783.99, 0.14, 0.18);
    lute(1046.5, 0.21, 0.2);
  },

  /** Seri Bonusu (Streak) */
  streak: () => {
    if (sample('callStreak', 0, 0.55)) return;
    warHorn(329.63, 0.24, 0, 0.17);
    warHorn(440, 0.36, 0.16, 0.19);
    bell(1318.5, 0.4, 0.2, 0.09);
  },

  /** Bölge Fethi: Orta Çağ zafer borusu + lavta + savaş davulu */
  conquer: () => {
    sample('armor', 0, 0.6);
    if (sample('callConquer', 0, 0.75)) return;
    warDrum(110, 0, 0.38);
    warDrum(125, 0.18, 0.32);
    warHorn(293.66, 0.22, 0.05, 0.18);
    warHorn(369.99, 0.22, 0.22, 0.18);
    warHorn(440, 0.5, 0.4, 0.21);
    lute(587.33, 0.44, 0.18);
    lute(880, 0.52, 0.16);
  },

  /** Başkent Düşüşü / Büyük Zafer Fanfarı */
  fanfare: () => {
    if (sample('callVictory', 0, 0.85)) return;
    warDrum(90, 0, 0.45);
    warDrum(90, 0.22, 0.4);
    warDrum(110, 0.44, 0.46);
    const notes: [number, number, number][] = [
      [293.66, 0.18, 0.08],
      [293.66, 0.18, 0.28],
      [293.66, 0.18, 0.48],
      [369.99, 0.26, 0.68],
      [440.0, 0.26, 0.96],
      [369.99, 0.18, 1.24],
      [440.0, 0.22, 1.44],
      [587.33, 0.9, 1.68],
    ];
    for (const [f, d, t] of notes) warHorn(f, d, t, 0.19);
    bell(587.33, 1.2, 1.68, 0.14);
  },

  /** Yenilgi: ağır ağıt borazanı */
  defeat: () => {
    if (sample('callDefeat', 0, 0.75)) return;
    warDrum(80, 0, 0.42);
    warHorn(220, 0.45, 0.05, 0.18);
    warHorn(196, 0.45, 0.5, 0.18);
    warHorn(174.6, 0.45, 0.95, 0.18);
    warHorn(146.8, 0.9, 1.4, 0.2, 138);
  },
};
