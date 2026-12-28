/**
 * Savaş çağrılarını (borazan, davul, çan, lavta) müzikteki çalgı kayıtlarıyla WAV'a çevirir: public/audio/sfx/cagri-*.wav
 * Kullanım: node cagrilar.mjs <GeneralUser-GS.sf2> <çıktı klasörü>
 * Zamanlar src/utils/sound.ts içindeki yedek (kodla üretilen) seslerle aynıdır.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';

const [, , bankFile, outDir] = process.argv;
const SR = 48000;
const buf = fs.readFileSync(bankFile);
const bank = SoundBankLoader.fromArrayBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));

// GM çalgı numaraları (0'dan sayar)
const I = { horn: 60, trumpet: 56, trombone: 57, brass: 61, bell: 14, lute: 24, harp: 46, taiko: 116, timpani: 47, choir: 52 };
const [C3, D3, Eb3, G3, A3, D4, E4, Fs4, G4, A4, B4, C5, D5, E5, G5, A5] = [48, 50, 51, 55, 57, 62, 64, 66, 67, 69, 71, 72, 74, 76, 79, 81];

/** [çalgı, nota, başlangıç, süre, vuruş] */
const horns = (n, at, len, v = 112) => [['horn', n, at, len, v], ['trombone', n, at, len, v - 26], ['horn', n - 12, at, len, v - 24]];
const call = (n, at, len, v = 112) => [...horns(n, at, len, v), ['trumpet', n, at, len, v - 30]];
const drum = (at, v = 118, n = 48) => [['taiko', n, at, 0.6, v], ['timpani', 38, at, 0.5, v - 34]];

const CALLS = {
  dogru: [...drum(0, 84), ['lute', G4, 0, 0.6, 104], ['lute', B4, 0.06, 0.6, 104], ['lute', D5, 0.12, 0.6, 108], ['lute', G5, 0.18, 0.9, 110], ['harp', G5, 0.18, 0.9, 80], ...call(G4, 0.08, 0.14, 92), ...call(D5, 0.22, 0.55, 104), ['bell', D5, 0.22, 0.9, 74]],
  yanlis: [...drum(0, 112, 45), ...horns(G3, 0.02, 0.2, 100), ...horns(Eb3, 0.22, 0.34, 104), ...horns(C3, 0.52, 0.6, 108), ['timpani', 36, 0.52, 0.8, 92]],
  hucum: [...drum(0), ...drum(0.14, 92, 50), ...drum(0.28, 124), ...horns(A3, 0.22, 0.2, 112), ...call(E4, 0.42, 0.62, 122), ['brass', A3, 0.42, 0.62, 84]],
  savunma: [['bell', A4 - 12, 0, 1.6, 112], ['bell', A4 - 12, 0.34, 1.5, 102], ...drum(0.12, 116, 45), ...drum(0.28, 110, 45), ...horns(D3, 0.35, 0.4, 104), ...horns(C3, 0.74, 0.6, 108)],
  pustu: [...drum(0, 114), ['bell', D5, 0.14, 1.2, 96], ['bell', A5, 0.26, 1.1, 84], ...call(D4, 0.22, 0.2, 104), ...call(A4, 0.42, 0.5, 112)],
  seri: [...call(E4, 0, 0.16, 104), ...call(A4, 0.16, 0.45, 114), ['bell', E5, 0.2, 0.7, 76]],
  fetih: [...drum(0, 116), ...drum(0.18, 104, 50), ...call(D4, 0.05, 0.16), ...call(Fs4, 0.22, 0.17, 114), ...call(A4, 0.4, 0.8, 122), ['brass', D4, 0.4, 0.8, 92], ['brass', Fs4, 0.4, 0.8, 88], ['lute', D5, 0.44, 0.8, 92], ['lute', A5, 0.52, 0.8, 86]],
  zafer: [...drum(0, 120), ...drum(0.22, 108), ...drum(0.44, 124), ...drum(0.68, 104, 50), ...drum(0.96, 112), ...drum(1.44, 108, 50), ...drum(1.68, 127),
    ...call(D4, 0.08, 0.15), ...call(D4, 0.28, 0.15), ...call(D4, 0.48, 0.15), ...call(Fs4, 0.68, 0.24, 114), ...call(A4, 0.96, 0.24, 116), ...call(Fs4, 1.24, 0.17, 112), ...call(A4, 1.44, 0.21, 116), ...call(D5, 1.68, 1.5, 124),
    ['brass', D4, 1.68, 1.5, 100], ['brass', Fs4, 1.68, 1.5, 96], ['brass', A4, 1.68, 1.5, 96], ['choir', D4, 1.68, 1.6, 92], ['choir', A4, 1.68, 1.6, 86], ['bell', D5, 1.68, 1.8, 98], ['timpani', 38, 1.68, 1.4, 112]],
  yenilgi: [...drum(0, 108, 45), ...horns(A3, 0.05, 0.42, 100), ...horns(G3, 0.5, 0.42, 100), ...horns(53, 0.95, 0.42, 102), ...horns(D3, 1.4, 1.2, 106), ['choir', D3, 1.4, 1.4, 80], ...drum(1.4, 96, 43)],
  arp: [C5, E5, G5, 84].flatMap((n, i) => [['harp', n, i * 0.07, 0.9, 96 + i * 4], ['lute', n - 12, i * 0.07, 0.6, 72]]),
  ors: [0, 0.22, 0.44].flatMap((at, i) => [['bell', [86, 87, 91][i], at, 0.35, 78 + i * 8], ...drum(at, 84, 52).slice(0, 1)]),
  davul: drum(0, 118),
  davul2: drum(0, 118, 50),
  nabiz: [['taiko', 53, 0, 0.3, 92]],
};

/** [baştan sona, sağda-solda yeri]: orkestra gibi yayılır */
const SEAT = { horn: 44, trumpet: 82, trombone: 88, brass: 64, bell: 92, lute: 36, harp: 34, taiko: 64, timpani: 58, choir: 64 };

async function render(name, notes) {
  const synth = new SpessaSynthProcessor(SR);
  synth.soundBankManager.addSoundBank(bank, 'main');
  await synth.ready;
  const kinds = [...new Set(notes.map((n) => n[0]))];
  while (synth.midiChannels.length < kinds.length + 2) synth.createMIDIChannel();
  const chan = new Map(kinds.map((k, i) => [k, i < 9 ? i : i + 1])); // 10. kanal davul kitidir
  for (const [k, c] of chan) {
    synth.controllerChange(c, 0, 0);
    synth.programChange(c, I[k]);
    synth.controllerChange(c, 7, 110);
    synth.controllerChange(c, 10, SEAT[k]);
    synth.controllerChange(c, 91, 70); // salon yankısı
  }
  const ev = notes.flatMap(([k, n, at, len, v]) => [{ t: at, c: chan.get(k), n, v }, { t: at + len, c: chan.get(k), n, v: 0 }]).sort((a, b) => a.t - b.t || a.v - b.v);
  const total = Math.ceil((Math.max(...notes.map((n) => n[2] + n[3])) + 1.6) * SR);
  const [L, R] = [new Float32Array(total), new Float32Array(total)];
  for (let pos = 0, i = 0; pos < total;) {
    while (i < ev.length && ev[i].t * SR <= pos) { const e = ev[i++]; if (e.v) synth.noteOn(e.c, e.n, e.v); else synth.noteOff(e.c, e.n); }
    const n = Math.min(64, total - pos);
    synth.process(L, R, pos, n);
    pos += n;
  }
  let peak = 1e-6;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  // Duyulmayan kuyruk atılır, sonu yumuşar
  let end = total;
  while (end > SR * 0.3 && Math.max(Math.abs(L[end - 1]), Math.abs(R[end - 1])) < peak * 0.0012) end--;
  const fade = Math.floor(SR * 0.15);
  const out = Buffer.alloc(44 + end * 4);
  out.write('RIFF', 0); out.writeUInt32LE(36 + end * 4, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(end * 4, 40);
  for (let i = 0; i < end; i++) {
    const g = (0.89 / peak) * Math.min(1, (end - 1 - i) / fade);
    out.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4);
    out.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4);
  }
  fs.writeFileSync(path.join(outDir, `cagri-${name}.wav`), out);
  let first = 0;
  while (first < end && Math.abs(L[first]) < peak * 0.05) first++;
  console.log(name.padEnd(9), `${(end / SR).toFixed(2)} sn, ilk ses ${(first / SR * 1000).toFixed(0)} ms, ham tepe ${peak.toFixed(2)}`);
}

fs.mkdirSync(outDir, { recursive: true });
for (const [name, notes] of Object.entries(CALLS)) await render(name, notes);
