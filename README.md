# ⚔️ Bilge Sancak / Mindcrest

Bilgi temelli, Orta Çağ temalı ve gerçek Avrupa, Türkiye ve Orta Doğu coğrafyalı sıra tabanlı fetih oyunu.  
*A knowledge-based, medieval-themed turn-based conquest game set on a real map of Europe, Türkiye and the Middle East.*

## Özellikler

- **Gerçek Harita:** Natural Earth 10m il sınırlarından üretilmiş, 18 diyara ayrılan 81 bölge. İngiltere'den Ural'a, Norveç'ten Yemen ve Sudan'a uzanır.
- **Diyar Bonusları:** Bir diyarın tamamını alan oyuncu her tur altın, hediye joker, ucuz kale ya da ek süre kazanır. Dokuz büyük şehir tek başına ek gelir verir.
- **4 Özgün Orta Çağ Sancağı:** Güneş Akıncıları (Bordo), Gök Muhafızları (Lacivert), Zümrüt Beyliği (Orman Yeşili), Altın Bozkır (Kehribar).
- **1v1, 1v2 ve 1v3 Bot Modu:** 15, 30 veya 50 turluk seferler. Botlar zorluk seviyesine göre hedef seçer, kale diker ve diyar tamamlamaya çalışır.
- **Düello ve Kuşatma:** Kaleli bölgede ilk doğru cevap kaleyi yıkar, hemen ardından gelen ikinci soru bölgeyi kazandırır. Hız bonusu ve seri çarpanı vardır.
- **5 Joker ve Pazar:** %50 Eleme, Kum Saati, Soru Değiştir, Çift Altın ve Mancınık. Divan ekranından altınla alınır.
- **Çok Oyunculu Altyapı (deneme):** Oda kurma, kodla katılma, sancak seçme ve hazır olma. Şimdilik aynı tarayıcının sekmeleri arasında çalışır, maç başlatma henüz kapalıdır.
- **Ses ve Müzik:** Kayıtlı Orta Çağ müzikleri ve ses efektleri (Howler).
- **Otomatik Kayıt & Çift Dil:** Zustand `persist` ile `localStorage` üzerinden **Sefere Devam Et** desteği ve dinamik TR (`Bilge Sancak`) / EN (`Mindcrest`) dil değişimi.

## Teknoloji Yığını

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Animasyon & Efekt:** Framer Motion, `canvas-confetti`, Lucide Icons
- **Harita:** `d3-geo`, `topojson-client`, `topojson-server`, `topojson-simplify`, `polylabel` (yalnızca üretim betiğinde)
- **State:** Zustand (+ `persist` middleware)
- **Ses & Müzik:** Howler
- **Test:** Vitest

## Klasör Yapısı

```text
├── scripts/
│   ├── map-regions.mjs      # 81 bölgenin hangi illerden oluştuğu ve deniz geçişleri
│   ├── build-map.mjs        # Natural Earth 10m -> src/data/mapPaths.json üreticisi
│   └── gen-questions.mjs    # Örnek soru JSON üreticisi
└── src/
    ├── components/          # MainMenu, Lobby, MapScreen, MapCanvas, DuelModal, Council, TopBar, EndScreen...
    ├── data/
    │   ├── banners.ts       # 4 Orta Çağ sancağı
    │   ├── realms.ts        # 18 diyar, bonusları ve büyük şehirler
    │   ├── regions.ts       # Bölgeler ve komşuluk grafı (haritadan okunur)
    │   ├── mapPaths.json    # Üretilmiş SVG yolları ve komşuluklar
    │   └── questions/       # 6 kategorilik modüler JSON soru paketi (şu an 60 soru, hedef 300)
    ├── multiplayer/         # protocol (mesajlar), transport (taşıyıcı), room (oda yönetimi)
    ├── store/               # Zustand oyun ve ses durumu (otomatik kayıt)
    ├── types/               # TypeScript tip tanımları
    └── utils/               # engine (tüm oyun kuralları), rules (sayılar), botAI, sound, music, i18n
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
npm test             # Kural, harita ve oda testleri
npm run preview      # Üretim derlemesini önizleme
node scripts/build-map.mjs  # Harita SVG yollarını yeniden üretme
```

## Android

Oyun Capacitor 9 ile Android uygulamasına paketlenir (`com.bilgesancak.app`, Android 8.0 ve üstü). Gerekenler: Node 24+, Android Studio 2026.1.4+ ve Android SDK 37. Proje yolu Türkçe karakter içermemelidir.

```bash
npm run android:apk   # APK üretir: android/app/build/outputs/apk/debug/app-debug.apk
npm run android       # Derler, bağlı telefona kurar ve açar
npm run dev -- --port 5199   # 1. terminal: canlı yenileme sunucusu
npm run android:live         # 2. terminal: telefonda canlı yenileme (USB ile bağlıyken)
```

Geri tuşu ve titreşim `src/utils/native.ts` içindedir. Tarayıcıda geri tuşunun yerini Esc alır.

## Çok Oyunculuyu Çevrimiçi Yapmak

`src/multiplayer/transport.ts` içindeki `Transport` arayüzünün Supabase Realtime sürümü yazılıp `createTransport` içinden döndürülür. Oda kodu değişmez. Ardından `protocol.ts` içinde hazır bekleyen `GameAction` hamleleri ev sahibinin oyun motoruna bağlanır.

## 300 Soruluk Paket Mimarisi

`src/data/questions/` altında 6 kategori dosyası bulunur (`tarih.json`, `cografya.json`, `genel-kultur.json`, `bilim-teknoloji.json`, `futbol-spor.json`, `kultur-sanat.json`).  
Şu an her pakette örnek sorular var, toplam **60 soru**. Her kategori **50 soru** (20 `easy`, 20 `medium`, 10 `hard`) olacak şekilde genişletilebilir; `src/data/questions/index.ts` tüm dosyaları otomatik doğrular ve birleştirir.
