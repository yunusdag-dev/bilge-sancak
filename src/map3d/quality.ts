/**
 * Çizim kalitesi: en keskin hâlden başlanır. Telefon saniyede ~48 kareyi tutturamazsa görüntü bir basamak sadeleşir;
 * böylece güçlü telefon kaliteyi, zayıf telefon akıcılığı alır. Önce yalnız keskinlik düşer; o da yetmezse son basamakta
 * ışıma kapanır (üst üste en çok geçiş yapan efekt). Öteki efektler hiçbir basamakta kapanmaz.
 */
export const SHARPNESS = [1.5, 1.25, 1, 1];
/** Menüdeki masada görüntü katmanı ve arazi yoktur; daha keskin çizilebilir. */
export const MENU_SHARPNESS = [1.75, 1.4, 1.1];
const SLOW_MS = 21; // bundan uzun süren kare akıcı sayılmaz
const STUCK_MS = 72; // en sade basamakta bile böyleyse sahne durdurulur
const WINDOW_MS = 1500;
const FEWEST = 12;

export type Verdict = 'ok' | 'down' | 'stuck';

/** Kare aralıklarını biriktirir. Yalnız ara vermeden çizilen anlarda beslenmelidir. */
export class Pace {
  private gaps: number[] = [];
  private last = 0;
  private from = 0;
  private wait = 0;
  private slow = 0;

  /** Bu süre boyunca ölçülmez: açılışta gölgelendiriciler derlenir, basamak değişince tuval yeniden kurulur. */
  rest(now: number, ms: number) {
    this.wait = now + ms;
    this.pause();
  }
  /** Çizim ara verdi: sonraki kare öncekiyle kıyaslanmaz. */
  pause() {
    this.last = 0;
    this.from = 0;
    this.gaps = [];
  }
  /** [karar, kaç basamak inilsin] */
  frame(now: number, lowest: boolean): [Verdict, number] {
    if (now < this.wait) return ['ok', 0];
    if (!this.last) { this.last = this.from = now; return ['ok', 0]; }
    this.gaps.push(now - this.last);
    this.last = now;
    if (now - this.from < WINDOW_MS || this.gaps.length < FEWEST) return ['ok', 0];
    // Ortanca: tek tük takılma (çöp toplama, yeni model) kaliteyi düşürmez
    const mid = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1];
    this.pause();
    if (mid <= SLOW_MS) { this.slow = 0; return ['ok', 0]; }
    // Bir kez yavaşlamak geçici olabilir (açılışın artığı, arkada çalışan uygulama): netlik ancak üst üste ikincide düşer
    if (++this.slow < 2 && mid <= STUCK_MS) return ['ok', 0];
    this.slow = 0;
    if (lowest) return [mid > STUCK_MS ? 'stuck' : 'ok', 0];
    return ['down', mid > 100 ? 3 : mid > SLOW_MS * 2 ? 2 : 1];
  }
}

/** Haritanın bu açılıştaki basamağı: menüye dönüp gelince yeniden denenmez. */
let step = 0;
export const mapStep = () => step;
export const lowerMap = (by: number) => (step = Math.min(SHARPNESS.length - 1, step + by));

/** Gölge haritasının eni. Her fetihte ve kalede yeniden çizilir; büyüğü telefonda takılma yapar. */
export const SHADOW = 1024;
