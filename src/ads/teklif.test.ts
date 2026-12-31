/** Maç sonunda kendi isteğiyle reklam izleyen oyuncuya ayrıca geçiş reklamı çıkmaz; izlemeyene kural aynen işler. */
import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.stubGlobal('navigator', { onLine: true });
  return { mem, on: new Map<string, () => void>(), interstitials: 0, finish: true, fail: false };
});
vi.mock('@capacitor/core', async (real) => ({ ...(await real<object>()), Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true } }));
vi.mock('../utils/sound', () => ({ setAudioPaused: () => {} }));
vi.mock('../legal/privacy', () => ({ informed: () => true, needsAdChoice: () => false, personalisedAds: () => false, usePrivacy: { getState: () => ({ adult: true }) } }));
vi.mock('@capacitor-community/admob', () => ({
  InterstitialAdPluginEvents: { Dismissed: 'iKapandi', FailedToShow: 'iOlmadi' },
  RewardAdPluginEvents: { Dismissed: 'rKapandi', FailedToShow: 'rOlmadi', Rewarded: 'odul' },
  AdMob: {
    requestConsentInfo: async () => ({ canRequestAds: true, status: 'OBTAINED' }), initialize: async () => {},
    addListener: async (name: string, fn: () => void) => { h.on.set(name, fn); return { remove: async () => void h.on.delete(name) }; },
    prepareRewardVideoAd: async () => { if (h.fail) throw new Error('no fill'); }, prepareInterstitial: async () => {},
    showRewardVideoAd: async () => { if (h.finish) h.on.get('odul')?.(); h.on.get('rKapandi')?.(); },
    showInterstitial: async () => { h.interstitials++; h.on.get('iKapandi')?.(); },
  },
}));

const ads = await import('./index');
beforeEach(async () => { h.interstitials = 0; h.finish = true; h.fail = false; h.mem.set('bilge-sancak-reklam', JSON.stringify({ matches: 5, lastAdAt: 0 })); await ads.initAds(); });

it('teklife dokunmayan oyuncuda seyrek geçiş reklamı kuralı değişmez', async () => {
  ads.matchEnded(false);
  await ads.maybeInterstitial();
  expect(h.interstitials).toBe(1);
});
it('maç sonunda ödüllü izleyene ayrıca reklam gösterilmez', async () => {
  ads.matchEnded(false);
  expect(await ads.watchRewarded()).toBe(true);
  await ads.maybeInterstitial();
  expect(h.interstitials).toBe(0);
});
it('reklamı yarıda kesen ödül almaz', async () => {
  h.finish = false;
  expect(await ads.watchRewarded()).toBe(false);
});
it('yarıda kesmek ile reklamın hiç gelmemesi ayrılır', async () => {
  h.finish = false;
  expect(await ads.showRewarded()).toBe('closed');
  h.fail = true;
  expect(await ads.showRewarded()).toBe('none');
});
