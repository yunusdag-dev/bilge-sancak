/**
 * Ekran yönü tercihi: dik, yan ya da telefonun kendi döndürme ayarı. Oyun kaydından ayrı, yalnızca bu cihazda.
 * Yönü Android tarafı çevirir (ScreenDirectionPlugin); tarayıcıda ayar gösterilmez, pencere zaten istenen boyuttadır.
 */
import { create } from 'zustand';
import { Capacitor, registerPlugin } from '@capacitor/core';

export type Direction = 'portrait' | 'landscape' | 'auto';
const KEY = 'bilge-sancak-yon';
const Native = registerPlugin<{ set(o: { direction: Direction }): Promise<void> }>('ScreenDirection');

export const canTurn = Capacitor.getPlatform() === 'android';
export const parseDirection = (raw: string | null): Direction => (raw === 'landscape' || raw === 'auto' ? raw : 'portrait');

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const useDirection = create<{ direction: Direction }>()(() => ({ direction: parseDirection(read()) }));

const apply = (direction: Direction) => { if (canTurn) Native.set({ direction }).catch(() => {}); };
/** Açılışta telefondaki kopyayı oyunun ayarına eşitler (örneğin veriler silindiyse yeniden dik). */
export const initDirection = () => apply(useDirection.getState().direction);

export function setDirection(direction: Direction) {
  useDirection.setState({ direction });
  try { localStorage.setItem(KEY, direction); } catch { /* depolama kapalı */ }
  apply(direction);
}
