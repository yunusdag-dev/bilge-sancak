import { expect, it } from 'vitest';
import { REGIONS } from '../data/regions';
import { GREAT_CITIES } from '../data/realms';
import { crowding, place, WAYS, type Box } from './labels';

const label = (r: (typeof REGIONS)[number], k: number) => ({ x: r.cx * k, y: r.cy * k * 0.92, full: r.name.tr.length * 7.6 + 4, short: r.name.tr.split(' & ')[0].length * 7.6 + 4, h: 16 });
/** `k`: bir harita biriminin ekrandaki pikseli. Açılışta 412 piksellik ekrana yaklaşık 560 birim sığar. */
const shown = (k: number) => {
  const placed: Box[] = [];
  const tight = crowding(REGIONS.map((r) => ({ x: r.cx, y: r.cy })));
  const order = REGIONS.map((_, i) => i).sort((a, b) => tight[b] - tight[a]).map((i) => REGIONS[i]);
  return new Map(order.map((r) => [r.id, place(label(r, k), -1, placed, placed.length)]));
};

it('maçın açıldığı yakınlıkta bütün vilayetlerin adı yazar', () => {
  const hidden = [...shown(0.73)].filter(([, way]) => way < 0).map(([id]) => id);
  expect(hidden).toEqual([]);
});
it('küçük telefonda da büyük şehirlerin tamamı, vilayetlerin neredeyse hepsi yazar', () => {
  const all = shown(0.62);
  for (const id of GREAT_CITIES) expect(all.get(id), id).toBeGreaterThanOrEqual(0);
  expect([...all.values()].filter((w) => w < 0).length).toBeLessThanOrEqual(4);
});
it('yazılar üst üste binmez; harita kayınca aynı yerinde kalır', () => {
  const placed: Box[] = [];
  const l = (x: number) => ({ x, y: 50, full: 100, short: 60, h: 16 });
  const first = place(l(50), -1, placed, 0);
  const second = place(l(70), -1, placed, 1);
  expect(first).toBe(0);
  expect(WAYS[second]).not.toEqual(WAYS[0]);
  expect(Math.abs(placed[0].x - placed[1].x) >= (placed[0].w + placed[1].w) / 2 || Math.abs(placed[0].y - placed[1].y) >= 16).toBe(true);
  const moved: Box[] = [];
  expect(place(l(53), first, moved, 0)).toBe(first);
  expect(place(l(73), second, moved, 1)).toBe(second);
});
