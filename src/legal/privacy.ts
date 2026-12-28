/** Oyuncunun gizlilik seçimleri. Yalnızca bu cihazda saklanır. */
import { create } from 'zustand';
import { NOTICE_V, type Controller } from './texts';

const KEY = 'bilge-sancak-gizlilik';
const env = import.meta.env;
export const CONTROLLER: Controller = {
  name: (env.VITE_CONTROLLER_NAME as string | undefined) || '[geliştirici adı]',
  email: (env.VITE_CONTROLLER_EMAIL as string | undefined) || '[başvuru e-postası]',
};

export interface PrivacyChoice {
  seen: number; // okunan aydınlatma sürümü; 0 = henüz okunmadı
  adult: boolean;
  ads: boolean | null; // kişiselleştirilmiş reklam rızası; null = sorulmadı
  at: string | null; // rıza kararının zamanı
}
const EMPTY: PrivacyChoice = { seen: 0, adult: false, ads: null, at: null };

export function parseChoice(raw: string | null): PrivacyChoice {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<PrivacyChoice> | null;
    if (!v || !Number.isInteger(v.seen)) return EMPTY;
    const adult = v.adult === true;
    return { seen: v.seen!, adult, ads: adult && typeof v.ads === 'boolean' ? v.ads : null, at: typeof v.at === 'string' ? v.at : null };
  } catch { return EMPTY; }
}

export const usePrivacy = create<PrivacyChoice>()(() => parseChoice(localStorage.getItem(KEY)));
const save = (p: Partial<PrivacyChoice>) => {
  usePrivacy.setState(p);
  try { localStorage.setItem(KEY, JSON.stringify(usePrivacy.getState())); } catch { /* yazılamadı: sonraki açılışta yeniden sorulur */ }
};

/** Aydınlatma okundu. 18 yaşından küçüklere rıza hiç sorulmaz. */
export const acknowledge = (adult: boolean) => save({ seen: NOTICE_V, adult, ...(adult ? {} : { ads: null, at: null }) });
export const setAdConsent = (ads: boolean) => { if (usePrivacy.getState().adult) save({ ads, at: new Date().toISOString() }); };

/** Bu olmadan uygulama hiçbir sunucuya bağlanmaz. */
export const informed = (p: PrivacyChoice) => p.seen >= NOTICE_V;
export const needsAdChoice = (p: PrivacyChoice) => informed(p) && p.adult && p.ads === null;
export const personalisedAds = (p: PrivacyChoice) => informed(p) && p.adult && p.ads === true;
