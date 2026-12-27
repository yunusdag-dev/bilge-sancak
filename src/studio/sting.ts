/** Açılış imzasının sesi: hazır dosya yok, hepsi o an üretilir. Yol boyunca yükselen uğultu, çatalda vuruş, harfte üç notalık çan. */
import { BEATS } from './intro';

/** Sahneyle aynı anda çağrılır. Dönen işlev sesi yumuşakça keser (geçilince). */
export function playSting(c: AudioContext, volume: number): () => void {
  const t0 = c.currentTime + 0.03;
  const out = c.createGain();
  out.gain.value = volume;
  out.connect(c.destination);
  const nodes: (OscillatorNode | AudioBufferSourceNode)[] = [];
  const env = (points: [number, number][]) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    for (const [at, v] of points) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v), t0 + at);
    g.connect(out);
    return g;
  };
  const tone = (type: OscillatorType, freq: [number, number][], to: AudioNode, end: number) => {
    const o = c.createOscillator();
    o.type = type;
    freq.forEach(([at, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t0 + at) : o.frequency.setValueAtTime(f, t0 + at)));
    o.connect(to);
    o.start(t0);
    o.stop(t0 + end);
    nodes.push(o);
  };

  // Uğultu: iki alçak ses, çatala dek açılan süzgeç
  const low = c.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.setValueAtTime(140, t0);
  low.frequency.exponentialRampToValueAtTime(900, t0 + BEATS.reveal);
  low.connect(env([[0.5, 0.1], [BEATS.fork, 0.2], [BEATS.reveal, 0.26], [6, 0.0001]]));
  tone('sawtooth', [[0, 73.4]], low, 6.1);
  tone('sawtooth', [[0, 110.3]], low, 6.1);

  // Rüzgâr: kameranın yükselişi
  const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const wind = c.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const band = c.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(260, t0);
  band.frequency.exponentialRampToValueAtTime(1500, t0 + BEATS.reveal);
  wind.connect(band).connect(env([[0.6, 0.03], [BEATS.fork, 0.07], [BEATS.reveal - 0.1, 0.24], [BEATS.reveal + 0.9, 0.0001]]));
  wind.start(t0);
  wind.stop(t0 + BEATS.reveal + 1);
  nodes.push(wind);

  // Vuruş ve çan (re - la - fa diyez)
  const hit = BEATS.reveal;
  tone('sine', [[0, 96], [hit, 96], [hit + 0.7, 36]], env([[hit - 0.02, 0.0001], [hit + 0.01, 0.75], [hit + 1.5, 0.0001]]), hit + 1.6);
  [587.3, 880, 1480].forEach((f, i) => {
    const at = hit + 0.05 + i * 0.13;
    for (const [k, v] of [[1, 0.1], [2.01, 0.035]]) tone('sine', [[0, f * k]], env([[at, 0.0001], [at + 0.012, v], [at + 2.4 / k, 0.0001]]), at + 2.5);
  });

  return () => {
    out.gain.setTargetAtTime(0, c.currentTime, 0.06);
    setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch { /* zaten bitti */ } } out.disconnect(); }, 400);
  };
}
