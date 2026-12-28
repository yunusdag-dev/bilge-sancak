/** Haritanın hesaplanan dokuları ve yerleşimi önceden, açılış filmi oynarken hazırlanır: harita ilk açılışta beklemez. */
import { crackTexture, noiseTexture } from './Blast';
import { heights, woods } from './layout';
import { prepareScene } from './Scene';
import { shoreTexture } from './Water';

const STEPS = [noiseTexture, shoreTexture, prepareScene, woods, heights, crackTexture];

/** Parça parça çalışır; aralarda film ve dokunuşlar işlenir. */
export async function warm() {
  for (const step of STEPS) {
    step();
    await new Promise((r) => setTimeout(r, 120));
  }
}
