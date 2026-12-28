/** Haritanın hesaplanan dokuları ve yerleşimi önceden, açılış filmi oynarken hazırlanır: harita ilk açılışta beklemez. */
import { crackTexture, noiseTexture } from './Blast';
import { growWild } from './Models';
import { groves, heights } from './layout';
import { prepareScene } from './Scene';
import { groundTexture } from './ground';
import { shoreTexture } from './Water';

const STEPS = [noiseTexture, shoreTexture, groundTexture, prepareScene, groves, heights, growWild, crackTexture];

/** Parça parça çalışır; aralarda film ve dokunuşlar işlenir. */
export async function warm() {
  for (const step of STEPS) {
    step();
    await new Promise((r) => setTimeout(r, 120));
  }
}
