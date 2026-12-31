/**
 * Telefon katmanı: geri tuşu ve titreşim.
 * Tarayıcıda da güvenle çağrılır; orada geri tuşunun yerini Esc alır, titreşim yok sayılır.
 */
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const isNative = Capacitor.isNativePlatform();
const handlers: (() => void)[] = [];

/** En son açılan katmanı kapatır; açık katman yoksa false döner. */
function goBack(): boolean {
  const top = handlers[handlers.length - 1];
  top?.();
  return !!top;
}

/** `active` olduğu sürece geri tuşunu bu bileşene verir. Son açılan pencere önce kapanır. */
export function useBack(active: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const h = () => latest.current();
    handlers.push(h);
    return () => { handlers.splice(handlers.indexOf(h), 1); };
  }, [active]);
}

let atRoot: (() => void) | null = null;
/** Açık pencere ve alt ekran yokken geri tuşunun işi. */
export function useRootBack(onBack: () => void) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    atRoot = () => latest.current();
    return () => { atRoot = null; };
  }, []);
}
/** Oyun gerçekten kapanır; bir sonraki açılış baştandır. */
export const exitGame = () => { if (isNative) void App.exitApp(); };

export function initNative() {
  if (isNative) {
    // Ana menüde geri: çıkmak isteyip istemediği sorulur
    void App.addListener('backButton', () => { if (goBack()) return; if (atRoot) atRoot(); else void App.minimizeApp(); });
  } else {
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') goBack(); });
  }
}

/** Titreşim tercihi: yalnızca bu cihazda, oyun kaydından ayrı. */
const HAPTIC_KEY = 'bilge-sancak-titresim';
export const canVibrate = isNative;
export const useHaptics = create<{ on: boolean }>()(() => ({ on: (() => { try { return localStorage.getItem(HAPTIC_KEY) !== 'off'; } catch { return true; } })() }));
export function setHaptics(on: boolean) {
  useHaptics.setState({ on });
  try { localStorage.setItem(HAPTIC_KEY, on ? 'on' : 'off'); } catch { /* depolama kapalı */ }
  if (on) haptic('heavy');
}

const [L, M, H] = [ImpactStyle.Light, ImpactStyle.Medium, ImpactStyle.Heavy];
/** Vuruşlar: [şiddet, kaçıncı milisaniye]. Haritadaki ve sesteki anlarla aynı tempoda. */
const BEATS = {
  pick: [[L, 0]],
  tick: [[M, 0]],
  heavy: [[H, 0]],
  march: [[M, 0], [L, 140], [H, 280]], // hücum davulu
  clash: [[M, 100], [L, 270], [H, 460]], // üç kılıç vuruşu
  build: [[M, 0], [M, 220], [H, 440]], // örs
  boom: [[H, 0], [H, 70], [M, 170], [L, 290], [L, 430]], // patlama ve sönen artçılar
} satisfies Record<string, [ImpactStyle, number][]>;
const NOTES = { correct: NotificationType.Success, wrong: NotificationType.Error, warn: NotificationType.Warning };

export function haptic(kind: keyof typeof BEATS | keyof typeof NOTES) {
  if (!isNative || !useHaptics.getState().on) return;
  if (kind in NOTES) return void Haptics.notification({ type: NOTES[kind as keyof typeof NOTES] }).catch(() => {});
  for (const [style, at] of BEATS[kind as keyof typeof BEATS]) setTimeout(() => void Haptics.impact({ style }).catch(() => {}), at);
}
