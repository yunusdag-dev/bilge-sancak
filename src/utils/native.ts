/**
 * Telefon katmanı: geri tuşu ve titreşim.
 * Tarayıcıda da güvenle çağrılır; orada geri tuşunun yerini Esc alır, titreşim yok sayılır.
 */
import { useEffect, useRef } from 'react';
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

/** Açık pencere yok: buradan geri tuşu oyundan çıkarır. */
export const atRoot = () => isNative && handlers.length === 0;

export function initNative() {
  if (isNative) {
    // Ana menüde geri: uygulama kapanmaz, arka plana iner.
    void App.addListener('backButton', () => { if (!goBack()) void App.minimizeApp(); });
  } else {
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') goBack(); });
  }
}

type Haptic = 'correct' | 'wrong' | 'warn' | 'heavy' | 'boom';

export function haptic(kind: Haptic) {
  if (!isNative) return;
  if (kind === 'boom') {
    // Patlama: sert vuruş, sönen iki artçı
    [ImpactStyle.Heavy, ImpactStyle.Medium, ImpactStyle.Light].forEach((style, i) => setTimeout(() => void Haptics.impact({ style }).catch(() => {}), i * 110));
    return;
  }
  const run =
    kind === 'heavy' ? Haptics.impact({ style: ImpactStyle.Heavy })
    : Haptics.notification({ type: kind === 'correct' ? NotificationType.Success : kind === 'wrong' ? NotificationType.Error : NotificationType.Warning });
  run.catch(() => {});
}
