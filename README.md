# ⚔️ Bilge Sancak / Mindcrest

Bilgi temelli, Orta Çağ temalı ve gerçek Avrupa–Anadolu coğrafyalı sıra tabanlı fetih oyunu.  
*A knowledge-based, medieval-themed turn-based conquest game set on a real Europe & Anatolia map.*

## Özellikler

- **Gerçekçi Avrupa & Anadolu Haritası:** Natural Earth 50m verisinden (`d3-geo` + `topojson-client` + `world-atlas`) üretilmiş 34 stratejik bölge (Avrupa ülkeleri + 5 tarihi Anadolu bölgesi), kıyı gölgeleri, antik enlem-boylam ızgarası ve pusula gülü.
- **4 Özgün Orta Çağ Sancağı:** Güneş Akıncıları (Bordo), Gök Muhafızları (Lacivert), Zümrüt Beyliği (Orman Yeşili), Altın Bozkır (Kehribar).
- **1v1 ve 1v2 Bot Modu:** Zorluk seviyesine göre (`easy` / `medium` / `hard`) hedef seçen, kale diken ve cevap hızı değişen yapay zeka.
- **Düello & 2 Aşamalı Kuşatma:** 12 saniyelik geri sayım, kategori/zorluk rozetleri (Kolay: 100 / Orta: 150 / Zor: 250 altın), hız bonusu, fetih serisi (streak) çarpanı, %50 Eleme jokeri ve kaleli bölgelerde önce kaleyi yıkma mekaniği.
- **Sinematik Orta Çağ Ses & Müzik Motoru:** Harici ses dosyası olmadan Web Audio API (`ConvolverNode` taş salon yankısı + `DynamicsCompressor`) ile üretilen saldırı/savunma/kılıç/çan sesleri ve 2 temalı prosedürel Orta Çağ arka plan müziği.
- **Otomatik Kayıt & Çift Dil:** Zustand `persist` ile `localStorage` üzerinden **Sefere Devam Et** desteği ve dinamik TR (`Bilge Sancak`) / EN (`Mindcrest`) dil değişimi.

## Teknoloji Yığını

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Animasyon & Efekt:** Framer Motion, `canvas-confetti`, Lucide Icons
- **Harita:** `d3-geo`, `topojson-client`, `world-atlas`
- **State:** Zustand (+ `persist` middleware)
- **Ses & Müzik:** Web Audio API (Reverb, Compressor, Prosedürel Orta Çağ Sentezleyici)

## Klasör Yapısı

```text
├── scripts/
│   ├── build-map.mjs        # Natural Earth 50m -> src/data/mapPaths.json üreticisi
│   └── gen-questions.mjs    # Örnek soru JSON üreticisi
└── src/
    ├── components/          # MainMenu, MapScreen, MapCanvas, DuelModal, TopBar, AudioSettings, EndScreen
    ├── data/
    │   ├── banners.ts       # 4 Orta Çağ sancağı
    │   ├── regions.ts       # 34 bölge ve komşuluk grafı
    │   ├── mapPaths.json    # Optimize edilmiş gerçek SVG kıyı yolları
    │   └── questions/       # 6 kategorilik modüler JSON soru paketi (300 soruluk mimari)
    ├── store/               # Zustand oyun & ses state'i (otomatik kayıt)
    ├── types/               # TypeScript tip tanımları
    └── utils/               # botAI, rules, sound, music, effects, i18n
```

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev
```

### Diğer Komutlar

```bash
npm run build        # TypeScript kontrolü + üretim derlemesi
npm run typecheck    # Yalnızca TypeScript kontrolü
npm run preview      # Üretim derlemesini önizleme
node scripts/build-map.mjs  # Harita SVG yollarını yeniden üretme
```

## 300 Soruluk Paket Mimarisi

`src/data/questions/` altında 6 kategori dosyası bulunur (`tarih.json`, `cografya.json`, `genel-kultur.json`, `bilim-teknoloji.json`, `futbol-spor.json`, `kultur-sanat.json`).  
Her kategori **50 soru** (20 `easy`, 20 `medium`, 10 `hard`) olacak şekilde genişletilebilir; `src/data/questions/index.ts` tüm dosyaları otomatik doğrular ve birleştirir.
