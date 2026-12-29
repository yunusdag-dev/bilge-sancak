import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';

interface Src { at: number; offset: number; length: number; stopped: number | null; onended?: () => void; off: boolean }
let now = 0;
let srcs: Src[] = [];
const param = () => ({ value: 0, cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
const ctx = {
  state: 'running', destination: {}, get currentTime() { return now; },
  addEventListener() {}, resume: async () => {}, suspend: vi.fn(async () => {}), decodeAudioData: async () => ({}),
  createGain: () => { const g = { gain: param(), context: ctx, connect: (x: unknown) => x, disconnect() {} }; return g; },
  createBufferSource: () => {
    const s: Src = { at: 0, offset: 0, length: 0, stopped: null, off: false };
    srcs.push(s);
    return Object.assign(s, { connect: (x: unknown) => x, disconnect() { s.off = true; }, start(at: number, offset: number, length: number) { Object.assign(s, { at, offset, length }); }, stop(t: number) { s.stopped = t; } });
  },
};
const urls: string[] = [];
let broken = false;
vi.stubGlobal('window', globalThis);
vi.stubGlobal('document', { hidden: false, addEventListener() {} });
vi.stubGlobal('AudioContext', function AudioContext() { return ctx; });
vi.stubGlobal('fetch', async (u: string) => { urls.push(u); return { ok: !broken, status: 500, arrayBuffer: async () => new ArrayBuffer(0) }; });
const { music, TRACKS } = await import('./music');

/** Ses saati ile zamanlayıcıyı birlikte ilerletir, biten kaynakların olayını çalıştırır. */
async function pass(seconds: number) {
  for (let i = 0; i < seconds * 2; i++) {
    now += 0.5;
    await vi.advanceTimersByTimeAsync(500);
    for (const s of srcs) if (!s.off && now >= Math.min(s.at + s.length, s.stopped ?? Infinity)) s.onended?.();
  }
}
beforeEach(() => { vi.useFakeTimers(); srcs = []; urls.length = 0; broken = false; });
afterEach(async () => { music.stop(); await pass(3); vi.useRealTimers(); });

it('her parçanın bütün dilimleri pakette durur ve her parça 90 saniyeden uzundur', () => {
  for (const t of TRACKS) {
    expect((t.part * 6) / 44100).toBeGreaterThan(150);
    for (let i = 1; i <= 6; i++) expect(existsSync(`public/audio/music/${t.file}-${i}.mp3`), `${t.file}-${i}`).toBe(true);
  }
});
it('dilimler aralıksız eklenir, parça başa döner, bellekte en çok iki dilim durur', async () => {
  music.start();
  const length = TRACKS[music.getTrack()].part / 44100;
  for (let i = 0; i < 9; i++) { await pass(length); expect(srcs.filter((s) => !s.off).length).toBeLessThanOrEqual(2); }
  expect(srcs.length).toBeGreaterThan(8);
  srcs.slice(1).forEach((s, i) => expect(s.at - srcs[i].at).toBeCloseTo(length, 6));
  expect(urls.slice(0, 8).map((u) => /-(\d)\.mp3/.exec(u)![1]).join('')).toBe('12345612');
});
it('parça değişince ya da müzik kapanınca eski sesler durur, yeni dilim hazırlanmaz', async () => {
  music.start();
  await pass(20);
  const old = [...srcs];
  music.setTrack(music.getTrack() + 1);
  await pass(3);
  expect(old.every((s) => s.off)).toBe(true);
  expect(srcs.filter((s) => !s.off)).toHaveLength(1);
  music.stop();
  await pass(3);
  const n = urls.length;
  await pass(60);
  expect(srcs.every((s) => s.off)).toBe(true);
  expect(urls).toHaveLength(n);
});
it('dilim okunamazsa yeniden dener ve müzik sürer', async () => {
  music.start();
  await pass(1);
  broken = true;
  await pass(24);
  broken = false;
  await pass(20);
  expect(srcs.filter((s) => !s.off).length).toBeGreaterThan(0);
  expect(srcs.length).toBeGreaterThan(1);
});
