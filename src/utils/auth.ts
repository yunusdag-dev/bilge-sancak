/**
 * Üyelik: Google ve Apple ile giriş (Supabase Auth, PKCE akışı).
 * Anahtarlar .env dosyasından gelir; yoksa oyun misafir olarak aynen çalışır.
 * Kurulum adımları: docs/GIRIS-KURULUMU.md
 */
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import type { User } from '@supabase/supabase-js';
import { configured, supabase } from '../services/supabase/client';

export type Provider = 'google' | 'apple';
type Status = 'guest' | 'busy' | 'member';
type AuthError = 'failed' | 'cancelled' | null;

const APP_CALLBACK = 'com.bilgesancak.app://giris';

/** Panelde gerçekten kurulmuş girişler (VITE_AUTH_PROVIDERS=google,apple). Boşsa giriş düğmesi hiç görünmez. */
export const PROVIDERS = (['google', 'apple'] as const).filter((p) => String(import.meta.env.VITE_AUTH_PROVIDERS ?? '').split(',').includes(p));
export const authReady = configured && PROVIDERS.length > 0;

interface AuthStore {
  status: Status;
  name: string | null;
  error: AuthError;
}
export const useAuth = create<AuthStore>()(() => ({ status: 'guest', name: null, error: null }));

export function displayName(user: Pick<User, 'user_metadata' | 'email'>): string {
  const m = user.user_metadata ?? {};
  // Apple adı gizleyebilir; o durumda e-postanın baş kısmı kullanılır
  return String(m.full_name || m.name || user.email?.split('@')[0] || 'Oyuncu').slice(0, 24);
}

/** Dönüş adresindeki tek kullanımlık kodu okur. Başka adresler yok sayılır. */
export function parseCallback(url: string): { code: string } | { error: AuthError } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const code = u.searchParams.get('code');
  if (code) return { code };
  const err = u.searchParams.get('error');
  return err ? { error: err === 'access_denied' ? 'cancelled' : 'failed' } : null;
}

async function finish(url: string) {
  const r = parseCallback(url);
  if (!r) return;
  if ('error' in r) return useAuth.setState({ status: 'guest', error: r.error });
  const { data, error } = await (await supabase()).auth.exchangeCodeForSession(r.code);
  if (error || !data.user) return useAuth.setState({ status: 'guest', error: 'failed' });
  useAuth.setState({ status: 'member', name: displayName(data.user), error: null });
}

/** Açılışta bir kez: kayıtlı oturumu geri yükler, giriş dönüşünü dinler. */
export async function initAuth() {
  if (!authReady) return;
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
    const { data } = await (await supabase()).auth.getSession();
    if (data.session && !data.session.user.is_anonymous) useAuth.setState({ status: 'member', name: displayName(data.session.user) });
  } catch {
    useAuth.setState({ status: 'guest', error: 'failed' });
  }
}

export async function signIn(provider: Provider) {
  if (!authReady || useAuth.getState().status === 'busy') return;
  useAuth.setState({ status: 'busy', error: null });
  try {
    const native = Capacitor.isNativePlatform();
    const { data, error } = await (await supabase()).auth.signInWithOAuth({
      provider,
      options: { redirectTo: native ? APP_CALLBACK : location.origin + location.pathname, skipBrowserRedirect: true },
    });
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
