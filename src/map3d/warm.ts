/** Haritanın hesaplanan dokuları ve yerleşimi önceden, yükleniyor ekranında hazırlanır: harita ilk açılışta beklemez. */
import { crackTexture, noiseTexture } from './Blast';
import { growWild } from './Models';
import { groves, heights } from './layout';
import { prepareScene } from './Scene';
import { groundTexture } from './ground';
import { shoreTexture } from './Water';

const STEPS = [noiseTexture, shoreTexture, groundTexture, prepareScene, groves, heights, growWild, crackTexture];

/** Parça parça çalışır; aralarda ekran yenilenir. `tick`: ne kadarı bitti (0-1). */
export async function warm(tick: (done: number) => void) {
  for (const [i, step] of STEPS.entries()) {
    step();
    tick((i + 1) / STEPS.length);
    await new Promise((r) => setTimeout(r, 30));
  }
}
