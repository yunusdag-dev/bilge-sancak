/**
 * Soru paketinin internetten güncellenmesi. Oyun gömülü sorularla her zaman çalışır;
 * bu dosya yalnızca daha yeni bir paket varsa onu indirip telefonda saklar.
 *   version.json  ->  { "v": 2, "file": "sorular-2.json", "sha256": "..." }
 */
import type { Question } from '../types';
import { EMBEDDED_V, isValid, mergeQuestions, useBank } from '../data/questions';

const BASE = (import.meta.env.VITE_QUESTIONS_URL as string | undefined) ?? 'https://yunusdag-dev.github.io/bilge-sancak/sorular/';
const DAY = 24 * 3600_000;
const CHECKED = 'bilge-sancak-soru-kontrol';
const MAX_BYTES = 5_000_000;

export interface Pack { v: number; questions: Question[] }

/** En az gömülü paket kadar soru içermeyen veya bozuk soru taşıyan paket kabul edilmez. */
export function parsePack(raw: unknown, v: number, atLeast = 100): Pack | null {
  const qs = (raw as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(qs) || qs.length < atLeast || !qs.every(isValid)) return null;
  const questions = mergeQuestions([qs as Question[]]);
  const live = questions.filter((q) => (q.v ?? 1) <= v && !(q.x && q.x <= v));
  const full = (['easy', 'medium', 'hard'] as const).every((d) => live.some((q) => q.difficulty === d));
  return questions.length === qs.length && full ? { v, questions } : null;
}

// ---- telefondaki kopya (IndexedDB) ----
function db<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const open = indexedDB.open('bilge-sancak', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode);
      const req = run(tx.objectStore('kv'));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); no(tx.error); };
    };
  });
}

/** Açılışta: indirilmiş paket gömülüden yeniyse onu kullan. */
export async function loadPack() {
  try {
    const saved = await db<Pack | undefined>('readonly', (s) => s.get('pack'));
    if (!saved || saved.v <= EMBEDDED_V) return;
    const pack = parsePack(saved, saved.v);
    if (pack) useBank(pack.questions, pack.v);
  } catch { /* gömülü sorularla devam */ }
}

async function get(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(String(r.status));
  const body = await r.arrayBuffer();
  if (body.byteLength > MAX_BYTES) throw new Error('size');
  return body;
}
const json = (b: ArrayBuffer) => JSON.parse(new TextDecoder().decode(b)) as unknown;

/** Yeni sürümü indirir ve doğrular; yoksa ya da bozuksa null döner. */
export async function fetchPack(have: number, download = get): Promise<Pack | null> {
  const info = json(await download(`${BASE}version.json`)) as { v?: unknown; file?: unknown; sha256?: unknown };
  if (!Number.isInteger(info?.v) || (info.v as number) <= have) return null;
  if (typeof info.file !== 'string' || !/^[a-z0-9-]+\.json$/.test(info.file)) return null; // yalnızca aynı klasör
  const body = await download(BASE + info.file);
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sum === info.sha256 ? parsePack(json(body), info.v as number) : null;
}

/** Günde en çok bir kez, ana menüdeyken çağrılır. Paket bir sonraki açılışta kullanılır. */
export async function checkForPack(now = Date.now()) {
  try {
    if (!BASE || !navigator.onLine || now - Number(localStorage.getItem(CHECKED) ?? 0) < DAY) return;
    localStorage.setItem(CHECKED, String(now));
    const saved = await db<Pack | undefined>('readonly', (s) => s.get('pack'));
    const pack = await fetchPack(Math.max(EMBEDDED_V, saved?.v ?? 0));
    if (pack) await db('readwrite', (s) => s.put(pack, 'pack'));
  } catch { /* internet yok veya sunucu kapalı: yarın yeniden denenir */ }
}
