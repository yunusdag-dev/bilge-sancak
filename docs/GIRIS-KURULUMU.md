# Google ve Apple ile girişi açmak

Oyundaki kod hazır. Düğmelerin çalışması için aşağıdaki hesapların bir kez kurulması gerekir. Anahtarlar girilene kadar oyun misafir modunda çalışır.

## 1. Supabase
1. supabase.com üzerinde bir proje aç.
2. Project Settings içindeki proje adresini (URL) ve **anon / publishable** anahtarı kopyala.
3. `.env.example` dosyasını `.env` adıyla kopyalayıp iki değeri yaz. `service_role` anahtarını uygulamaya koyma.
4. Authentication > URL Configuration > Redirect URLs listesine ekle:
   - `com.bilgesancak.app://giris` (telefon)
   - `http://localhost:5199/` (bilgisayarda deneme)

## 2. Google
1. Google Cloud Console'da proje aç, OAuth izin ekranını doldur.
2. **Web application** türünde bir OAuth istemcisi oluştur.
3. Authorized redirect URI olarak Supabase'in Google sayfasında gösterdiği adresi yaz (`https://PROJE.supabase.co/auth/v1/callback`).
4. İstemci kimliğini ve gizli anahtarı Supabase > Authentication > Providers > Google bölümüne gir.

## 3. Apple
Ücretli Apple Developer üyeliği gerekir. Services ID ve anahtar oluşturulup Supabase > Providers > Apple bölümüne girilir. Bu yapılana kadar Apple düğmesi hata mesajı gösterir.

## 4. Derle
`npm run android:apk` ile yeni APK çıkar. `.env` değerleri derleme sırasında uygulamaya girer.

## Yayından önce
Google Play ve App Store, üyelik olan uygulamalarda uygulama içinden **hesap silme** ve bir **gizlilik politikası** ister. İkisi de henüz yok.
