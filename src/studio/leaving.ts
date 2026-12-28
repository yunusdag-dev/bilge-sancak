/**
 * Uygulama arkaya geçerken: oyuncu oyundan mı çıkıyor? Çıkıyorsa dönüşte açılış filmleri yeniden oynar.
 * Android oyunu hemen kapatmaz, arkada bekletir; bu yüzden "yeniden girmek" çoğu zaman yeni bir açılış değildir.
 * Maçta, maç sonu reklamında ya da açık bir pencerede (hesap girişi gibi) film araya girmez.
 */
export const leavesGame = (s: { atRoot: boolean; screen: string; inMatch: boolean; informed: boolean }) =>
  s.atRoot && s.screen === 'menu' && !s.inMatch && s.informed;
