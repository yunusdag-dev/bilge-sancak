/** supabase-js'e dokunan tek yer (bu klasör). Kütüphane yalnızca çevrimiçi bir iş istenince iner. */
import type { SupabaseClient } from '@supabase/supabase-js';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = !!URL_ && !!KEY;

let client: Promise<SupabaseClient> | null = null;
export function supabase() {
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    // autoRefreshToken kapalı: bot maçı oynanırken arka planda hiçbir istek çıkmaz.
    // Süresi dolan oturum, bir sonraki çevrimiçi işte getSession() ile yenilenir.
    createClient(URL_!, KEY!, { auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: false } }));
  return client;
}
