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
| `sfx/crowd`, `crowd2`, `crowd3` | [OpenGameArt, Crowd Shouting](https://opengameart.org/content/crowd-shoutingspeaking-ambience) (kesildi) | StarNinjas | CC0 |
| `sfx/stones1`–`3`, `catapult`, `steel1`–`3`, `plant` (sancağın saplanması), `cloth` (bez), `step1`, `step2` (yürüyüş) | [OpenGameArt, 80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx) (kesildi) | rubberduck | CC0 |
| `sfx/cagri-*.wav` (borazan, savaş davulu, çan, lavta, arp, doğru/yanlış, fetih ve zafer ezgileri) | `scripts/music/cagrilar.mjs` (bu oyun için yazıldı) | Bu proje | Beste dış varlık değil; çalgı sesleri aşağıdaki istisnada |
| `menu/salon*.webp` (ana ekran: komutanların masası) | Resmi Yunus DAĞ yapay zekâ aracıyla tasarladı; sancak sembolleri oyununkilerle değiştirildi, kıpırtı haritası ve yanları bu projede eklendi | Yunus DAĞ / bu proje | Projenin kendisi |
| `scripts/yukleniyor/baykus.webp`, `menu/yukleniyor.webp`, `src/studio/yukleniyor.mp4` (yükleniyor ekranı: masadaki baykuş) | Resmi Yunus DAĞ yapay zekâ aracıyla tasarladı; haritadaki yazılar silindi, piyonlar altı devletin yerine kondu, kıpırtısı bu projede kodla eklendi (`scripts/yukleniyor`) | Yunus DAĞ / bu proje | Projenin kendisi |
| Patlama, taş çatlaması ve kılıç sesi (`src/utils/synth.ts`) | Bu proje için kodla üretildi | Proje | Projenin kendisi |
| Diğer `sfx/*.wav` | [OpenGameArt, RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack) (16 bit 48 kHz'e çevrildi) | Kaynak sayfasında | CC0 |
| `music/*.mp3` (altı devletin müziği, menü ve düello müziği) | [ElevenLabs Music v2.5](https://elevenlabs.io/music-terms), yapay zekâ ile üretildi (29-30 Aralık 2026, Starter plan), `scripts/music/album.mjs` ile dilimlendi | Yunus DAĞ hesabı | ElevenLabs Music Terms (9 Ekim 2026): bağımsız oyunlarda ticari kullanım serbest. Oyun dışında kullanım için lisans verilmez; dosyalar bu depodan alınıp başka işte kullanılamaz |

Oyunun açılış jeneriği (`src/studio/baykus.mp4`, `baykus.webp`), sesiyle birlikte Yunus DAĞ tarafından sağlandı; sondaki logo ve yazılar (Cinzel, OFL) ile yavaş kapanan son dört saniye bu projede eklendi.

Arayüz dokuları (`public/ui/`: ahşap, parşömen, pirinç çerçeve, kâğıt, mühür, halka) bu projede hesapla üretildi: `scripts/ui/dokular.mjs`. Dışarıdan resim kullanılmadı.

Logo (taçlı baykuş; `public/logo.webp`, uygulama simgeleri, açılış filminin sonu ve `magaza/logo/`) 30 Aralık 2026'da Yunus DAĞ'ın ElevenLabs hesabında (Starter plan) GPT Image 2.5 ile, projenin kendi baykuş logosundan yola çıkılarak üretildi. ElevenLabs'in ücretli planı ticari kullanıma izin verir; OpenAI koşullarına göre çıktının sahibi kullanıcıdır. Boyları `magaza/logo/boyut.html` ile bu projede hazırlandı.

Düello sahnesinin askerleri ve meydanı (`public/duel/*.webp`) 29-30 Aralık 2026'da Yunus DAĞ'ın ElevenLabs hesabında (Starter plan) GPT Image 2.5 ile üretildi. Hareketler, kılıç izi ve kıvılcımlar oyunun kendi kodudur (`src/components/DuelScene.tsx`).

Haritanın boyalı zemini (`public/map/arazi.webp`, `public/map/deniz.webp`) 30 Aralık 2026'da Yunus DAĞ'ın ElevenLabs hesabında (Starter plan) GPT Image 2.5 ile, oyunun kendi kıyı çizgisinden çıkarılan kılavuz üzerine üretildi; kara ve deniz `scripts/harita-zemini/kur.mjs` ile ayrıldı. Kıyı, sınır, nehir, dalga ve sefer efektleri oyunun kendi kodudur.

Haritadaki saraylar, kaleler, askerler, köyler, şehirler, ağaçlar, dağlar ve gemiler (`public/map/resimler.webp`) 29-30 Aralık 2026'da aynı hesapta GPT Image 2.5 ile üretildi; `scripts/harita-resimleri/kur.mjs` hepsini tek dosyada toplar. Dikilen sancaklar ile düello, menü ve maç sonundaki kumaş sancaklar (`public/duel/bez-*`, `public/duel/gonder-*`, `public/flags/*-bez.webp`) projenin kendi bayrak çizimlerinden `scripts/sancaklar` ile üretilir; dış varlık yoktur. Çizim, hareket ve gölge oyunun kendi kodudur (`src/map3d/Cards.tsx`, `Pawn.tsx`). `models/harita.glb` ve `models/piyonlar.glb` yalnızca bu resim açılamazsa kullanılan yedektir.

Çevrimiçi maçtaki baykuş ifadeleri (`public/sozler/baykus.webp`) 30 Aralık 2026'da aynı hesapta GPT Image 2.5 ile üretildi.

## İstisnalar

| Varlık | Kaynak | Yazar | Lisans | Neden kabul edildi |
|---|---|---|---|---|
| Oyun müziği (`music/*.mp3`) | [ElevenLabs Music](https://elevenlabs.io/music-terms) | Yunus DAĞ hesabıyla üretildi | ElevenLabs Music Terms | Proje sahibinin isteği; bağımsız oyunda ticari kullanım serbest |
| `sfx/cagri-*` ezgilerindeki çalgı sesleri | [GeneralUser GS 2.0.3](https://github.com/mrbumpy409/GeneralUser-GS) | S. Christian Collins | Kendi lisansı | Müzik üretiminde özel ve ticari kullanım serbest; ses bankasının kendisi oyunla dağıtılmıyor |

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
