/** Açılış filmi ve yükleniyor döngüsü her telefonda açılmalı: H.264 seviye 4.0'ı aşan film bazı telefonlarda hiç oynamaz. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['baykus', 'yukleniyor'])('%s: seviye 4.0 ya da altında ve hızlı açılır', (name) => {
  const film = readFileSync(`src/studio/${name}.mp4`);
  const avcC = film.indexOf('avcC');
  expect(avcC).toBeGreaterThan(0);
  expect(film[avcC + 7]).toBeLessThanOrEqual(40); // avcC: sürüm, profil, uyum, seviye
  expect(film.indexOf('moov')).toBeLessThan(film.indexOf('mdat')); // başlık önde: tamamı okunmadan başlar
});
