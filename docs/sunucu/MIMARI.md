# Bilge Sancak: veri, kayıt ve sunucu mimarisi

Durum: **onaylandı; ilk üç adım kodda (0.6.0).** Supabase projesi kuruldu; arkadaş maçı gerçek sunucuda iki tarayıcı penceresiyle sınandı. Fiyatlar ve limitler 26 Aralık 2026'da kontrol edildi.

## 1. Özet

1. Bota karşı oyun tamamen telefonda çalışır; sunucuya hiç istek gitmez.
2. Sorular uygulamanın içindedir. Yenileri günde en fazla bir kez, ücretsiz statik adresten iner.
3. Sunucu yalnızca çok oyunculu maçta ve sıralama ekranında devreye girer. O maçta da harita sunucuya gitmez: iki telefon aynı oyunu aynı başlangıç sayısıyla (seed) oynatır, aradan yalnızca hamleler geçer.
4. Supabase'e özgü kod tek klasörde durur; ileride yerine kendi sunucumuz konur.

## 2. Bugünkü durum

| Konu | Şu an | Yapılacak |
|---|---|---|
| Bot maçı | Tamamen telefonda | Aynı kalır |
| Kayıt | `localStorage`, her hamlede; ölçülen boyut 8-10 KB | Aynı kalır; arkadaş maçı ayrı kayda yazılır |
| Sorular | 432 soru gömülü; sıkıştırılmış 36 KB | Uzaktan güncelleme eklenir |
| Oda | Lobi var, yalnızca aynı tarayıcının sekmelerinde çalışır; kod 5 haneli | Gerçek ağ, 6 haneli kod |
| Maç | Motor tek insan varsayar (`p0` insan, kalanlar bot) | Birden çok insan desteği |
| Rastgelelik | Motorda ve botlarda `Math.random` | Seed'li üreteç; **ortak oyunun ön şartı** |
| Giriş | Supabase'e hazır, anahtar yok | Arayüz arkasına taşınır |

**Bulunan sorun:** Giriş kodu Supabase'in varsayılan ayarını kullanıyor. Anahtarlar eklenince, üye bot maçı oynarken bile oturum arka planda yenilenir. "Bot maçında sıfır istek" kuralı için `autoRefreshToken: false` yapılacak; oturum yalnızca çevrimiçi bir iş istenince yenilenecek.

## 3. Veri nerede durur?

```mermaid
flowchart LR
  subgraph Telefon
    M[Oyun motoru] --> K[(Yerel kayıt)]
    G[Gömülü sorular] --> M
    O[(İnen soru paketi)] --> M
  end
  C[Statik CDN<br/>version.json + paket] -- günde en fazla 1 --> O
  Telefon -- yalnız arkadaş maçı --> R((Realtime<br/>hamleler, RAM))
  Telefon -- oda aç/katıl/bitir, elle yedek --> P[(PostgreSQL)]
```

| Veri | Telefon | CDN | PostgreSQL | Realtime (RAM) |
|---|:-:|:-:|:-:|:-:|
| Bot maçı, harita, kaleler, tur | ✔ | | | |
| Dil, ses, yerel istatistik | ✔ | | | |
| Sorular | ✔ (gömülü + inen) | ✔ | | |
| Bulut yedeği (yalnız üyeler) | ✔ | | ✔ tek satır, ≤ 8 KB | |
| Görünen ad, sancak, galibiyet | ✔ | | ✔ | |
| Oda kodu, koltuklar, seed | ✔ | | ✔ en çok 4 saat | |
| Hamleler ve cevaplar | ✔ (maç bitene dek) | | | ✔ |
| Arkadaş maçı sonucu | | | ✔ 90 gün | |

**Yedek neden sıkıştırılıyor?** 10 KB × 50.000 üye = 500 MB, yani ücretsiz veritabanının tamamı. Sıkıştırılınca 1,4-1,8 KB, metne çevrilince yaklaşık 2,4 KB. Denemede 20.000 üyenin profili ve yedeği 57 MB tuttu; 50.000 üye yaklaşık 145 MB eder.

### Soru paketi
- `version.json`: `{"v":4,"min":1,"file":"sorular-4.json","sha256":"…"}`; yaklaşık 100 bayt.
- Uygulama açılışında, son kontrolün üstünden 24 saat geçtiyse ve maç oynanmıyorsa bakılır. İnternet yoksa sessizce geçilir.
- İnen paket özet (sha256) ve biçim kontrolünden geçer, IndexedDB'ye yazılır, sonraki maçta kullanılır. Bozuksa gömülü paket kullanılır.
- Tüm paket 36 KB olduğu için fark dosyasıyla uğraşılmaz: 50.000 telefon × 36 KB = 1,8 GB. GitHub Pages'in esnek sınırı ayda 100 GB.
- Her soruya eklendiği sürüm (`v`) yazılır. Arkadaş maçında iki telefonun ortak en eski sürümüne kadar olan sorular kullanılır. Düzeltilen soru yeni kimlik alır.

## 4. Veritabanı

İlk şema: [sema.sql](sema.sql); üstüne sırayla [0002-oda-ve-siralama.sql](0002-oda-ve-siralama.sql) (bölüm 10), [0003-arkadaslar.sql](0003-arkadaslar.sql) (bölüm 11) ve [0004-saglamlastirma.sql](0004-saglamlastirma.sql) (bölüm 12), [0005-kilit-sirasi.sql](0005-kilit-sirasi.sql) (kilit sırası) uygulanır. [0007-gunluk-hak.sql](0007-gunluk-hak.sql) (günlük çevrimiçi maç hakkı) hazırdır, **uygulanmadı**; uygulansa da kapalı gelir. Tablolar: `profiles`, `match_rooms`, `room_players`, `match_results`, `cloud_saves`, `rate_limits`. E-posta yalnızca Supabase'in kendi `auth.users` tablosundadır.

- Telefon tablolara doğrudan yazamaz; yalnızca izinli işlevleri çağırır.
- Sonuç, odadaki herkes aynı kazananı bildirince yazılır. Yarım kalan maç istatistiğe işlenmez.
- 5 dakika hareketsiz oda silinir (dakikada bir temizlik). Sonuçlar 90 günde, kullanılmayan misafir hesapları 30 günde silinir.
- Hesap silme hazırdır; Google Play, hesap açtıran uygulamalardan bunu ister.

## 5. Davet kodlu oda protokolü

**Kod:** 6 karakter, karışan `0 O 1 I` yok: 32⁶ ≈ 1 milyar olasılık. 10 dakikada en fazla 20 deneme.

**Akış**
1. Ev sahibi `create_room` çağırır, kodu paylaşır.
2. Arkadaşı `join_room` çağırır; koltuk alır. Google ile giriş yapmış olmalı (bölüm 13).
3. İkisi de Realtime'a bağlanır. Ev sahibi `start_room` der, seed'i sunucu üretir.
4. Hamleler doğrudan telefondan telefona yayınlanır. Veritabanına yalnızca 2 dakikada bir "oda yaşıyor" çağrısı gider.
5. Maç biter: herkes `finish_room` çağırır, bağlantı kapanır.

**Kimlik:** Her koltuğun kendi kanalı vardır: `r:<oda>:<koltuk>`. Herkes hepsini dinler, ama yalnızca kendi koltuğuna yazabilir. Bunu veritabanı kuralı denetler; başkasının adına hamle gönderilemez.

**Paketler** (kısa JSON dizisi; `n` koltuğun sıra numarası)

| Paket | Örnek | Bayt |
|---|---|--:|
| Başkent seç | `[0,"c",34]` | 10 |
| Saldır (mancınıkla) | `[7,"a",12,1]` | 12 |
| Kale kur | `[8,"b",12]` | 10 |
| Cevap (şık, süre ms) | `[9,"q",2,4310]` | 14 |
| Joker kullan / satın al | `[10,"j",1]` / `[11,"s",1]` | 10 |
| Pas | `[12,"p"]` | 8 |
| Tur özeti (eşitlik kontrolü) | `[13,"h",5,"9f3a"]` | 17 |
| Geri döndüm (gördüğüm son sıralar) | `[14,"r",[12,9]]` | 15 |

Supabase bunun üzerine kendi zarfını (yaklaşık 100-150 bayt) ekler. Ücret bayta değil **mesaj sayısına** göredir, bu yüzden asıl tasarruf az mesaj göndermektir.

**Bağlantı kopunca**
1. Hamle listesi telefonda durur (`seed + hamleler` = maçın tamamı). Uygulama kapansa bile kaybolmaz.
2. 1, 2, 4, 8 saniye arayla yeniden denenir (rastgele küçük gecikmeyle).
3. Dönen telefon "geri döndüm" der; diğeri eksik hamleleri yollar; motor baştan hızla oynatıp aynı yere gelir.
4. 60 saniye dönmeyenin yerine bot oynar. Bu kararı bağlı en küçük koltuk yayınlar, böylece iki telefon farklı karar vermez. Oyuncu dönerse yönetimi geri alır.
5. 5 dakika kimse oynamazsa bağlantı kapanır, oda silinir.
6. Tur özetleri uyuşmazsa maç durdurulur ve hamle listesinden yeniden kurulur; yine uyuşmazsa sonuçsuz biter.

**Bilinen sınır:** Sorular ve cevaplar telefonda gömülü olduğu için, oyunu kurcalayan biri doğru cevabı görebilir; cevap süresini de kendi telefonu ölçer. Arkadaş maçı için kabul edilebilir. İleride sıralamalı veya ödüllü mod gelirse soruları sunucu tutmalıdır.

## 6. Servis katmanı

```
src/services/
  types.ts            arayüzler; oyunun geri kalanı yalnızca bunu bilir
  index.ts            hangi arka uç kullanılacak? (tek seçim noktası)
  supabase/index.ts   Supabase adaptörü (supabase-js yalnızca burada)
  vps/index.ts        ileride: kendi sunucumuz
  local/index.ts      testler ve anahtarsız geliştirme
src/questions/pack.ts version.json kontrolü ve önbellek
src/multiplayer/      match.ts (seed + hamle listesi), net.ts (oda ve paketler)
```

```ts
export interface Backend {
  auth: AuthService;
  rooms: RoomService;
  saves: SaveService;
}
export interface AuthService {
  /** Giriş zorunluysa üyelik arar, değilse misafir oturumu açar. Yalnızca çevrimiçi işlerden önce çağrılır. */
  ensureSession(): Promise<Session>;
  signIn(provider: 'google' | 'apple'): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
}
export interface RoomService {
  create(o: { length: GameLength; proto: number; questionsV: number }): Promise<RoomView>;
  join(code: string, o: { proto: number; questionsV: number }): Promise<RoomView>; // koparsa aynı çağrıyla dönülür
  start(roomId: string): Promise<RoomView>;
  touch(roomId: string): Promise<void>;
  leave(roomId: string): Promise<void>;
  finish(roomId: string, winnerSeat: number): Promise<boolean>;
  connect(room: RoomView): Promise<RoomLink>;
}
export interface RoomLink {
  send(packet: Packet): void;
  onPacket(fn: (seat: number, packet: Packet) => void): void; // koltuğu sunucu kuralı garanti eder
  onStatus(fn: (s: 'open' | 'lost' | 'closed') => void): void;
  close(): void;
}
export interface SaveService {
  backup(payload: string, saveV: number): Promise<void>;
  restore(): Promise<{ payload: string; saveV: number; updatedAt: string } | null>;
}
```

**Taşınma dürüstçe:** Oyun kodunda yalnızca adaptör değişir. Sunucu tarafında yine iş vardır: küçük bir WebSocket sunucusu yazılır. Tablolar düz PostgreSQL olduğu için taşınır; `auth.uid()`, `realtime` kuralları ve `cron` satırları sunucuya göre uyarlanır.

## 7. Maliyet ve limitler

| | Supabase Ücretsiz | Supabase Pro ($25) |
|---|--:|--:|
| Aynı anda bağlantı | 200 | 500 dahil |
| Realtime mesajı / ay | 2 milyon | 5 milyon dahil, sonrası milyonu $2,50 |
| Mesaj / saniye | 100 | 2.500 |
| Veritabanı | 500 MB | 8 GB |
| Aylık aktif üye | 50.000 | 100.000 |
| 1 hafta boş kalınca | Durur | Durmaz |

Bota karşı oynayanlar bu sınırların **hiçbirine** sayılmaz.

**Mesaj hesabı (tahmin):** Bir gönderim, 2 kişilik odada 2 mesaj sayılır. 30 turluk 2 kişilik maç yaklaşık 200 gönderim = 400 mesaj. Ücretsiz katman ayda yaklaşık **5.000 maç** (günde ~165) kaldırır. 6 kişilik maç ~2.700 mesajdır, yani ayda ~740 maç.

**Dikkat: Pro her zaman $25'ta kalmaz.** Arkadaş maçında aynı anda 100 kişiye çıkılırsa ayda yaklaşık 9-10 milyon mesaj oluşur. Harcama sınırı açıkken servis kısıtlanır, kapalıyken fatura $25'ı geçer (yaklaşık $37,50). Bu yüzden büyüme yolu Pro değil, aşağıdaki 2. aşamadır.

| Aşama | Ne zaman | Kurulum | Aylık |
|---|---|---|--:|
| 1 | Yayın | Supabase Ücretsiz + GitHub Pages | $0 |
| 2 | 150 bağlantı **veya** 1,5 milyon mesaj/ay | Üyelik ve tablolar Supabase'te kalır; yalnızca WebSocket küçük Hetzner sunucusuna geçer | ~6 € + KDV |
| 3 | Veritabanı 350 MB'ı geçince | PostgreSQL de Hetzner'e (veya Supabase Pro) | ~6-12 € veya $25 |

Hetzner CX23: 5,49 € + IPv4 0,50 €, KDV hariç; Haziran 2026 fiyatı, almadan önce yeniden bakılmalı.

**Önlemler**
- Kart bilgisi girilmez: Ücretsiz katman aşımda para kesmez. Pro'ya geçilirse "Spend Cap" açık kalır.
- 190 bağlı oyuncuda yeni oda kapanır ve oyuncuya "sunucu dolu, birazdan dene" denir. Bot maçları etkilenmez.
- Kişi başı 1 açık oda; 10 dakikada en fazla 10 oda açma, 20 kod deneme; saatte 6 yedek. Kalan bütün çağrılar ortak sayaçta: 10 dakikada 900.
- Presence ve veritabanı dinleme (Postgres Changes) kullanılmaz; ikisi de mesaj sayısını şişirir.
- Telefon tarafında saniyede en fazla 5 paket; hatalı döngü kotayı bitiremez.
- Misafir oturumu ağ (IP) başına saatte 30 ile sınırlıdır (Supabase varsayılanı).
- Ücretsiz katmanda otomatik yedek yoktur; yayından sonra haftalık dışa aktarma kurulur.

## 8. Yapım sırası

1. **Soru güncelleme + kayıt düzeni:** sunucusuz.
2. **Ortak motor:** seed'li rastgelelik, birden çok insan, hamle listesi. Sınama: iki motor aynı hamlelerle her adımda aynı haritayı üretmeli.
3. **Servis katmanı + protokol:** tek bilgisayarda iki pencereyle uçtan uca, kopma denemeleri dahil.
4. **Supabase bağlantısı:** proje açılınca şema yüklenir, gerçek telefonda denenir.
5. **Bulut yedeği + hesap silme.**

Arkadaş maçında ilk sürüm 2 insan (isteğe bağlı botlarla) olur; şema ve protokol 6 kişiye hazırdır.

## 9. Sınanan ve sınanmayan

Şema gerçek PostgreSQL'de (PGlite) çalıştırıldı: oda açma, katılma, dolu oda, geri dönme, yanlış sürüm, başkasının koltuğuna yazma, yabancının dinlemesi, doğrudan tabloya yazma, sonuç onayı, deneme sınırı, 190 kişi sınırı, temizlik ve hesap silme. Supabase'e özgü bölümler (`auth`, `realtime`, `cron`) burada taklit edildi; gerçek projede yeniden sınanacak.

## 10. Açık odalar, sıralama ve haftalık ödül (0002)

**Rastgele oda:** `quick_match` bekleyen bir açık odaya oturtur; yoksa açık oda kurar. İkinci oyuncu gelince 20 saniyelik geri sayım başlar. Ev sahibi başlatmazsa 34. saniyeden sonra sıradaki oyuncu başlatır.
**Oda sahipliği:** Ev sahibi çıkarsa oda kapanmaz, sıradaki oyuncuya geçer. Maç başlarken koltuklar 0'dan sıralanır; koltuğu değişen telefon yeni kanalına bağlanır.
**Puan:** Yalnızca en az iki gerçek oyunculu ve sonucu onaylanmış maç puan verir. 3 dakikadan uzun süredir sessiz olan oyuncunun onayı beklenmez, ona puan da yazılmaz.
**Sınırlar:** Kısa maç 4, normal maç 8, uzun maç 12 dakikadan önce biterse puan vermez (`RANKED.minMinutes`); aynı rakiple günde 3, toplamda günde 20 maç sayılır.
**Hafta:** Pazartesi 00.00 (Türkiye). İlk üçün ödülü `weekly_rewards` tablosuna yazılır, oyuncu uygulamada sandığını açınca teslim edilir.
**Gizlilik:** Ad, oyuncu istemedikçe `null` döner. Hesap numarası hiçbir zaman gönderilmez; bildirim için rastgele üretilmiş `tag` kullanılır.
**Bilinen sınır:** Doğru cevap ve süre telefonda ölçülür. Bu yüzden ödüller yalnızca oyun içidir ve bota karşı maçta kullanılır; paraya çevrilebilen ödül verilmemelidir.

## 11. Arkadaşlar (0003)

**Kullanıcı adı:** `profiles.handle`, 3-16 karakter, küçük harf. Resmî görünen ve uygunsuz adlar reddedilir.
**Arkadaşlık:** İki kişi arasında tek satır. Karşı taraf da eklerse (kabul) kurulur. Engelleyen kişi "bulunamadı" görünür.
**Çevrimiçi:** Presence kullanılmaz. Uygulama açıkken `friends_view` çağrılır (panelde 10, menüde 20, bot maçında 25 saniyede bir); aynı çağrı `seen_at` alanını tazeler. 75 saniye sessiz kalan çevrimdışı sayılır. Realtime mesajı harcamaz. Kullanıcı adı almayan oyuncu hiç istek atmaz.
**Davet:** `invite_friend` yalnızca bekleme odasındaki oyuncudan arkadaşına çalışır. Karşı taraf uygulaması açıksa en geç bir yoklama sonra görür. Uygulama kapalıyken bildirim gitmez (anlık bildirim altyapısı yok); o durumda kodla davet kullanılır.
**Yük (hesap):** 100 kişi aynı anda menüdeyse saniyede 5 kısa sorgu.

## 12. Sayım, onay ve sınırlar (0004)

**Yer sayımı:** Koltuk değil, son 3 dakikada ses vermiş farklı oyuncu sayılır. Başka odaya geçen ya da "Odadan çık" diyen oyuncu eski maçına dönemez ve sonucunu bildiremez; bağlantısı kopan oyuncu koduyla döner.
**Sonuç:** İki kişilik maçta iki taraf aynı kazananı bildirmeli. Üç ve daha çok kişide çoğunluk yeter. Anlaşma yoksa maç bir dakika sonra kazanansız kapanır; herkes yalnızca katılım puanı alır.
**Ad bildirimi:** Her bildirim kaydedilir; adın gizlenmesi için puanlı maç bitirmiş üç oyuncu gerekir.
**Hatalar:** Beklenen hatalar yanıtla (`{ error }`) döner. Fırlatılan hata deneme sayacını da geri alır.

## 13. Üyelik (0006) ve maç güvenliği (PROTO 9)

**Giriş:** Arkadaş maçı, rastgele rakip, arkadaşlar ve sıralama Google girişi ister (`VITE_AUTH_PROVIDERS`). Bota karşı oyun hiçbir zaman istemez. 0006 kurulunca sunucu da misafir oturumunu `sign_in` hatasıyla geri çevirir; `delete_account` misafire de açık kalır. Eski misafir, girişte kaydını hesabına taşır (panelde "Allow manual linking" açıksa).
**Hamle listesi:** Bir oyuncunun hamlesi yalnızca kendi hattından geçerlidir. Başkasının listesinden, sahibinin de bildirdiği ya da sahibi gerçekten susmuşsa gelen hamleler alınır (`match.ts`, `trusted`).
**Oyalama:** Maç bir koltuğu bekliyorsa her telefon süre tutar. Süre ve 60 saniyelik pay dolunca koltuğa bot geçer; oyuncu en çok 6 kez dönebilir (`TAKEOVER`).
**Biçim denetimi:** Ağdan gelen her paket motora ulaşmadan `isMove` / `isLog` denetiminden geçer.

## Kaynaklar
- Supabase: [Realtime limitleri](https://supabase.com/docs/guides/realtime/limits), [mesaj ücreti](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages), [bağlantı ücreti](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-peak-connections), [harcama sınırı](https://supabase.com/docs/guides/platform/cost-control), [kanal yetkisi](https://supabase.com/docs/guides/realtime/authorization), [fiyatlar](https://supabase.com/pricing)
- [GitHub Pages sınırları](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- Hetzner fiyatı (üçüncü taraf): [cloudtally.eu](https://cloudtally.eu/hetzner-cloud-prices)

## Uygulamada değişenler

- Paketler sayısal kodlama yerine kısa JSON dizileridir (`['m', n, koltuk, 'a', bölge, 1]`); bölgeler metin kimliğiyle gider. Ayrı bir `codec.ts` yoktur.
- Sınav modu sunucuda tutulmaz: lobide `['k', sınav]` paketiyle gösterilir, maçta ev sahibinin ilk hamlesi (`['e', sınav]`) olarak hamle listesine yazılır. Sınav soruları uygulamanın içindedir; değişirse `PROTO` artırılır.
- Oda ek bot sayısını ve sefer süresini de tutar (`match_rooms.bots`, `start_room`).

## Reklam düzeni

- Harita, soru ve düello sırasında reklam yok; afiş ve açılış reklamı yok.
- Ödüllü reklam yalnızca oyuncu isterse: bota karşı maçta en çok 3 ücretsiz joker.
- Geçiş reklamı yalnızca maç sonunda menüye dönerken: ilk maçta yok, en az 6 dakika arayla, ödüllü reklam izlenen maçta yok.
- Kurallar `src/ads/policy.ts` içinde. Kimlikler boşken Google'ın deneme reklamları gösterilir.
- Yayından önce: AdMob hesabı, gerçek kimlikler, gizlilik politikası, Play "Veri güvenliği" formu.
