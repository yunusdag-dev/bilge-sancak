import { expect, it } from 'vitest';
import { isWord, OWLS, owlOf, PHRASES } from './words';

it('her sözün Türkçesi ve İngilizcesi vardır; dokuz baykuş ifadesi resimle aynı sıradadır', () => {
  for (const w of [...PHRASES, ...OWLS]) expect(w.tr && w.en).toBeTruthy();
  expect(OWLS).toHaveLength(9);
  expect(owlOf(0)).toBe(-1);
  expect(owlOf(PHRASES.length)).toBe(0);
  expect(owlOf(PHRASES.length + 8)).toBe(8);
});
it('listede olmayan hiçbir şey söz sayılmaz', () => {
  for (const x of [-1, 17, 1.5, '1', 'merhaba', null, undefined, {}, NaN]) expect(isWord(x)).toBe(false);
  expect(isWord(16)).toBe(true);
});
