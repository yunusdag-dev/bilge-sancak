import { expect, it } from 'vitest';
import { parseSettings } from './settings';

it('onaylanmadan kapanan ilk 3D açılışı sonraki sefer düz haritaya döner', () => {
  expect(parseSettings(null)).toEqual({ mode: 'new', perf: false });
  expect(parseSettings('{"mode":"trying","perf":true}')).toEqual({ mode: 'off', perf: true });
  expect(parseSettings('{"mode":"on"}').mode).toBe('on');
  expect(parseSettings('bozuk').mode).toBe('new');
});
