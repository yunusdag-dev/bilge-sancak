import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
});
import { acknowledge, informed, needsAdChoice, parseChoice, personalisedAds, setAdConsent, usePrivacy } from './privacy';
import { notice } from './texts';

const now = () => usePrivacy.getState();

it('okumadan bağlantı yok; rıza varsayılan olarak kapalı ve geri alınabilir', () => {
  expect(informed(now())).toBe(false);
  acknowledge(true);
  expect(informed(now())).toBe(true);
  expect(needsAdChoice(now())).toBe(true);
  expect(personalisedAds(now())).toBe(false);
  setAdConsent(true);
  expect(personalisedAds(now())).toBe(true);
  setAdConsent(false);
  expect(personalisedAds(now())).toBe(false);
});

it('18 yaşından küçüğe rıza sorulmaz ve kişisel reklam açılamaz', () => {
  acknowledge(false);
  setAdConsent(true);
  expect(needsAdChoice(now())).toBe(false);
  expect(personalisedAds(now())).toBe(false);
  expect(parseChoice('{"seen":1,"adult":false,"ads":true}').ads).toBeNull();
});

it('bozuk kayıt okunmamış sayılır; iki dilde aynı bölümler vardır', () => {
  for (const raw of [null, '', '{', '[]', '{"seen":"1"}']) expect(informed(parseChoice(raw))).toBe(false);
  const c = { name: 'A', email: 'b' };
  expect(notice('tr', c).map((s) => s.p.length)).toEqual(notice('en', c).map((s) => s.p.length));
});
