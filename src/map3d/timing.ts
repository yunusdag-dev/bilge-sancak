import type { FxEvent, FxKind } from '../types';

/** Savaş görüntüsünün anları (sn). Sesler de bunlara göre çalınır; üç boyut kitaplığını yüklemez. */
export const TRAVEL = 1.25; // birliğin yürüyüşü
export const FLIGHT = 0.5; // güllenin uçuşu
export const DROP = 0.4; // sancağın gökten inip saplanması
/** Birliğin yürüdüğü olaylar. Fetihte ordu zaten sur dibindedir; başkente son hücum yeniden yürünür. */
const MARCHES: FxKind[] = ['attack', 'defend', 'march', 'capital'];
export const marches = (fx: FxEvent) => MARCHES.includes(fx.kind) && !!fx.fromId && fx.fromId !== fx.regionId;
/** Yolda mı, yoksa ordugâhını çoktan kurmuş mu? */
export const walks = (fx: FxEvent) => marches(fx) && !fx.arrived;
/** Sancağın yere değdiği an; sancak dikilmeyen olayda -1. */
export const plantAt = (fx: FxEvent) => (fx.kind === 'capture' || fx.kind === 'capital' ? (marches(fx) ? TRAVEL : 0) + DROP : -1);

/** Soru penceresi açılmadan önce haritanın seyredildiği süre. */
export const INTRO: Partial<Record<FxKind, number>> = { attack: TRAVEL + 0.2, defend: TRAVEL + 0.2, breach: FLIGHT + 0.75 };
/** Görüntünün haritada kaldığı süre. */
export const LIFE: Partial<Record<FxKind, number>> = { capital: TRAVEL + 2.2, capture: 2.5, attack: TRAVEL + 0.7, defend: TRAVEL + 0.7, repel: 2, march: Infinity };
export const lifeOf = (kind: FxKind) => LIFE[kind] ?? 1.7;

/** Kamera ve hareketin ağırlığı. "Hareketi azalt" ayarı açık telefonda adım ve sarsıntı hiç yapılmaz. */
export const MOTION = {
  stepsPerSecond: 3.6, // askerin ve kameranın ortak adım hızı
  stepBobAmplitude: 5, // her adımda kameranın inip kalkması (piksel)
  conquerSlamForce: 1, // sancağın çarpma şiddeti: düşüş yüksekliği, sarsıntı ve kıvılcım
};
