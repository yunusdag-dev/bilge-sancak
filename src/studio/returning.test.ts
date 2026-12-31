import { expect, it } from 'vitest';
import { placeOf } from './returning';

it('telefon oyunu kapattıysa oyuncu yalnız süren maça döner', () => {
  expect(placeOf({ screen: 'game', playing: true, online: false })).toBe('match');
  expect(placeOf({ screen: 'game', playing: false, online: false })).toBe('menu'); // maç bitmişti
  expect(placeOf({ screen: 'menu', playing: true, online: false })).toBe('menu'); // menüdeyken kayıtlı maç kendiliğinden açılmaz
  expect(placeOf({ screen: 'lobby', playing: false, online: true })).toBe('online');
});
