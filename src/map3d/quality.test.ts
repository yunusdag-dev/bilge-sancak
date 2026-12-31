import { expect, it } from 'vitest';
import { Pace, SHARPNESS } from './quality';

const run = (gap: (i: number) => number, lowest = false, seconds = 4) => {
  const p = new Pace();
  let t = 1000;
  for (let i = 0; t < 1000 + seconds * 1000; i++) {
    const [v, by] = p.frame(t, lowest);
    if (v !== 'ok') return [v, by];
    t += gap(i);
  }
  return ['ok', 0];
};

it('akıcı telefonda kalite düşmez; tek tük takılma sayılmaz', () => {
  expect(run(() => 16.7)).toEqual(['ok', 0]);
  expect(run(() => 8.3)).toEqual(['ok', 0]);
  expect(run((i) => (i % 9 ? 16.7 : 90))).toEqual(['ok', 0]);
});
it('yavaş telefonda bir, çok yavaşta iki basamak iner', () => {
  expect(run(() => 28)).toEqual(['down', 1]);
  expect(run(() => 60)).toEqual(['down', 2]);
});
it('iki saniyelik geçici yavaşlama netliği düşürmez', () => {
  expect(run((i) => (i < 70 ? 28 : 16.7), false, 8)).toEqual(['ok', 0]);
});
it('en alt basamakta ancak gerçekten takılıyorsa durur', () => {
  expect(run(() => 40, true)).toEqual(['ok', 0]);
  expect(run(() => 120, true)).toEqual(['stuck', 0]);
});
it('dinlenme ve duraklama ölçüme girmez', () => {
  const p = new Pace();
  p.rest(0, 5000);
  for (let t = 0; t < 5000; t += 100) expect(p.frame(t, false)[0]).toBe('ok');
  p.frame(5000, false);
  p.pause();
  expect(p.frame(60_000, false)[0]).toBe('ok');
});
it('basamaklar gittikçe sadeleşir', () => {
  expect([...SHARPNESS].sort((a, b) => b - a)).toEqual(SHARPNESS);
});
