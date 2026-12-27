# Veri envanteri (KVKK)

Oyuncuya gösterilen metin: `src/legal/texts.ts`. İşleme değişirse önce burası ve metin güncellenir, `NOTICE_V` artırılır.

| Veri | Nerede | Amaç | Hukuki sebep | Süre |
|---|---|---|---|---|
| Maç kaydı, ayarlar, yaş grubu, reklam tercihi | Yalnızca telefon | Oyunun çalışması | Dışarı aktarılmaz | Oyuncu silene kadar |
| Takma ad, sancak, oyuncu numarası, galibiyet sayısı | Supabase, Frankfurt | Arkadaş maçı | m. 5/2-c | 30 gün çevrimiçi oynanmazsa silinir |
| Toplam puan, madalya sayısı, ad görünürlüğü seçimi | Supabase, Frankfurt | Sıralama | m. 5/2-c | 30 gün çevrimiçi oynanmazsa silinir |
| Haftalık puan ve galibiyet | Supabase, Frankfurt | Haftalık sıralama | m. 5/2-c | 8 hafta |
| Haftalık ödül kaydı (ilk üç) | Supabase, Frankfurt | Ödülün teslimi | m. 5/2-c | 13 hafta |
| Ad bildirimi (bildiren ve bildirilen) | Supabase, Frankfurt | Uygunsuz adları gizleme | m. 5/2-f | Ad değişince ya da hesap silinince |
| Kullanıcı adı, arkadaş listesi, engellenenler | Supabase, Frankfurt | Arkadaş ekleme ve oyuna çağırma | m. 5/2-c, engel: 5/2-f | Hesap silinince; misafirde 30 gün açılmazsa |
| Son görülme anı, görünürlük seçimi | Supabase, Frankfurt | Arkadaşlara çevrimiçi bilgisi | m. 5/2-c | Kullanıcı adıyla birlikte |
| Yanıtlanmamış arkadaşlık isteği | Supabase, Frankfurt | Arkadaş ekleme | m. 5/2-c | 90 gün |
| Oda daveti | Supabase, Frankfurt | Oyuna çağırma | m. 5/2-c | Oda silinince |
| Oda bilgisi | Supabase, Frankfurt | Çok oyunculu maç | m. 5/2-c | Son hareketten en geç 15 dk sonra |
| Maç sonucu | Supabase, Frankfurt | Sonuç kaydı | m. 5/2-c | 90 gün |
| Deneme sayaçları | Supabase, Frankfurt | Kötüye kullanımı önleme | m. 5/2-f | 2 saat |
| Bağlantı günlükleri, IP | Supabase, Frankfurt | Güvenlik | m. 5/2-f | 30 gün |
| IP (soru dosyası indirirken) | GitHub, ABD | Soru güncellemesi | m. 5/2-f | GitHub politikası |
| Reklam kimliği, IP, cihaz bilgisi | Google AdMob | Kişiselleştirilmiş reklam | Açık rıza, m. 5/1 | Google politikası |
| Sınırlı cihaz verisi, IP | Google AdMob | Kişiselleştirilmemiş reklam, sayım, sahtecilik önleme | m. 5/2-f | Google politikası |

## Kurallar

- Takma ad, oyuncu açıkça istemedikçe herkese açık sıralamada gösterilmez; hesap numarası hiçbir oyuncuya gönderilmez.

- Aydınlatma okunmadan hiçbir dış bağlantı kurulmaz.
- Aydınlatma ile açık rıza ayrı ekranda, ayrı beyanla alınır. Rızanın varsayılanı kapalıdır ve geri alınabilir.
- 18 yaşından küçüğe rıza sorulmaz; reklam isteği "rıza yaşının altında" olarak işaretlenir.
- Başvurular en geç 30 gün içinde yanıtlanır.
- Veri ihlali öğrenilince en geç 72 saat içinde Kurul'a, etkilenen kişilere de en kısa sürede bildirilir.
