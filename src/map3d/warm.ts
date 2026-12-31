/** Haritanın hesaplanan dokuları ve yerleşimi önceden, yükleniyor ekranında hazırlanır: harita ilk açılışta beklemez. */
import { crackTexture, noiseTexture } from './Blast';
import { nature } from './sites';
import { prepareScene } from './Scene';
import { groundTexture } from './ground';
import { loadGround } from './painted';
import { shoreTexture } from './Water';

const STEPS = [noiseTexture, shoreTexture, groundTexture, prepareScene, nature, crackTexture];

/** Parça parça çalışır; aralarda ekran yenilenir. `tick`: ne kadarı bitti (0-1). */
export async function warm(tick: (done: number) => void) {
  const art = loadGround();
  for (const [i, step] of STEPS.entries()) {
    step();
    tick((i + 1) / STEPS.length);
    await new Promise((r) => setTimeout(r, 30));
  }
  await art;
}
