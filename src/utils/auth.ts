/**
 * Üyelik: Google ve Apple ile giriş (Supabase Auth, PKCE akışı).
 * Çevrimiçi bölüm için zorunludur; bota karşı oyun girişsiz çalışır. Girişler .env dosyasındaki VITE_AUTH_PROVIDERS ile açılır.
 * Kurulum adımları: docs/GIRIS-KURULUMU.md
 */
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { User } from '@supabase/supabase-js';
import { PROVIDERS, signInRequired, supabase, type Provider } from '../services/supabase/client';

export { PROVIDERS, signInRequired, type Provider };
type Status = 'guest' | 'busy' | 'member';
type AuthError = 'failed' | 'cancelled' | null;

const APP_CALLBACK = 'com.bilgesancak.app://giris';

interface AuthStore {
  status: Status;
  name: string | null;
  error: AuthError;
}
export const useAuth = create<AuthStore>()(() => ({ status: 'guest', name: null, error: null }));
/** Çevrimiçi ekranların önüne giriş kapısı konsun mu? */
export const useNeedsSignIn = () => useAuth((s) => signInRequired && s.status !== 'member');

export function displayName(user: Pick<User, 'user_metadata' | 'email'>): string {
  const m = user.user_metadata ?? {};
  // Apple adı gizleyebilir; o durumda e-postanın baş kısmı kullanılır
  return String(m.full_name || m.name || user.email?.split('@')[0] || 'Oyuncu').slice(0, 24);
}

/** Dönüş adresindeki tek kullanımlık kodu okur. Başka adresler yok sayılır. */
export function parseCallback(url: string): { code: string } | { error: AuthError | 'linked' } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const code = u.searchParams.get('code');
  if (code) return { code };
  if (u.searchParams.get('error_code') === 'identity_already_exists') return { error: 'linked' };
  const err = u.searchParams.get('error');
  return err ? { error: err === 'access_denied' ? 'cancelled' : 'failed' } : null;
}

/** Durumu gerçek oturumdan okur: başarısız ya da sahte bir dönüş, açık oturumu kapatmaz. */
async function settle(error: AuthError) {
  const { data } = await (await supabase()).auth.getSession();
  const user = data.session?.user;
  if (user && !user.is_anonymous) useAuth.setState({ status: 'member', name: displayName(user), error: null });
  else useAuth.setState({ status: 'guest', name: null, error });
}

/** Google her girişte hesabı sorsun: yoksa çıkış yapan oyuncuyu sormadan eski hesabına geri sokar. */
export const chooser = (provider: Provider, first: boolean) => (provider === 'google' && first ? { queryParams: { prompt: 'select_account' } } : {});

let asked: Provider = PROVIDERS[0];
async function finish(url: string) {
  const r = parseCallback(url);
  if (!r) return;
  if ('error' in r) {
    if (r.error !== 'linked') return settle(r.error);
    useAuth.setState({ status: 'guest' });
    return signIn(asked, false); // bu hesap daha önce üye olmuş: misafir kaydına bağlamak yerine ona girilir
  }
  const { error } = await (await supabase()).auth.exchangeCodeForSession(r.code);
  await settle(error ? 'failed' : null);
}

/** Açılışta bir kez: kayıtlı oturumu geri yükler, giriş dönüşünü dinler. */
export async function initAuth() {
  if (!signInRequired) return;
  try {
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appUrlOpen', ({ url }) => {
        if (!url.startsWith(APP_CALLBACK)) return;
        void Browser.close().catch(() => {});
        void finish(url).catch(() => useAuth.setState({ status: 'guest', error: 'failed' }));
      });
      // Oyuncu giriş sayfasını kapatıp dönerse düğmeler kilitli kalmasın
      void Browser.addListener('browserFinished', () => {
        setTimeout(() => { if (useAuth.getState().status === 'busy') useAuth.setState({ status: 'guest', error: 'cancelled' }); }, 1500);
      });
    } else if (parseCallback(location.href)) {
      const back = location.href;
      history.replaceState(null, '', location.pathname);
      useAuth.setState({ status: 'busy' });
      return await finish(back);
    }
    await settle(null);
  } catch {
    useAuth.setState({ status: 'guest', error: 'failed' });
  }
}

/** keep: eski sürümde misafir oynadıysa puanı, kullanıcı adı ve arkadaşları bu hesaba geçer. */
export async function signIn(provider: Provider, keep = true) {
  if (!signInRequired || useAuth.getState().status === 'busy') return;
  useAuth.setState({ status: 'busy', error: null });
  asked = provider;
  try {
    const native = Capacitor.isNativePlatform();
    const { auth } = await supabase();
    const ask = { provider, options: { redirectTo: native ? APP_CALLBACK : location.origin + location.pathname, skipBrowserRedirect: true, ...chooser(provider, keep) } };
    const guest = keep && (await auth.getSession()).data.session?.user.is_anonymous;
    let { data, error } = guest ? await auth.linkIdentity(ask) : await auth.signInWithOAuth(ask);
    if (guest && error) ({ data, error } = await auth.signInWithOAuth(ask));
    if (error || !data.url) throw error;
    if (native) await Browser.open({ url: data.url });
    else location.assign(data.url);
  } catch {
    useAuth.setState({ status: 'guest', error: 'failed' });
  }
}

export async function signOut() {
  await (await supabase()).auth.signOut({ scope: 'local' }).catch(() => {});
  useAuth.setState({ status: 'guest', name: null, error: null });
}
