/**
 * Sorunun bu telefonda açıldığı an, duvar saatiyle (ms). Kayda yazılır: oyuncu uygulamadan çıksa da,
 * uygulama kapanıp yeniden açılsa da süre işlemeye devam eder ve kaldığı yerden değil, geçen süreyle gösterilir.
 */
const SAVED = 'bilge-sancak-sure';
const KEEP = 6; // kenara alınan maçın sorusu da saklansın

type Marks = [key: string, at: number][];
let marks: Marks | null = null;

const read = (): Marks => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SAVED) ?? '[]');
    return Array.isArray(raw) ? raw.filter((m): m is Marks[number] => Array.isArray(m) && typeof m[0] === 'string' && Number.isFinite(m[1])) : [];
  } catch { return []; }
};

/** Bu işin süresi ne zaman başladı? İlk soruluşunda şimdi başlar. */
export function startedAt(key: string, now = Date.now()): number {
  marks ??= read();
  const old = marks.find((m) => m[0] === key);
  if (old && old[1] <= now) return old[1]; // telefonun saati geri alındıysa süre baştan başlar
  marks = [...marks.filter((m) => m[0] !== key), [key, now] as Marks[number]].slice(-KEEP);
  try { localStorage.setItem(SAVED, JSON.stringify(marks)); } catch { /* yer yok: süre yalnızca bu açılışta doğru işler */ }
  return now;
}
/** Yalnızca testler: uygulama kapanıp açılmış gibi kayıttan yeniden okur. */
export const reopenClock = () => { marks = null; };
