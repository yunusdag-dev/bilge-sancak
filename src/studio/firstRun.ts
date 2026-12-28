/** Oyunun jeneriği telefonda bir kez gösterilir. Depolama kapalıysa hiç gösterilmez; yoksa her açılışta çıkardı. */
const KEY = 'bilge-sancak-jenerik';

export const trailerSeen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
export const markTrailerSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* depolama kapalı */ } };
