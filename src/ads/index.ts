/**
 * AdMob bağlantısı. Yalnızca telefonda çalışır; tarayıcıda ve internet yokken sessizce devre dışıdır.
 * Kimlikler .env dosyasından gelir; yoksa Google'ın DENEME reklamları gösterilir (para kazandırmaz).
 */
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { AdMob, InterstitialAdPluginEvents, RewardAdPluginEvents, type AdMobInitializationOptions } from '@capacitor-community/admob';
import { setAudioPaused } from '../utils/sound';
import { informed, needsAdChoice, personalisedAds, usePrivacy } from '../legal/privacy';
import { audience, mayShowInterstitial, type AdMemory } from './policy';

const env = import.meta.env;
const REWARDED = (env.VITE_ADMOB_REWARDED as string | undefined) || 'ca-app-pub-3940256099942544/5224354917';
const INTERSTITIAL = (env.VITE_ADMOB_INTERSTITIAL as string | undefined) || 'ca-app-pub-3940256099942544/1033173712';
const TESTING = !env.VITE_ADMOB_REWARDED;
const MEMORY = 'bilge-sancak-reklam';

export const useAds = create<{ ready: boolean; busy: boolean; privacy: boolean }>()(() => ({ ready: false, busy: false, privacy: false }));

const memory = (): AdMemory => {
  try { return { matches: 0, lastAdAt: 0, ...JSON.parse(localStorage.getItem(MEMORY) ?? '{}') }; } catch { return { matches: 0, lastAdAt: 0 }; }
};
const remember = (m: Partial<AdMemory>) => { try { localStorage.setItem(MEMORY, JSON.stringify({ ...memory(), ...m })); } catch { /* depolama dolu */ } };

let started: Promise<boolean> | null = null;
/** İzin formu (gereken ülkelerde) ve SDK kurulumu; bir kez. */
export function initAds(): Promise<boolean> {
  const p = usePrivacy.getState();
  if (!Capacitor.isNativePlatform() || !informed(p) || needsAdChoice(p)) return Promise.resolve(false);
  started ??= (async () => {
    try {
      let consent = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: !p.adult });
      if (consent.isConsentFormAvailable && consent.status === 'REQUIRED') consent = await AdMob.showConsentForm();
      if (!consent.canRequestAds) { started = null; return false; }
      await AdMob.initialize(audience(p.adult) as AdMobInitializationOptions);
      useAds.setState({ ready: true, privacy: consent.privacyOptionsRequirementStatus === 'REQUIRED' });
      return true;
    } catch {
      started = null; // internet yoktu: sonraki açılışta yeniden
      return false;
    }
  })();
  return started;
}

/** Rıza yoksa (ya da oyuncu 18 yaşından küçükse) yalnızca kişiselleştirilmemiş reklam istenir. */
const npa = () => !personalisedAds(usePrivacy.getState());

export const showPrivacyOptions = () => AdMob.showPrivacyOptionsForm().catch(() => {});

/** Reklam kapanana dek bekler; sesi kısar. `done` olaylarından biri gelmezse 90 sn sonra bırakır. */
async function present(events: string[], show: () => Promise<unknown>, onEvent?: (e: string) => void) {
  const handles: { remove: () => Promise<void> }[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 90_000);
      void (async () => {
        for (const name of events) {
          handles.push(await AdMob.addListener(name as never, (() => { onEvent?.(name); clearTimeout(timer); resolve(); }) as never));
        }
        setAudioPaused(true);
        await show();
      })().catch(reject);
    });
  } finally {
    setAudioPaused(false);
    for (const h of handles) void h.remove();
  }
}

/** Oyuncunun isteğiyle: reklam sonuna kadar izlenirse true. */
export const watchRewarded = async () => (await showRewarded()) === 'earned';

/** closed: oyuncu yarıda kapattı. none: gösterilecek reklam yoktu. */
export async function showRewarded(): Promise<'earned' | 'closed' | 'none'> {
  if (useAds.getState().busy || !(await initAds())) return 'none';
  useAds.setState({ busy: true });
  let earned = false;
  let shown = false;
  let handle: { remove: () => Promise<void> } | null = null;
  try {
    await AdMob.prepareRewardVideoAd({ adId: REWARDED, isTesting: TESTING, npa: npa() });
    handle = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; });
    await present([RewardAdPluginEvents.Dismissed, RewardAdPluginEvents.FailedToShow], () => AdMob.showRewardVideoAd(),
      (e) => { shown = e === RewardAdPluginEvents.Dismissed; });
    if (earned) {
      remember({ lastAdAt: Date.now() });
      loaded = null; // maç sonunda kendi isteğiyle izledi: hazırlanan geçiş reklamı gösterilmez
    }
  } catch { /* reklam yok */ } finally {
    void handle?.remove();
    useAds.setState({ busy: false });
  }
  return earned ? 'earned' : shown ? 'closed' : 'none';
}

/** Menüye basıldığında beklemesin diye geçiş reklamı maç biter bitmez yüklenir. */
let loaded: Promise<boolean> | null = null;

export function matchEnded(watchedRewarded: boolean) {
  remember({ matches: memory().matches + 1 });
  loaded = null;
  if (!useAds.getState().ready || !navigator.onLine) return;
  if (!mayShowInterstitial(memory(), { now: Date.now(), watchedRewarded })) return;
  loaded = AdMob.prepareInterstitial({ adId: INTERSTITIAL, isTesting: TESTING, npa: npa() }).then(() => true, () => false);
}

/** Maç bitip menüye dönülürken. Reklam hazır değilse en çok 1 saniye bekler. */
export async function maybeInterstitial() {
  const ad = loaded;
  loaded = null;
  if (!ad || useAds.getState().busy) return;
  useAds.setState({ busy: true });
  try {
    if (!(await Promise.race([ad, new Promise<boolean>((ok) => setTimeout(() => ok(false), 1000))]))) return;
    remember({ lastAdAt: Date.now() });
    await present([InterstitialAdPluginEvents.Dismissed, InterstitialAdPluginEvents.FailedToShow], () => AdMob.showInterstitial());
  } catch { /* reklam yok */ } finally {
    useAds.setState({ busy: false });
  }
}
