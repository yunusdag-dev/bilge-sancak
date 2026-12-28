# Dış varlıklar ve lisansları

Oyunda kullanılan, başkasının hazırladığı her dosya burada durur. Yeni bir model, ses veya görsel eklenmeden önce bu listeye yazılır.
Kabul edilen lisanslar: CC0, kamu malı, MIT, CC BY. Bunların dışındakiler "İstisnalar" bölümünde gerekçesiyle durur.

## 3D

| Varlık | Kaynak | Yazar | Lisans |
|---|---|---|---|
| Harita, dokular, yedek basit binalar | `src/map3d` (kodla üretilir) | Bu proje | Dış varlık değil |
| Kale, kule, ev, kilise, pazar, değirmen, yıkıntı, çadır, mancınık kulesi, ağaç, dağ, kaya (`public/models/harita.glb`) | [KayKit Medieval Hexagon Pack 1.0](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0) (sürüm `84fa4e9`), `scripts/modeller.mjs` ile küçültüldü ve renklendirildi | Kay Lousberg | CC0 |
| Altı devletin askeri: gövde, zırh, silah ve hareketler (`public/models/piyonlar.glb`) | [KayKit Adventurers Character Pack 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) (sürüm `672074b`), `scripts/piyonlar.mjs` ile küçültüldü, renklendirildi ve birleştirildi | Kay Lousberg | CC0 |
| Börk, kavuk, sarık, tüylü şapka, kürk kalpak, kılıç, mızrak ve balta eklemeleri | `scripts/piyonlar.mjs` (kodla üretilir) | Bu proje | Dış varlık değil |
| Cami, yedek basit asker, sancaklar, gemi | `src/map3d` (kodla üretilir) | Bu proje | Dış varlık değil |
| Tema süsleri: masa, mum, parşömen, pusula, bulut, dalga, yelkenli, meşale | `src/map3d/Decor.tsx` (kodla üretilir) | Bu proje | Dış varlık değil |

## Harita verisi

| Varlık | Kaynak | Lisans |
|---|---|---|
| İl sınırları, göller, nehirler | [Natural Earth](https://www.naturalearthdata.com) | Kamu malı |

## Görseller (`public/flags`)

| Varlık | Kaynak | Yazar | Lisans |
|---|---|---|---|
| Osmanlı | Wikimedia Commons, "Sultan Selim I Tugra.svg" | Commons sayfasında | Kamu malı |
| Memlük | Wikimedia Commons, "Mamluk banner removed from Damascus Citadel 1517 reconstruction.svg" | Commons sayfasında | CC0 |
| Safevî | Wikimedia Commons, "Safavid Flag.svg" | Commons sayfasında | Kamu malı |
| Habsburg | Wikimedia Commons, "Flag of Cross of Burgundy.svg" | Commons sayfasında | Kamu malı |
| Rus | Wikimedia Commons, "Flag of Oryol ship (variant).svg" | Commons sayfasında | Kamu malı |
| Fransa (zambak) | [game-icons.net](https://game-icons.net) | Lorc | CC BY 3.0 (renklendirildi) |

## Sesler (`public/audio`)

| Varlık | Kaynak | Yazar | Lisans |
|---|---|---|---|
| `sfx/wall-break.wav` | [OpenGameArt, Cannon hit wall](https://opengameart.org/content/cannon-hit-wall) (kesildi) | Thimras | CC0 |
| `sfx/crowd.wav` | [OpenGameArt, Crowd Shouting](https://opengameart.org/content/crowd-shoutingspeaking-ambience) (kesildi) | StarNinjas | CC0 |
| `sfx/stones1`, `stones2`, `catapult`, `steel1`, `steel2`, `plant` (sancağın saplanması), `cloth` (bez), `step1`, `step2` (yürüyüş) | [OpenGameArt, 80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) (kesildi) | rubberduck | CC0 |
| Borazan, savaş davulu, kale çanı, lavta, doğru/yanlış ezgileri | `src/utils/sound.ts` (kodla üretilir) | Bu proje | Dış varlık değil |
| Diğer `sfx/*.wav` | [OpenGameArt, RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack) | Kaynak sayfasında | CC0 |
| `music/*.mp3` | `scripts/music` (bu oyun için bestelendi; `folya` anonim La Folia teması) | Bu proje | Beste dış varlık değil |

Yolgezer açılış filmi (`src/studio/yolgezer.mp4`, `yolgezer.webp`) kodla çizildi, melodisi bu projeye ait. Seste yukarıdaki CC0 efektlerden `sword-unsheathe`, `metal-ringing`, `wall-break`, `stones1`, `stones2` ve aşağıdaki GeneralUser GS çalgıları, yazıda Cinzel (OFL) kullanıldı.

Oyunun ilk açılış jeneriği (`src/studio/baykus.mp4`, `baykus.webp`) da kodla çizildi, melodisi bu projeye ait. Görüntüde yukarıdaki asker, kale ve bayrak varlıkları ile oyunun logosu; seste yukarıdaki CC0 efektlerden `crowd`, `chainmail1`, `steel1`, `steel2`, `metal-ringing`, aşağıdaki GeneralUser GS çalgıları ve kodla üretilen baykuş, rüzgâr, ok ve nara sesleri; yazıda Cinzel (OFL) kullanıldı.

## İstisnalar

| Varlık | Kaynak | Yazar | Lisans | Neden kabul edildi |
|---|---|---|---|---|
| Müzikteki çalgı sesleri | [GeneralUser GS 2.0.3](https://github.com/mrbumpy409/GeneralUser-GS) | S. Christian Collins | Kendi lisansı | Müzik üretiminde özel ve ticari kullanım serbest; ses bankasının kendisi oyunla dağıtılmıyor |

## Yazılım paketleri (3D)

| Paket | Sürüm | Lisans |
|---|---|---|
| three | 0.187.0 | MIT |
| @react-three/fiber | 9.8.2 | MIT |
| @react-three/drei | 10.7.9 | MIT |
| @react-three/postprocessing | 3.2.2 | MIT |
| postprocessing | 6.39.6 | Zlib |

## Yazılım paketleri (davet ve sunucu testleri)

| Paket | Sürüm | Lisans |
|---|---|---|
| @capacitor/share | 9.0.3 | MIT |
| @electric-sql/pglite (yalnız test) | 0.6.4 | Apache-2.0 |
