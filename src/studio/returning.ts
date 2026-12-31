/**
 * Oyuna dönüş. Açılış filmi yalnız gerçek açılışta oynar; başka uygulamaya bakıp dönen oyuncu bıraktığı yerdedir.
 * Android belleği boşaltmak için arkadaki oyunu kendisi kapatmışsa sayfa baştan yüklenir: film yine atlanır, süren maç açılır.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useGame } from '../store/useGame';
import { useNet } from '../multiplayer/net';

type Place = 'match' | 'online' | 'menu';
const KEY = 'bilge-sancak-yer';
const Native = registerPlugin<{ restored(): Promise<{ restored: boolean }> }>('ScreenDirection');

export const placeOf = (s: { screen: string; playing: boolean; online: boolean }): Place => (s.online ? 'online' : s.screen === 'game' && s.playing ? 'match' : 'menu');

/** Oyun arkaya geçerken oyuncunun yeri not edilir. */
export function markPlace() {
  const { screen, game } = useGame.getState();
  const net = useNet.getState().match;
  try { localStorage.setItem(KEY, placeOf({ screen, playing: !!game && game.phase !== 'ended', online: !!net && net.game.phase !== 'ended' })); } catch { /* depolama kapalı */ }
}

/** Oyunu telefon mu kapatmıştı? Cevap gecikirse normal açılış yapılır. */
export async function wasRestored(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return false;
  const late = new Promise<boolean>((done) => { setTimeout(() => done(false), 700); });
  return Promise.race([Native.restored().then((r) => r.restored, () => false), late]);
}

/** Oyuncuyu bıraktığı maça götürür. */
export function goBackThere() {
  let place: string | null = null;
  try { place = localStorage.getItem(KEY); } catch { /* depolama kapalı */ }
  if (place === 'match') useGame.getState().resumeGame();
  else if (place === 'online') { useGame.getState().openLobby(); void useNet.getState().resume(); }
}
