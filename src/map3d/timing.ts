import type { FxKind } from '../types';

/** Savaş görüntüsünün anları (sn). Sesler de bunlara göre çalınır; üç boyut kitaplığını yüklemez. */
export const TRAVEL = 0.8; // birliğin yürüyüşü
export const FLIGHT = 0.5; // güllenin uçuşu
/** Soru penceresi açılmadan önce haritanın seyredildiği süre. */
export const INTRO: Partial<Record<FxKind, number>> = { attack: TRAVEL + 0.15, defend: TRAVEL + 0.15, breach: FLIGHT + 0.75 };
