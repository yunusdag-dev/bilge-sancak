import { expect, it } from 'vitest';
import { afterLoss, parseSettings } from './settings';

it('onaylanmadan kapanan ilk 3D açılışı sonraki sefer düz haritaya döner', () => {
  expect(parseSettings(null)).toEqual({ mode: 'new', perf: false, follow: true });
  expect(parseSettings('{"mode":"trying","perf":true}')).toEqual({ mode: 'off', perf: true, follow: true });
  expect(parseSettings('{"mode":"on"}').mode).toBe('on');
  expect(parseSettings('bozuk').mode).toBe('new');
});

it('ekran kartı koparsa harita iki kez yeniden kurulur, bir dakikada üçüncüsünde düz haritaya geçilir', () => {
  expect(afterLoss([], 1000)).toBe('restart');
  expect(afterLoss([1000], 5000)).toBe('restart');
  expect(afterLoss([1000, 5000], 9000)).toBe('flat');
  expect(afterLoss([1000, 5000], 90_000)).toBe('restart');
});
