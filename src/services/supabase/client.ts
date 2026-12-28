/** supabase-js'e dokunan tek yer (bu klasör). Kütüphane yalnızca çevrimiçi bir iş istenince iner. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { REQUEST_MS } from '../within';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = !!URL_ && !!KEY;

export type Provider = 'google' | 'apple';
/** Panelde gerçekten kurulmuş girişler (VITE_AUTH_PROVIDERS=google,apple). */
export const PROVIDERS = (['google', 'apple'] as const).filter((p) => String(import.meta.env.VITE_AUTH_PROVIDERS ?? '').split(',').includes(p));
/** Giriş kuruluysa çevrimiçi bölüm (maç, arkadaşlar, sıralama) üyesiz açılmaz. Bota karşı oyun hiçbir zaman giriş istemez. */
export const signInRequired = configured && PROVIDERS.length > 0;

/** Her isteğe süre koyar: bağlantı var ama cevap yoksa istek iptal edilir. */
export const timedFetch: typeof fetch = (url, init) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), REQUEST_MS);
  const outer = init?.signal;
  if (outer?.aborted) stop.abort();
  outer?.addEventListener('abort', () => stop.abort(), { once: true });
  return fetch(url, { ...init, signal: stop.signal }).finally(() => clearTimeout(timer));
};

let client: Promise<SupabaseClient> | null = null;
export function supabase() {
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    // autoRefreshToken kapalı: bot maçı oynanırken arka planda hiçbir istek çıkmaz.
    // Süresi dolan oturum, bir sonraki çevrimiçi işte getSession() ile yenilenir.
    createClient(URL_!, KEY!, { auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: false }, global: { fetch: timedFetch } }))
    .catch((e: unknown) => { client = null; throw e; }); // kütüphane inmediyse sonraki denemede yeniden
  return client;
}
