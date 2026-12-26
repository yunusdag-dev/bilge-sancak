# Google Play yukleme anahtarini olusturur. Bir kez calistirilir. Sifre ekranda gorunmez, depoya girmez.
$ErrorActionPreference = 'Stop'
$dir = 'C:\Projeler\bilge-sancak-imza'
$ks = Join-Path $dir 'yukleme-anahtari.jks'
if (Test-Path $ks) { Write-Host "Anahtar zaten var: $ks  (degistirilmedi)"; exit 0 }
function Read-Secret($prompt) {
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host $prompt -AsSecureString))
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}
Write-Host 'En az 10 karakter. Yalnizca harf (Turkce harf olmadan), rakam ve . _ - kullan.'
$a = Read-Secret 'Yeni sifre'
if ($a -cnotmatch '^[A-Za-z0-9._-]{10,}$') { Write-Host 'Sifre kurala uymuyor. Komutu yeniden calistir.'; exit 1 }
if ($a -cne (Read-Secret 'Sifre (tekrar)')) { Write-Host 'Iki sifre ayni degil. Komutu yeniden calistir.'; exit 1 }
New-Item -ItemType Directory -Force $dir | Out-Null
$env:BS_IMZA = $a
try {
  & 'C:\Android\android-studio\jbr\bin\keytool.exe' -genkeypair -keystore $ks -storetype PKCS12 -alias yukleme -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=Bilge Sancak, C=TR' -storepass:env BS_IMZA
  if ($LASTEXITCODE -ne 0) { throw 'keytool basarisiz' }
} finally { Remove-Item Env:BS_IMZA }
[IO.File]::WriteAllLines((Join-Path $dir 'keystore.properties'), @('storeFile=yukleme-anahtari.jks', 'keyAlias=yukleme', "password=$a"))
Write-Host "Tamam. Klasoru guvenli bir yere yedekle: $dir"
