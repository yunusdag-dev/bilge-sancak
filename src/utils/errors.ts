/**
 * Beklenmedik hataların kısa kaydı. Yalnızca bellekte durur, hiçbir yere gönderilmez;
 * hata ekranındaki düğmeyle oyuncu isterse kopyalar.
 */
const KEEP = 10;
const seen: { at: number; text: string; times: number }[] = [];

const describe = (e: unknown) => {
  if (!(e instanceof Error)) return String(e).slice(0, 300);
  const where = (e.stack ?? '').split('\n').filter((l) => l.includes(':')).slice(0, 4).map((l) => l.trim().replace(/https?:\/\/[^/]+\//g, '')).join('\n');
  return `${e.name}: ${e.message}`.slice(0, 300) + (where ? `\n${where}` : '');
};

export function noteError(e: unknown, now = Date.now()) {
  const text = describe(e);
  const same = seen.find((x) => x.text === text);
  if (same) { same.times++; same.at = now; return; }
  seen.push({ at: now, text, times: 1 });
  if (seen.length > KEEP) seen.shift();
}

/** Kopyalanacak metin: sürüm, telefon türü ve son hatalar. Ad, hesap ya da maç bilgisi içermez. */
export const errorReport = () => [
  `Bilge Sancak ${__APP_VERSION__}`,
  navigator.userAgent,
  ...seen.map((x) => `[${new Date(x.at).toISOString()}${x.times > 1 ? ` ×${x.times}` : ''}] ${x.text}`),
].join('\n');

/** Ekran dışında (zamanlayıcı, ağ, olay) kopan hatalar da kayda geçer; oyun sürer. */
export function watchErrors() {
  window.addEventListener('error', (e) => { if (e.error) noteError(e.error); });
  window.addEventListener('unhandledrejection', (e) => noteError(e.reason));
}
