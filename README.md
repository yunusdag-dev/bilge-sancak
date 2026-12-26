# ⚔️ Bilge Sancak / Mindcrest

Bilgi temelli, Orta Çağ temalı ve gerçek Avrupa, Türkiye ve Orta Doğu coğrafyalı sıra tabanlı fetih oyunu.  
*A knowledge-based, medieval-themed turn-based conquest game set on a real map of Europe, Türkiye and the Middle East.*

## Özellikler

- **Gerçek Harita:** Natural Earth 10m il sınırlarından üretilmiş, 18 diyara ayrılan 81 bölge. İngiltere'den Ural'a, Norveç'ten Yemen ve Sudan'a uzanır.
- **Diyar Bonusları:** Bir diyarın tamamını alan oyuncu her tur altın, hediye joker, ucuz kale ya da ek süre kazanır. Dokuz büyük şehir tek başına ek gelir verir.
- **6 Tarihî Devlet:** Osmanlılar, Memlükler, Safevîler, Habsburglar, Fransa Krallığı ve Rus Çarlığı. Her birinin sancağı, müziği, uzmanlık kategorisi, özel üstünlüğü ve tarihî başkenti vardır. Sayılar `src/data/banners.ts` içindedir.
- **2-6 Kişilik Bot Modu (1v1'den 1v5'e):** 15, 30 veya 50 turluk seferler. Botlar zorluk seviyesine göre hedef seçer, kale diker ve diyar tamamlamaya çalışır.
- **Düello ve Kuşatma:** Kaleli bölgede ilk doğru cevap kaleyi yıkar, hemen ardından gelen ikinci soru bölgeyi kazandırır. Hız bonusu ve seri çarpanı vardır.
- **5 Joker ve Pazar:** %50 Eleme, Kum Saati, Soru Değiştir, Çift Altın ve Mancınık. Divan ekranından altınla alınır.
- **Çok Oyunculu Altyapı (deneme):** Oda kurma, kodla katılma, sancak seçme ve hazır olma. Şimdilik aynı tarayıcının sekmeleri arasında çalışır, maç başlatma henüz kapalıdır.
- **Özgün Müzikler:** Oyun için bestelenmiş altı parça, her devlete bir tane: Mehter Yürüyüşü, Çöl Süvarileri, İsfahan Bahçeleri, Habsburg Folyası, Kral Alayı ve Rus Bozkırı.
- **Üye Girişi (kurulum bekliyor):** Google ve Apple ile giriş kodu hazır, sunucu anahtarları girilince açılır. Adımlar: [docs/GIRIS-KURULUMU.md](docs/GIRIS-KURULUMU.md).
- **Otomatik Kayıt & Çift Dil:** Zustand `persist` ile `localStorage` üzerinden **Sefere Devam Et** desteği ve dinamik TR (`Bilge Sancak`) / EN (`Mindcrest`) dil değişimi.

## Teknoloji Yığını

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Animasyon & Efekt:** Framer Motion, `canvas-confetti`, Lucide Icons
- **Harita:** `d3-geo`, `topojson-client`, `topojson-server`, `topojson-simplify`, `polylabel` (yalnızca üretim betiğinde)
- **State:** Zustand (+ `persist` middleware)
- **Ses & Müzik:** Howler
- **Test:** Vitest

**Sembol kaynakları:** Zambak: Lorc, [game-icons.net](https://game-icons.net) (CC BY 3.0). Kartal ve aslan: [flag-icons](https://github.com/lipis/flag-icons) (MIT), uyarlandı. Zülfikar, Memlük kadehi ve Burgonya haçı bu oyun için çizildi.

## Klasör Yapısı

```text
├── scripts/
│   ├── map-regions.mjs      # 81 bölgenin hangi illerden oluştuğu ve deniz geçişleri
│   ├── build-map.mjs        # Natural Earth 10m -> src/data/mapPaths.json üreticisi
│   └── gen-questions.mjs    # Örnek soru JSON üreticisi
└── src/
    ├── components/          # MainMenu, Lobby, MapScreen, MapCanvas, DuelModal, Council, TopBar, EndScreen...
    ├── data/
    │   ├── banners.ts       # 6 devlet: sancak, bonus, başkent, müzik
    │   ├── emblems.json     # Sancak sembolleri (SVG)
    │   ├── realms.ts        # 18 diyar, bonusları ve büyük şehirler
    │   ├── regions.ts       # Bölgeler ve komşuluk grafı (haritadan okunur)
    │   ├── mapPaths.json    # Üretilmiş SVG yolları ve komşuluklar
    │   └── questions/       # 6 kategorilik modüler JSON soru paketi (432 soru)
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

## Soru Paketi Eklemek

```bash
node scripts/import-questions.mjs sorular.json         # yalnızca denetler ve raporlar
node scripts/import-questions.mjs sorular.json --yaz   # oyuna ekler
```

## Çok Oyunculuyu Çevrimiçi Yapmak

`src/multiplayer/transport.ts` içindeki `Transport` arayüzünün Supabase Realtime sürümü yazılıp `createTransport` içinden döndürülür. Oda kodu değişmez. Ardından `protocol.ts` içinde hazır bekleyen `GameAction` hamleleri ev sahibinin oyun motoruna bağlanır.

## Sorular

`src/data/questions/` altında 6 kategoride toplam **432 soru** bulunur (`tarih.json`, `cografya.json`, `genel-kultur.json`, `bilim-teknoloji.json`, `futbol-spor.json`, `kultur-sanat.json`). `src/data/questions/index.ts` açılışta hepsini doğrular ve birleştirir.
