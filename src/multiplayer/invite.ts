/** Oda daveti: telefonun paylaş menüsü ve davet bağlantısıyla gelen oyuncu. */
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import type { Lang } from '../types';
import { useGame } from '../store/useGame';
import { t } from '../utils/i18n';
import { useNet } from './net';

/** Davet sayfası (docs/katil). Boşsa davet yalnızca oda kodunu taşır; kod her durumda metindedir. */
const PAGE = (import.meta.env.VITE_INVITE_URL as string | undefined) || '';
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

/** Davet bağlantısındaki oda kodu: com.bilgesancak.app://katil?k=KOD ya da davet sayfasının adresi. Başka adresler yok sayılır. */
export function inviteCode(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  const ours = (u.protocol === 'com.bilgesancak.app:' && u.host === 'katil') || /\/katil\/?$/.test(u.pathname);
  const code = (u.searchParams.get('k') ?? '').toUpperCase();
  return ours && CODE.test(code) ? code : null;
}

export const inviteText = (lang: Lang, code: string) => t(lang, 'inviteText', { c: code });

export async function sendInvite(lang: Lang, code: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const text = inviteText(lang, code);
  const url = PAGE ? `${PAGE}?k=${code}` : undefined;
  try {
    if ((await Share.canShare()).value) {
      await Share.share({ title: t(lang, 'title'), text, ...(url ? { url } : {}), dialogTitle: t(lang, 'invite') });
      return 'shared';
    }
  } catch (e) {
    // Oyuncu paylaşım penceresini kapattıysa bu bir hata değildir
    if (/cancel|abort/i.test(String((e as Error)?.message ?? e)) || (e as Error)?.name === 'AbortError') return 'cancelled';
  }
  try {
    await navigator.clipboard.writeText(url ? `${text}\n${url}` : text);
    return 'copied';
  } catch { return 'failed'; }
}

/** Davetle gelen, henüz kullanılmamış oda kodu. */
export const useInvite = create<{ code: string | null }>()(() => ({ code: null }));

function arrive(url: string | undefined) {
  const code = url ? inviteCode(url) : null;
  if (!code || useNet.getState().match || useNet.getState().room?.code === code) return;
  if (useNet.getState().room) useNet.getState().leave(); // başka bir odada bekliyordu
  useInvite.setState({ code });
  useGame.getState().openLobby();
}

export function initInvites() {
  if (!Capacitor.isNativePlatform()) return arrive(location.href);
  void App.addListener('appUrlOpen', ({ url }) => arrive(url));
  void App.getLaunchUrl().then((r) => arrive(r?.url)).catch(() => {});
}

// Oyuncunun adı ve sancağı bir sonraki odada hazır gelsin; yalnızca bu telefonda durur
const ME = 'bilge-sancak-oyuncu';
export interface Me { name: string; banner: string }
export function readMe(): Me | null {
  try {
    const v = JSON.parse(localStorage.getItem(ME) ?? 'null') as Partial<Me> | null;
    return v && typeof v.name === 'string' && typeof v.banner === 'string' ? { name: v.name.slice(0, 16), banner: v.banner } : null;
  } catch { return null; }
}
export const saveMe = (me: Me) => { try { localStorage.setItem(ME, JSON.stringify(me)); } catch { /* depolama kapalı */ } };
