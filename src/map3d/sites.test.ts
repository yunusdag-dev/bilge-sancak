import fs from 'node:fs';
import { expect, it } from 'vitest';
import { newGameState } from '../utils/engine';
import { BANNERS } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import atlas from './atlas.json';
import { LANDS, regionAt } from './geometry';
import { buildings, fitOf, nature, sorted } from './sites';
import { BESIDE, stride } from './Pawn';

const game = () => newGameState('1v3', 'ottoman', 'easy', 'short');
const at = atlas.at as Record<string, number[]>;

it('her devletin sarayı, büyük ve küçük kalesi, askeri ve sancağı resim dosyasındadır', () => {
  expect(fs.statSync('public/map/resimler.webp').size).toBeGreaterThan(500_000);
  for (const b of BANNERS) for (const kind of ['saray', 'kale', 'kule', 'asker', 'sancak']) expect(at[`${kind}-${b.id}`], `${kind}-${b.id}`).toBeDefined();
  for (const [name, [x, y, w, h]] of Object.entries(at)) expect(x >= 0 && y >= 0 && x + w <= atlas.w && y + h <= atlas.h, name).toBe(true);
});

it('başkentte saray, kalede büyük kale, öteki toprakta küçük kale; sahipsiz yerde köy ya da şehir durur', () => {
  const g = game();
  Object.assign(g.regions.istanbul, { owner: 'p0', isCapital: true, hasFortress: true });
  Object.assign(g.regions.bulgaria, { owner: 'p0', hasFortress: true });
  g.regions.greece.owner = 'p0';
  g.regions.hungary.breach = 'p0';
  const all = buildings(g);
  const of = (id: string) => all.filter((c) => c.region === id).map((c) => c.art);
  for (const l of LANDS) expect(of(l.id), l.id).toHaveLength(1);
  expect([of('istanbul'), of('bulgaria'), of('greece'), of('paris')].flat()).toEqual(['saray-ottoman', 'kale-ottoman', 'kule-ottoman', 'katedral']);
  expect(all.map((c) => c.art)).toEqual(expect.arrayContaining(['yikinti', 'ordugah']));
  for (const c of all) expect(at[c.art], c.art).toBeDefined();
});

it('bölüm dışındaki topraklarda yapı yoktur', () => {
  const g = { ...game(), chapter: 'ortadogu' };
  expect(buildings(g).some((c) => c.region === 'paris')).toBe(false);
  expect(buildings(g).some((c) => c.region === 'baghdad')).toBe(true);
});

it('ağaçlar hep aynı yerde, kendi toprağında ve şehrin dışındadır', () => {
  const all = nature();
  expect(nature()).toBe(all);
  expect(all.length).toBeGreaterThan(80);
  expect(all.length).toBeLessThan(250); // telefonda akıcı kalsın
  for (const c of all) {
    const id = regionAt(c.x, c.y);
    expect(id).not.toBeNull();
    expect(at[c.art], c.art).toBeDefined();
    const r = REGION_MAP[id!];
    expect(Math.abs(c.x - r.cx) < 12 * fitOf(id!) && c.y > r.cy - 14 * fitOf(id!) && c.y < r.cy + 8, `${id} ${c.art}`).toBe(false);
  }
  const ys = sorted(all).map((c) => c.y);
  expect([...ys].sort((a, b) => a - b)).toEqual(ys);
});

it('asker yerinden kalkıp hedefe iner', () => {
  expect(stride(0)).toEqual({ along: 0, up: 0 });
  expect(stride(1)).toEqual({ along: 1, up: 0 });
  expect(stride(0.5).up).toBe(0); // yürürken ayağı yerde
  expect(stride(0.91).up).toBeGreaterThan(0.9); // sonunda sıçrar
  for (let k = 0.02; k <= 1; k += 0.02) expect(stride(k).along).toBeGreaterThanOrEqual(stride(k - 0.02).along);
  expect(BESIDE).toBeGreaterThan(10);
});
