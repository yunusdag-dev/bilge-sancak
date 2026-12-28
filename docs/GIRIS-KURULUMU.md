# Google ve Apple ile girişi açmak

Oyundaki kod hazır. Aşağıdaki adımlar bir kez yapılır; bitince `.env` içine `VITE_AUTH_PROVIDERS=google` yazılır ve çevrimiçi bölüm giriş istemeye başlar. O satır boşken oyun çevrimiçi bölümde misafir oturumu açar.

## 1. Supabase
1. supabase.com üzerinde bir proje aç.
2. Project Settings içindeki proje adresini (URL) ve **anon / publishable** anahtarı kopyala.
3. `.env.example` dosyasını `.env` adıyla kopyalayıp iki değeri yaz. `service_role` anahtarını uygulamaya koyma.
4. Authentication > URL Configuration > Redirect URLs listesine ekle:
   - `com.bilgesancak.app://giris` (telefon)
   - `http://localhost:5199/` (bilgisayarda deneme)
5. Authentication > Sign In / Providers sayfasında "Allow manual linking" seçeneğini aç: eski misafir oyuncunun puanı ve arkadaşları Google hesabına geçer.

## 2. Google
1. Google Cloud Console'da proje aç, OAuth izin ekranını doldur: "External", yalnızca `email`, `profile` ve `openid` izinleri. Sonra "Publish app" ile yayına al; "Testing" durumunda yalnızca listeye eklenen kişiler girebilir.
2. **Web application** türünde bir OAuth istemcisi oluştur.
3. Authorized redirect URI olarak Supabase'in Google sayfasında gösterdiği adresi yaz (`https://PROJE.supabase.co/auth/v1/callback`).
4. İstemci kimliğini ve gizli anahtarı Supabase > Authentication > Providers > Google bölümüne gir.

## 3. Apple
Ücretli Apple Developer üyeliği gerekir. Services ID ve anahtar oluşturulup Supabase > Providers > Apple bölümüne girilir. Bu yapılana kadar Apple düğmesi hata mesajı gösterir.

## 4. Derle ve sırayı koru
1. Yeni sürüm oyunculara ulaşınca `docs/sunucu/0006-uyelik.sql` uygulanır ve Supabase'de "Allow anonymous sign-ins" kapatılır. Daha önce yapılırsa eski sürüm çevrimiçi oynayamaz.
2. `npm run android:apk` ile yeni APK çıkar. `.env` değerleri derleme sırasında uygulamaya girer.

## Mağaza
Hesap silme (Gizlilik > Verilerimi sil) ve gizlilik politikası hazır. App Store, Google girişi olan oyunda Apple girişini de ister.
