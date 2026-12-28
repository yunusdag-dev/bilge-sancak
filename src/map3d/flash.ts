/** Şimşek: iki hızlı parıltı, ardından uzun karanlık. Göz yormasın diye hafif ve seyrek. */
export function flash(clock: number): number {
  const at = (clock + 4) % 9.5; // harita açılırken çakmasın
  return at < 0.09 ? 0.5 * (1 - at / 0.09) : at > 0.17 && at < 0.62 ? 0.8 * (1 - (at - 0.17) / 0.45) ** 2 : 0;
}
