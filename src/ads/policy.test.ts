import { expect, it } from 'vitest';
import { MaxAdContentRating } from '@capacitor-community/admob';
import { audience, mayShowInterstitial, MIN_GAP_MS } from './policy';

it('18 yaşından küçüğün reklam isteği çocuk olarak işaretlenir ve genel izleyiciyle sınırlanır', () => {
  expect(audience(false)).toEqual({ maxAdContentRating: MaxAdContentRating.General, tagForChildDirectedTreatment: true });
  expect(audience(true)).toEqual({ maxAdContentRating: MaxAdContentRating.ParentalGuidance, tagForUnderAgeOfConsent: false });
});

const now = 10 * MIN_GAP_MS;
it('ilk maç, sık aralık ve ödüllü izleyen reklamsız kalır', () => {
  const ok = { matches: 2, lastAdAt: now - MIN_GAP_MS };
  expect(mayShowInterstitial(ok, { now, watchedRewarded: false })).toBe(true);
  expect(mayShowInterstitial({ ...ok, matches: 1 }, { now, watchedRewarded: false })).toBe(false);
  expect(mayShowInterstitial({ ...ok, lastAdAt: now - 1000 }, { now, watchedRewarded: false })).toBe(false);
  expect(mayShowInterstitial(ok, { now, watchedRewarded: true })).toBe(false);
});
