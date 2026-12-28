/**
 * songs.mjs içindeki parçaları MP3'e çevirir.
 * Kullanım: node render.mjs <GeneralUser-GS.sf2> <çıktı klasörü> [parça id]
 * Gerekenler: spessasynth_core, wasm-media-encoders (oyunun bağımlılığı değildir).
 */
import fs from 'node:fs';
import path from 'node:path';
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { createMp3Encoder } from 'wasm-media-encoders';
import { SONGS } from './songs.mjs';

const [, , bankFile, outDir, only] = process.argv;
const SR = 44100, TAIL = 5;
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
    synth.controllerChange(c, 91, 62);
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
  let sq = 0; for (let i = 0; i < loop; i++) sq += l[i] ** 2 + r[i] ** 2;
  const gain = 0.135 / Math.sqrt(sq / (2 * loop));
  let peak = 0;
  for (const x of [l, r]) for (let i = 0; i < loop; i++) { const y = x[i] * gain, a = Math.abs(y); x[i] = a > 0.6 ? Math.sign(y) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)) : y; peak = Math.max(peak, Math.abs(x[i])); }
  const enc = await createMp3Encoder();
  enc.configure({ sampleRate: SR, channels: 2, bitrate: 320 });
  const parts = [Buffer.from(enc.encode([l, r]))]; parts.push(Buffer.from(enc.finalize()));
  const file = path.join(outDir, `${song.id}.mp3`);
  fs.writeFileSync(file, Buffer.concat(parts));
  const env = Array.from({ length: 16 }, (_, k) => { let s = 0; const a = Math.floor(loop * k / 16), b = Math.floor(loop * (k + 1) / 16); for (let i = a; i < b; i++) s += l[i] ** 2; return Math.sqrt(s / (b - a)).toFixed(2); });
  console.log(`${song.id}: ${secs.toFixed(1)} sn, ${(fs.statSync(file).size / 1e6).toFixed(2)} MB, tepe ${peak.toFixed(2)}, kanal ${channels.size}, dikiş ${Math.abs(l[0] - l[loop - 1]).toFixed(3)}\n   ses düzeyi: ${env.join(' ')}`);
}

fs.mkdirSync(outDir, { recursive: true });
for (const s of SONGS) if (!only || s.id === only) await render(s);
