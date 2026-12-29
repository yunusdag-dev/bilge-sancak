/**
 * songs.mjs içindeki parçaları MP3'e çevirir. Her parça SEG dilime bölünür (mehter-1.mp3, ...): oyun yalnızca çalanı ve sıradakini bellekte tutar.
 * Dilimler PAD kadar öncesini ve sonrasını da taşır; MP3'ün eklediği sessizlik dikişe denk gelmez (src/utils/music.ts).
 * Kullanım: node render.mjs <GeneralUser-GS.sf2> <çıktı klasörü> [parça id]
 * Gerekenler: spessasynth_core, wasm-media-encoders (oyunun bağımlılığı değildir).
 */
import fs from 'node:fs';
import path from 'node:path';
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { createMp3Encoder } from 'wasm-media-encoders';
import { SONGS } from './songs.mjs';

const [, , bankFile, outDir, only] = process.argv;
const SR = 44100, TAIL = 6;
/** src/utils/music.ts ile aynı olmalı. */
const SEG = 6, PAD = 0.25;
const LOUD = 0.142; // hedef ortalama güç
const CEIL = 0.84; // en yüksek örnek (-1,5 dB): telefonda cızırtı yapmaz
const buf = fs.readFileSync(bankFile);
const bank = SoundBankLoader.fromArrayBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));

function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function events(song) {
  const rand = rng(7), spe = 60 / song.bpm / 2, ev = [];
  const pitch = (deg, base) => base + 12 * Math.floor(deg / 7) + song.scale[((Math.floor(deg) % 7) + 7) % 7] + (deg % 1 ? 1 : 0);
  const channels = new Map();
  song.parts.forEach((p) => {
    // Aynı çalgı+konum aynı kanalı paylaşır; davul kitleri ayrı kanallardadır
    const key = p.kit !== undefined ? `kit${p.kit}` : [p.inst, p.pan, p.vol, p.detune].join();
    if (!channels.has(key)) channels.set(key, { n: channels.size, p });
    const ch = channels.get(key).n;
    const note = (t, dur, n, v, hum = 0.008) => {
      const s = Math.max(0, t * spe + (rand() - 0.5) * 2 * hum + (p.late ?? 0));
      ev.push({ t: s, ch, n, v: Math.max(1, Math.min(127, Math.round(v + (rand() - 0.5) * 9))) });
      ev.push({ t: s + dur, ch, n, v: 0 });
    };
    let t = p.at ?? 0;
    if (p.mel) {
      for (const tok of p.mel.split(/\s+/)) {
        const m = /^(r|-?[\d.]+)\/([\d.]+)(~?)(!?)$/.exec(tok.replace('!~', '~!'));
        if (!m) { if (tok === '|') continue; throw new Error(`Okunamadı: ${tok}`); }
        const len = +m[2];
        if (m[1] !== 'r') {
          const d = +m[1] + (p.shift ?? 0), n = pitch(d, p.base), v = p.vel + (m[4] ? 14 : 0), dur = len * spe * (p.legato ?? 0.92);
          if (p.roll && len >= 2) {
            const k = Math.round(len * spe / 0.085);
            for (let i = 0; i < k; i++) note(t + (i * len) / k, (len * spe) / k, n, v - (i % 2 ? 14 : 4), 0.003);
          } else if (m[3]) {
            const g = 0.075;
            note(t, g, pitch(d + 1, p.base), v - 6, 0.002);
            note(t + g / spe, dur - g, n, v, 0.002);
          } else note(t, dur, n, v);
        }
        t += len;
      }
    }
    for (const [degs, len] of p.chords ?? []) {
      for (const d of degs) note(t, len * spe * (p.legato ?? 0.96), pitch(d, p.base), p.vel, 0.015);
      t += len;
    }
    for (const [degs, len] of p.arp ?? []) {
      const seq = [...degs, degs[0] + 7, degs[2], degs[1]];
      for (let i = 0; i < len; i++) note(t + i, spe * 2.5, pitch(seq[i % seq.length], p.base), p.vel + (i ? 0 : 10));
      t += len;
    }
    for (const [at, n, v] of p.drum ?? []) note(at, (p.hold ?? 1.5) * spe, n, v, 0.005);
  });
  return { ev: ev.sort((a, b) => a.t - b.t || a.v - b.v), channels, secs: song.len * spe };
}

/** Taş salon yankısı: sekiz geri beslemeli gecikme hattı, sağ ve sol ayrı. Parça döngü olduğundan iki tur işlenir, ikincisi alınır. */
function hall(L, R, wet = 0.17) {
  const n = L.length, times = [1499, 1693, 1889, 2087, 2311, 2543, 2789, 3049], pre = Math.round(0.024 * SR);
  const lines = times.map((t) => new Float32Array(t)), damp = new Float32Array(8), fb = times.map((t) => 10 ** ((-3 * t) / (SR * 2.1)));
  const [oL, oR, at, y] = [new Float32Array(n), new Float32Array(n), new Int32Array(8), new Float32Array(8)];
  let hp = 0, hx = 0;
  for (let i = -Math.min(n, 6 * SR); i < n; i++) {
    const j = (i - pre + 2 * n) % n, x = (L[j] + R[j]) * 0.5, side = (L[j] - R[j]) * 0.5;
    hp = 0.975 * (hp + x - hx); hx = x; // bas yankılanıp bulanmasın
    let sum = 0;
    for (let k = 0; k < 8; k++) { damp[k] += 0.42 * (lines[k][at[k]] - damp[k]); y[k] = damp[k] * fb[k]; sum += y[k]; }
    for (let k = 0; k < 8; k++) { lines[k][at[k]] = hp + (k & 1 ? side : -side) * 0.7 + y[k] - sum / 4; at[k] = (at[k] + 1) % times[k]; }
    if (i >= 0) { oL[i] = y[0] + y[2] - y[4] + y[6]; oR[i] = y[1] + y[3] - y[5] + y[7]; }
  }
  for (let i = 0; i < n; i++) { L[i] += oL[i] * wet; R[i] += oR[i] * wet; }
}

/** Bası ortada tutup üst sesleri iki yana açar. */
function widen(L, R, amount = 1.28) {
  const a = 1 - Math.exp((-2 * Math.PI * 180) / SR);
  let low = 0;
  for (let k = -SR; k < L.length; k++) {
    const i = (k + L.length) % L.length, m = (L[i] + R[i]) / 2, s = (L[i] - R[i]) / 2;
    low += a * (s - low);
    if (k >= 0) { const w = low * 0.6 + (s - low) * amount; L[i] = m + w; R[i] = m - w; }
  }
}

/** Bas ve tiz rafları (dB). */
function tilt(L, R, low = 0, high = 2.5) {
  const [a, b] = [180, 2600].map((f) => 1 - Math.exp((-2 * Math.PI * f) / SR)), [gl, gh] = [low, high].map((x) => 10 ** (x / 20) - 1);
  for (const x of [L, R]) {
    let [p, q] = [0, 0];
    for (let k = -SR; k < x.length; k++) {
      const i = (k + x.length) % x.length, v = x[i];
      if (k < 0) { p += a * (v - p); q += b * (v - q); continue; }
      p += a * (v - p); q += b * (v - q);
      x[i] = v + gl * p + gh * (v - q);
    }
  }
}

/** Yumuşak sıkıştırma ve ileriye bakan sınırlayıcı: ani vuruşlar kırpılmadan tavanın altında kalır. */
function master(L, R, target) {
  const n = L.length, rms = () => { let q = 0; for (let i = 0; i < n; i++) q += L[i] ** 2 + R[i] ** 2; return Math.sqrt(q / (2 * n)); };
  const scale = (g) => { for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; } };
  scale(target / rms());
  let env = 0;
  const [att, rel] = [Math.exp(-1 / (0.02 * SR)), Math.exp(-1 / (0.25 * SR))];
  for (let k = -SR; k < n; k++) {
    const i = (k + n) % n, x = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    env = x > env ? att * env + (1 - att) * x : rel * env + (1 - rel) * x;
    if (k >= 0) { const g = env > 0.32 ? (env / 0.32) ** -0.38 : 1; L[i] *= g; R[i] *= g; }
  }
  scale(target / rms());
  const look = Math.round(0.004 * SR), back = Math.exp(-1 / (0.09 * SR)), need = new Float32Array(n), g = new Float32Array(n);
  for (let i = 0; i < n; i++) need[i] = Math.min(1, CEIL / Math.max(1e-9, Math.abs(L[i]), Math.abs(R[i])));
  let hold = 1;
  for (let k = -SR; k < n; k++) {
    const i = (k + n) % n;
    let min = 1;
    for (let j = 0; j <= look; j++) min = Math.min(min, need[(i + j) % n]);
    hold = Math.min(min, 1 - (1 - hold) * back);
    if (k >= 0) g[i] = hold;
  }
  let sum = 0, limited = 0;
  for (let k = -look; k < n; k++) { // kazanç eğrisi de yumuşatılır
    sum += g[(k + n) % n] - (k > 0 ? g[(k - 1 - look + n) % n] : 0);
    if (k < 0) continue;
    const m = Math.min(1, sum / (look + 1));
    if (m < 0.99) limited++;
    L[k] *= m; R[k] *= m;
  }
  return limited / n;
}

async function render(song) {
  const { ev, channels, secs } = events(song);
  const synth = new SpessaSynthProcessor(SR);
  synth.soundBankManager.addSoundBank(bank, 'main');
  await synth.ready;
  while (synth.midiChannels.length < channels.size + 2) synth.createMIDIChannel();
  // 10. kanal (dizin 9) GM'de davuldur: yalnızca kit kullanır
  let next = 0; const map = new Map();
  for (const { n, p } of channels.values()) {
    if (p.kit !== undefined) { map.set(n, 9); synth.programChange(9, p.kit); }
    else { if (next === 9) next++; map.set(n, next++); }
    const c = map.get(n);
    if (p.kit === undefined) { synth.controllerChange(c, 0, p.inst[0]); synth.programChange(c, p.inst[1]); }
    synth.controllerChange(c, 7, p.vol ?? 90);
    synth.controllerChange(c, 10, p.pan ?? 64);
    synth.controllerChange(c, 91, 48);
    if (p.detune) synth.pitchWheel(c, 8192 + p.detune * 41);
  }
  const loop = Math.round(secs * SR), total = loop + TAIL * SR;
  const L = new Float32Array(total), R = new Float32Array(total);
  for (let pos = 0, i = 0; pos < total;) {
    while (i < ev.length && ev[i].t * SR <= pos) {
      const e = ev[i++], c = map.get(e.ch);
      if (e.v) synth.noteOn(c, e.n, e.v); else synth.noteOff(c, e.n);
    }
    const n = Math.min(128, total - pos);
    synth.process(L, R, pos, n);
    pos += n;
  }
  // Kuyruk başa eklenir: parça döngüde kesintisiz sarar
  for (const x of [L, R]) for (let i = loop; i < total; i++) x[i - loop] += x[i];
  const l = L.slice(0, loop), r = R.slice(0, loop);
  // Bölümlerin genel ses gücü: giriş ve dönüş kısık, doruk dolu
  const spe = 60 / song.bpm / 2, d = [[0, song.dyn[0][1]], ...song.dyn, [song.len, song.dyn[0][1]]];
  for (let i = 0, k = 0; i < loop; i++) {
    const t = i / SR / spe;
    while (k < d.length - 2 && t >= d[k + 1][0]) k++;
    const f = Math.min(1, (t - d[k][0]) / Math.max(1e-6, d[k + 1][0] - d[k][0])), g = d[k][1] + (d[k + 1][1] - d[k][1]) * f;
    l[i] *= g; r[i] *= g;
  }
  hall(l, r); widen(l, r); tilt(l, r, song.tone.low, song.tone.high);
  const limited = master(l, r, LOUD * 10 ** ((song.tone.gain ?? 0) / 20));
  let peak = 0; for (const x of [l, r]) for (let i = 0; i < loop; i++) peak = Math.max(peak, Math.abs(x[i]));
  const seg = Math.floor(loop / SEG), pad = Math.round(PAD * SR);
  let bytes = 0;
  for (let k = 0; k < SEG; k++) {
    const cut = (x) => Float32Array.from({ length: seg + 2 * pad }, (_, i) => x[(k * seg - pad + i + loop) % loop]);
    const enc = await createMp3Encoder();
    enc.configure({ sampleRate: SR, channels: 2, bitrate: 256 });
    const parts = [Buffer.from(enc.encode([cut(l), cut(r)]))]; parts.push(Buffer.from(enc.finalize()));
    const data = Buffer.concat(parts);
    bytes += data.length;
    fs.writeFileSync(path.join(outDir, `${song.id}-${k + 1}.mp3`), data);
  }
  if (process.env.WAV) { // dinlemek ve ölçmek için bölünmemiş hali
    const w = Buffer.alloc(44 + loop * 4); w.write('RIFF', 0); w.writeUInt32LE(36 + loop * 4, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(2, 22); w.writeUInt32LE(SR, 24); w.writeUInt32LE(SR * 4, 28); w.writeUInt16LE(4, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(loop * 4, 40);
    for (let i = 0; i < loop; i++) { w.writeInt16LE(Math.round(l[i] * 32767), 44 + i * 4); w.writeInt16LE(Math.round(r[i] * 32767), 46 + i * 4); }
    fs.writeFileSync(path.join(outDir, `${song.id}.wav`), w);
  }
  console.log(`${song.id}: ${secs.toFixed(1)} sn, dilim ${seg} örnek, ${(bytes / 1e6).toFixed(2)} MB, tepe ${peak.toFixed(2)}, sınırlanan %${(limited * 100).toFixed(1)}, kanal ${channels.size}`);
}

fs.mkdirSync(outDir, { recursive: true });
for (const s of SONGS) if (!only || s.id === only) await render(s);
