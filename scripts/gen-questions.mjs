// Örnek soru dosyalarını üretir: node scripts/gen-questions.mjs
// Her kategori için 4 kolay / 4 orta / 2 zor örnek. 300 soruluk tam paket aynı JSON biçiminde eklenir.
import fs from 'node:fs';

const D = { e: 'easy', m: 'medium', h: 'hard' };
const data = {
  history: [
    ['e', "İstanbul'u 1453'te fetheden Osmanlı padişahı kimdir?", ['Yavuz Sultan Selim', 'Fatih Sultan Mehmet', 'Kanuni Sultan Süleyman', 'Osman Gazi'], 1, "Fatih Sultan Mehmet 29 Mayıs 1453'te İstanbul'u fethetti."],
    ['e', "Osmanlı Devleti'nin kurucusu kimdir?", ['Orhan Gazi', 'Osman Gazi', 'I. Murad', 'Yıldırım Bayezid'], 1],
    ['e', 'Malazgirt Savaşı hangi yılda yapılmıştır?', ['1071', '1176', '1299', '1453'], 0, "Alparslan 1071'de Bizans ordusunu yendi; Anadolu'nun kapıları Türklere açıldı."],
    ['e', 'Türkiye Cumhuriyeti hangi yılda ilan edilmiştir?', ['1919', '1920', '1938', '1923'], 3],
    ['m', "I. Haçlı Seferi'ni başlatan çağrıyı (Clermont, 1095) yapan papa kimdir?", ['III. Innocentius', 'II. Urbanus', 'X. Leo', 'I. Gregorius'], 1],
    ['m', 'İngiltere kralının yetkilerini sınırlayan Magna Carta hangi yıl imzalanmıştır?', ['1066', '1215', '1346', '1415'], 1],
    ['m', 'Yüzyıl Savaşları hangi iki krallık arasında yapılmıştır?', ['İngiltere ve Fransa', 'İspanya ve Portekiz', 'Almanya ve Polonya', 'Bizans ve Venedik'], 0],
    ['m', "1538 Preveze Deniz Savaşı'nda Osmanlı donanmasının komutanı kimdir?", ['Turgut Reis', 'Piri Reis', 'Barbaros Hayreddin Paşa', 'Kılıç Ali Paşa'], 2],
    ['h', '1389 I. Kosova Savaşı sırasında hayatını kaybeden Osmanlı hükümdarı kimdir?', ['I. Murad', 'I. Bayezid', 'II. Murad', 'I. Mehmed'], 0],
    ['h', "Otuz Yıl Savaşları'nı sona erdiren Vestfalya Barışı hangi yıl imzalandı?", ['1555', '1618', '1648', '1713'], 2],
  ],
  geography: [
    ["e", "Türkiye'nin başkenti neresidir?", ['İstanbul', 'İzmir', 'Bursa', 'Ankara'], 3],
    ['e', "Avrupa'nın en uzun nehri hangisidir?", ['Volga', 'Tuna', 'Ren', 'Sen'], 0],
    ['e', 'Eyfel Kulesi hangi şehirdedir?', ['Londra', 'Roma', 'Madrid', 'Paris'], 3],
    ['e', 'Dünyanın en büyük okyanusu hangisidir?', ['Atlas Okyanusu', 'Hint Okyanusu', 'Pasifik Okyanusu', 'Arktik Okyanusu'], 2],
    ['m', "Türkiye'nin en yüksek dağı hangisidir?", ['Erciyes', 'Uludağ', 'Ağrı Dağı', 'Kaçkar Dağı'], 2],
    ['m', 'Çanakkale Boğazı hangi iki denizi birbirine bağlar?', ['Karadeniz - Marmara', 'Marmara - Ege', 'Ege - Akdeniz', 'Akdeniz - Karadeniz'], 1],
    ['m', "İzlanda'nın başkenti neresidir?", ['Oslo', 'Reykjavik', 'Helsinki', 'Kopenhag'], 1],
    ['m', 'Tuna Nehri hangi denize dökülür?', ['Ege Denizi', 'Adriyatik Denizi', 'Baltık Denizi', 'Karadeniz'], 3],
    ['h', 'Dinyeper (Dnipro) Nehri hangi başkentin içinden geçer?', ['Kiev', 'Varşova', 'Budapeşte', 'Belgrad'], 0],
    ['h', "Avrupa'nın (Kafkasya sınırına göre) en yüksek zirvesi hangisidir?", ['Mont Blanc', 'Elbrus', 'Matterhorn', 'Olimpos'], 1],
  ],
  general: [
    ['e', 'Bir yılda kaç ay vardır?', ['12', '10', '11', '13'], 0],
    ['e', 'Gökkuşağında kaç renk vardır?', ['5', '6', '7', '8'], 2],
    ['e', 'Suyun kimyasal formülü nedir?', ['CO2', 'H2O', 'O2', 'NaCl'], 1],
    ['e', 'Satrançta hangi taş en güçlü kabul edilir?', ['Piyon', 'Fil', 'Kale', 'Vezir'], 3],
    ['m', 'Dünya Kadınlar Günü hangi tarihte kutlanır?', ['8 Mart', '23 Nisan', '19 Mayıs', '1 Mayıs'], 0],
    ['m', 'Olimpiyat bayrağında kaç halka vardır?', ['4', '5', '6', '7'], 1],
    ['m', 'Dünyada en çok kişinin ana dili olan dil hangisidir?', ['İngilizce', 'İspanyolca', 'Mandarin Çincesi', 'Hintçe'], 2],
    ['m', 'Bir üçgenin iç açıları toplamı kaç derecedir?', ['90', '180', '270', '360'], 1],
    ['h', 'Dikdörtgen biçiminde olmayan tek ulusal bayrak hangi ülkeye aittir?', ['İsviçre', 'Nepal', 'Vatikan', 'Katar'], 1],
    ['h', 'Dünyanın en küçük bağımsız devleti hangisidir?', ['Monako', 'San Marino', 'Vatikan', 'Nauru'], 2],
  ],
  science: [
    ['e', "Dünya'nın doğal uydusu hangisidir?", ['Mars', 'Ay', 'Venüs', 'Titan'], 1],
    ['e', "Güneş Sistemi'nin en büyük gezegeni hangisidir?", ['Satürn', 'Neptün', 'Dünya', 'Jüpiter'], 3],
    ['e', 'İnsan vücudunda kanı pompalayan organ hangisidir?', ['Karaciğer', 'Akciğer', 'Kalp', 'Böbrek'], 2],
    ['e', 'Bitkiler fotosentez sırasında hangi gazı alır?', ['Karbondioksit', 'Oksijen', 'Azot', 'Hidrojen'], 0],
    ['m', 'Elementlerin periyodik tablosunu hazırlayan bilim insanı kimdir?', ['Pasteur', 'Newton', 'Mendeleyev', 'Darwin'], 2],
    ['m', 'Telefonun mucidi olarak bilinen kişi kimdir?', ['Edison', 'Graham Bell', 'Tesla', 'Marconi'], 1],
    ['m', 'Kanda oksijen taşıyan hücreler hangileridir?', ['Akyuvarlar', 'Trombositler', 'Plazma', 'Alyuvarlar'], 3],
    ['m', 'Hangi gezegen “Kızıl Gezegen” olarak bilinir?', ['Mars', 'Venüs', 'Merkür', 'Uranüs'], 0],
    ['h', 'Güneş merkezli evren modelini “De revolutionibus” adlı eserinde yayımlayan bilim insanı kimdir?', ['Galileo', 'Kopernik', 'Kepler', 'Tycho Brahe'], 1],
    ['h', 'Saniye tanımı hangi elementin atom salınımına dayanır?', ['Hidrojen', 'Sezyum', 'Karbon', 'Uranyum'], 1],
  ],
  sports: [
    ['e', 'Bir futbol takımı sahada kaç oyuncuyla oynar?', ['9', '10', '11', '12'], 2],
    ['e', 'FIFA Dünya Kupası kaç yılda bir düzenlenir?', ['4', '2', '3', '5'], 0],
    ['e', 'Wimbledon hangi sporun turnuvasıdır?', ['Golf', 'Tenis', 'Kriket', 'Ragbi'], 1],
    ['e', 'Klasik maraton yaklaşık kaç kilometredir?', ['10', '21', '50', '42'], 3],
    ['m', "Türkiye, 2002 Dünya Kupası'nda kaçıncı olmuştur?", ['Şampiyon', 'İkinci', 'Üçüncü', 'Dördüncü'], 2],
    ['m', 'İlk modern Olimpiyat Oyunları (1896) hangi şehirde yapılmıştır?', ['Paris', 'Atina', 'Londra', 'Roma'], 1],
    ['m', "Ballon d'Or ödülünü en çok kazanan futbolcu kimdir?", ['Cristiano Ronaldo', 'Pele', 'Michel Platini', 'Lionel Messi'], 3],
    ['m', 'Tenisin “Grand Slam” turnuvaları kaç tanedir?', ['3', '4', '5', '6'], 1],
    ['h', "1966 FIFA Dünya Kupası'nı hangi ülke kazanmıştır?", ['Batı Almanya', 'İngiltere', 'Brezilya', 'İtalya'], 1],
    ['h', 'İlk FIFA Dünya Kupası (1930) hangi ülkede düzenlenmiştir?', ['Brezilya', 'Arjantin', 'Uruguay', 'İtalya'], 2],
  ],
  art: [
    ['e', 'Mona Lisa tablosunun ressamı kimdir?', ['Michelangelo', 'Rembrandt', 'Leonardo da Vinci', 'Picasso'], 2],
    ['e', '“Romeo ve Juliet” adlı oyunun yazarı kimdir?', ['Dickens', 'Shakespeare', 'Tolstoy', 'Victor Hugo'], 1],
    ['e', 'Bir piyanoda kaç tuş bulunur?', ['88', '76', '82', '92'], 0],
    ['e', "İstiklal Marşı'nın şairi kimdir?", ['Yahya Kemal', 'Ziya Gökalp', 'Nazım Hikmet', 'Mehmet Akif Ersoy'], 3],
    ['m', "Ayasofya'yı inşa ettiren Bizans imparatoru kimdir?", ['Konstantinos', 'Iustinianos', 'Herakleios', 'Theodosius'], 1],
    ['m', 'Mimar Sinan’ın “ustalık eseri” saydığı Selimiye Camii hangi şehirdedir?', ['İstanbul', 'Bursa', 'Edirne', 'Konya'], 2],
    ['m', 'Dokuzuncu Senfoni’nin (“Neşeye Övgü”) bestecisi kimdir?', ['Beethoven', 'Mozart', 'Bach', 'Vivaldi'], 0],
    ['m', 'İlahi Komedya’nın yazarı kimdir?', ['Petrarca', 'Dante', 'Boccaccio', 'Machiavelli'], 1],
    ['h', 'Mevlana’nın Mesnevi’si kaç ciltten oluşur?', ['3', '4', '6', '7'], 2],
    ['h', "Karahanlı döneminde yazılan Kutadgu Bilig'in yazarı kimdir?", ['Kaşgarlı Mahmud', 'Yusuf Has Hacib', 'Ahmed Yesevi', 'Yunus Emre'], 1],
  ],
};
const file = { history: 'tarih', geography: 'cografya', general: 'genel-kultur', science: 'bilim-teknoloji', sports: 'futbol-spor', art: 'kultur-sanat' };

for (const [cat, list] of Object.entries(data)) {
  const cnt = { e: 0, m: 0, h: 0 };
  const out = list.map(([d, q, o, c, ex]) => {
    cnt[d]++;
    const x = { id: `${cat}-${d}-${String(cnt[d]).padStart(3, '0')}`, category: cat, difficulty: D[d], lang: 'tr', question: q, options: o, correctIndex: c };
    if (ex) x.explanation = ex;
    return x;
  });
  fs.writeFileSync(`src/data/questions/${file[cat]}.json`, JSON.stringify(out, null, 2) + '\n');
}
console.log('ok');
