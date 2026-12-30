import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';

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
const { music, PIECES, TRACKS } = await import('./music');

/** Ses saati ile zamanlayıcıyı birlikte ilerletir, biten kaynakların olayını çalıştırır. */
async function pass(seconds: number) {
  for (let i = 0; i < seconds * 2; i++) {
    now += 0.5;
    await vi.advanceTimersByTimeAsync(500);
    for (const s of srcs) if (!s.off && now >= Math.min(s.at + s.length, s.stopped ?? Infinity)) s.onended?.();
  }
}
const heard = () => urls.filter((u) => u.endsWith('-1.mp3')).map((u) => /music\/(.+)-1/.exec(u)![1]);
beforeEach(() => { vi.useFakeTimers(); music.setScene('match'); srcs = []; urls.length = 0; broken = false; });
afterEach(async () => { music.stop(); await pass(3); vi.useRealTimers(); });

it('her parçanın bütün dilimleri pakette durur, altı devletin müziği 13 dakikadan uzundur', () => {
  expect(PIECES).toHaveLength(TRACKS.length + 2);
  expect(PIECES.slice(0, 6).reduce((sum, p) => sum + (p.part * 6) / 44100, 0)).toBeGreaterThan(13 * 60);
  for (const t of PIECES) {
    expect((t.part * 6) / 44100).toBeGreaterThan(80);
    for (let i = 1; i <= 6; i++) expect(existsSync(`public/audio/music/${t.file}-${i}.mp3`), `${t.file}-${i}`).toBe(true);
  }
  expect(readdirSync('public/audio/music')).toHaveLength(PIECES.length * 6); // kullanılmayan dosya pakete girmesin
});
it('bir parçanın dilimleri aralıksız eklenir, bellekte en çok iki dilim durur', async () => {
  music.start();
  const length = PIECES[music.getTrack()].part / 44100;
  for (let i = 0; i < 5; i++) { await pass(length); expect(srcs.filter((s) => !s.off).length).toBeLessThanOrEqual(2); }
  srcs.slice(1, 6).forEach((s, i) => expect(s.at - srcs[i].at).toBeCloseTo(length, 6));
  expect(urls.slice(0, 6).map((u) => /-(\d)\.mp3/.exec(u)![1]).join('')).toBe('123456');
});
it('maçta seçilen devletten başlar, altı parça sırayla döner', async () => {
  music.setTrack(4);
  music.start();
  await pass(PIECES.slice(0, 6).reduce((sum, p) => sum + (p.part * 6) / 44100 + 1, 0) + 20);
  expect(heard()).toEqual([4, 5, 0, 1, 2, 3, 4].map((i) => PIECES[i].file));
  music.setTrack(0);
}, 30_000);
it('menü müziği kendini tekrarlar, devlet seçilince değişmez; maça girince devletin parçası başlar', async () => {
  music.setScene('menu');
  music.start();
  await pass((PIECES[6].part * 6) / 44100 + 5);
  music.setTrack(2);
  await pass(2);
  expect(heard()).toEqual(['menu', 'menu']);
  music.setScene('match');
  await pass(3);
  expect(heard().slice(-1)).toEqual([PIECES[2].file]);
  expect(srcs.filter((s) => !s.off)).toHaveLength(1);
  music.setTrack(0);
});
it('düello müziği kendi parçasını çalar; bitince maç müziği kaldığı saniyeden sürer', async () => {
  music.start();
  await pass(30); // ikinci dilimin ortası
  const before = srcs.filter((s) => s.at <= now).slice(-1)[0];
  const heardFor = now - before.at;
  music.setScene('duel');
  await pass(10);
  expect(urls[urls.length - 1]).toContain('duello-');
  expect(srcs.filter((s) => !s.off).length).toBeLessThanOrEqual(2);
  const n = srcs.length;
  music.setScene('match');
  await pass(3);
  expect(srcs[n].offset - before.offset).toBeCloseTo(heardFor, 1);
  expect(srcs[n].length + srcs[n].offset).toBeCloseTo(before.length + before.offset, 6);
  music.setScene('menu');
  music.setScene('match');
  await pass(1);
  expect(heard().slice(-1)[0]).toBe(PIECES[0].file);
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
