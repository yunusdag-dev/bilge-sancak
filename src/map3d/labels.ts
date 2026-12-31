/**
 * Harita yazılarının yerleşimi. Yer darsa yazı gizlenmez: önce biraz kayar, sonra kısalır ("İstanbul & Edirne" → "İstanbul"), en son küçülür.
 * Ancak hiçbiri sığmazsa (bütün harita ekrandayken) önemsizi gizlenir.
 */
export interface Box { x: number; y: number; w: number; h: number }
/** `full`, `short`: yazının iki hâlinin eni. `h`: rozetle birlikte boyu. */
export interface Label { x: number; y: number; full: number; short: number; h: number }
/** [yana kayma (ene oranla), aşağı kayma (piksel), kısa mı, ölçek] */
export type Way = readonly [side: number, down: number, short: boolean, scale: number];

const SHIFTS = [[0, 0], [0, 9], [0, -9], [0.22, 5], [-0.22, 5], [0, 18], [0.42, 0], [-0.42, 0]] as const;
export const WAYS: Way[] = [
  ...SHIFTS.slice(0, 3).map(([a, b]): Way => [a, b, false, 1]),
  ...SHIFTS.map(([a, b]): Way => [a, b, true, 1]),
  ...SHIFTS.map(([a, b]): Way => [a, b, true, 0.86]),
  ...[...SHIFTS, [0, -18], [0, 27], [0.45, 14], [-0.45, 14]].map(([a, b]): Way => [a, b, true, 0.74]),
];

/** Kutu hazır olanların hiçbirine değmiyor mu? */
const free = (b: Box, placed: Box[], n: number) => {
  for (let j = 0; j < n; j++) {
    const o = placed[j];
    if (Math.abs(o.x - b.x) < (o.w + b.w) / 2 && b.y < o.y + o.h && o.y < b.y + b.h) return false;
  }
  return true;
};

/** Çevresi ne kadar kalabalık? Sıkışık yerin adı önce yerleşir; çevresi boş olan nasılsa yer bulur. */
export function crowding(at: { x: number; y: number }[]): number[] {
  return at.map((a) => at.reduce((sum, b) => sum + (a === b ? 0 : 1 / (400 + (a.x - b.x) ** 2 * 0.35 + (a.y - b.y) ** 2)), 0));
}

const trial: Box = { x: 0, y: 0, w: 0, h: 0 };
/** Yazıya yer bulur ve `placed[n]` içine yazar; bulduğu yolun sırasını, bulamazsa -1 döner. `last`: önceki yol; harita kayarken yazı zıplamasın diye önce o denenir. */
export function place(l: Label, last: number, placed: Box[], n: number): number {
  for (let k = last >= 0 ? -1 : 0; k < WAYS.length; k++) {
    const i = k < 0 ? last : k;
    const [side, down, short, scale] = WAYS[i];
    trial.w = (short ? l.short : l.full) * scale;
    trial.h = l.h * scale;
    trial.x = l.x + side * trial.w;
    trial.y = l.y + down;
    if (!free(trial, placed, n)) continue;
    Object.assign((placed[n] ??= { x: 0, y: 0, w: 0, h: 0 }), trial);
    return i;
  }
  return -1;
}
