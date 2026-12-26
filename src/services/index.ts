/** Tek seçim noktası: hangi arka uç kullanılacak? */
import type { Backend } from './types';
import { configured } from './supabase/client';
import { supabaseBackend } from './supabase';
import { localBackend } from './local';

let cached: Backend | null = null;
export function backend(): Backend {
  if (cached) return cached;
  if (configured) return (cached = supabaseBackend);
  // Sekme başına ayrı deneme kimliği; yenileyince aynı kalır
  let id = sessionStorage.getItem('bilge-sancak-kimlik');
  if (!id) sessionStorage.setItem('bilge-sancak-kimlik', (id = crypto.randomUUID()));
  return (cached = localBackend(id));
}
