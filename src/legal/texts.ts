/**
 * Aydınlatma metni ve açık rıza metni: TEK kaynak. Uygulama bunu gösterir,
 * scripts/publish-legal.mjs aynı metinden internet sayfasını üretir.
 * Metin değişirse NOTICE_V artırılır; oyuncular yeni metni bir kez daha görür.
 * Kurul'un 18/02/2026 tarihli 2026/347 sayılı ilke kararı: aydınlatma ile rıza ayrı metin ve ayrı beyan olmalı.
 */
export const NOTICE_V = 4; // 2: açık odalar, sıralama ve haftalık ödül; 3: kullanıcı adı ve arkadaşlar; 4: Google ile giriş
export const NOTICE_DATE = '28.12.2026';

export type LegalLang = 'tr' | 'en';
export interface Controller { name: string; email: string }
export interface Section { h: string; p: string[] }

export function notice(lang: LegalLang, c: Controller): Section[] {
  return lang === 'tr' ? [
    { h: 'Veri sorumlusu', p: [`Bilge Sancak oyununu geliştiren ${c.name}. Başvuru adresi: ${c.email}`] },
    { h: 'Bota karşı oynarken', p: [
      'Maç kaydın, ayarların, yaş grubu seçimin ve reklam tercihin yalnızca telefonunda durur; bize gönderilmez.',
      'Yeni soru olup olmadığına günde en çok bir kez bakılır. Bu sırada dosyayı barındıran GitHub (ABD) internet adresini (IP) görür. Hukuki sebep: soruları güncel tutmaktaki meşru menfaat (KVKK m. 5/2-f).',
    ] },
    { h: 'Google ile giriş', p: [
      'Arkadaş maçı, rastgele rakip, arkadaş listesi ve sıralama için Google hesabınla giriş yapman gerekir. Bota karşı oynamak için gerekmez.',
      'Giriş yapınca Google bize şunları iletir: e-posta adresin, hesabındaki ad, profil fotoğrafının adresi ve Google hesap numaran. Şifreni görmeyiz.',
      'Amaç: seni tanımak, puanını ve arkadaş listeni sana ait tutmak. Hukuki sebep: istediğin hizmetin sunulması için zorunlu olması (KVKK m. 5/2-c). Hesap açmak, sahte oyuncuları ve hileyi önlemeye de yarar. Hukuki sebep: meşru menfaat (KVKK m. 5/2-f).',
      'Bu bilgileri diğer oyuncular görmez; reklam ya da tanıtım için kullanılmaz. Almanya\'daki Supabase sunucusunda tutulur, yani yurt dışına aktarılır. Giriş sayfası Google\'ındır ve Google kendi politikasına göre veri işler.',
    ] },
    { h: 'Çok oyunculu maçta', p: [
      'İşlenen veriler: takma adın, sancağın, rastgele üretilen oyuncu numaran, oda bilgisi, galibiyet ve mağlubiyet sayın, maç sonucu, bağlantı zamanı ve IP adresin. Telefon numarası ya da konum istenmez.',
      'Amaç: odayı kurmak, hamleleri rakibine iletmek ve sonucu kaydetmek. Hukuki sebep: istediğin hizmetin sunulması için zorunlu olması (KVKK m. 5/2-c).',
      'Oda açma ve kod deneme sayın, kötüye kullanımı önlemek için kısa süre tutulur. Hukuki sebep: meşru menfaat (KVKK m. 5/2-f).',
      'Takma adını ve sancağını aynı odadaki oyuncular görür. Herkese açık odaya ya da rastgele odaya girersen bunlar tanımadığın kişiler olabilir.',
      'Bu veriler, barındırma hizmeti veren Supabase aracılığıyla Almanya (Frankfurt) sunucusunda tutulur; yani yurt dışına aktarılır.',
    ] },
    { h: 'Sıralamada', p: [
      'Çok oyunculu maçlardan kazandığın puan, haftalık ve genel sıralamada tutulur. Haftanın ilk üçüne girersen madalyan ve ödülün de kaydedilir. Hukuki sebep: istediğin hizmetin sunulması için zorunlu olması (KVKK m. 5/2-c).',
      'Sıralamayı bütün oyuncular görebilir. Sen "Görünsün" demedikçe takma adın yazılmaz; yalnızca sancağın, puanın ve galibiyet sayın "Gizli oyuncu" olarak görünür. Kararını sıralama ekranından her an değiştirebilirsin.',
      'Uygunsuz takma adlar bildirilebilir. Aynı adı üç oyuncu bildirirse ad gizlenir; bildirenlerin kaydı, ad değişince ya da hesap silinince silinir. Hukuki sebep: oyuncuları korumaktaki meşru menfaat (KVKK m. 5/2-f).',
    ] },
    { h: 'Arkadaşlar', p: [
      'Bu bölüm isteğe bağlıdır. Kullanıcı adı alırsan şunlar tutulur: kullanıcı adın, arkadaş listen, bekleyen isteklerin, engellediğin oyuncular, oda davetlerin ve uygulamanın en son açık olduğu an. Hukuki sebep: istediğin hizmetin sunulması için zorunlu olması (KVKK m. 5/2-c); engelleme ve istek sınırı için oyuncuları korumaktaki meşru menfaat (KVKK m. 5/2-f).',
      'Kullanıcı adını tam olarak bilen herkes sana istek gönderebilir ve sancağını görür. Çevrimiçi ya da maçta olduğunu yalnızca kabul ettiğin arkadaşların görür; bunu Arkadaşlar ekranından kapatabilirsin.',
      'Kullanıcı adı aldıktan sonra uygulama açıkken, bota karşı oynasan da, davetleri göstermek için sunucuya kısa aralıklarla bağlanılır. Maçın içeriği gönderilmez. Gerçek adını kullanıcı adı yapmaman önerilir.',
    ] },
    { h: 'Reklamlar', p: [
      'Reklamları Google AdMob gösterir. Google; IP adresi, cihaz ve reklam kimliği bilgileri, reklam etkileşimi ve tanılama verilerini yurt dışında da işleyebilir.',
      'Kişiselleştirilmiş reklam yalnızca 18 yaşından büyüksen ve ayrıca açık rıza verirsen gösterilir (KVKK m. 5/1).',
      'Rıza vermezsen ya da 18 yaşından küçüksen kişiselleştirilmemiş reklam gösterilir. Bu reklamların sunulması, sayılması ve sahteciliğin önlenmesi için de sınırlı cihaz verisi işlenir. Hukuki sebep: oyunu ücretsiz sunabilmekteki meşru menfaat (KVKK m. 5/2-f).',
    ] },
    { h: 'Ne kadar saklanır?', p: [
      'Odalar: maç bitince ya da son hareketten en geç 15 dakika sonra silinir. Maç sonuçları: 90 gün. Haftalık puanlar: 8 hafta. Haftalık ödül kayıtları: 13 hafta. Kötüye kullanım sayaçları: yaklaşık 2 saat.',
      'Hesabın (Google\'dan gelen bilgiler, oyuncu numaran, takma adın, kullanıcı adın, arkadaş listen, toplam puanın, madalyaların ve galibiyet sayın): sen silene dek. Çevrimiçi bölümü bir yıl hiç kullanmazsan kendiliğinden silinir. Eski sürümlerden kalan misafir kayıtları 30 günde silinir.',
      'Yanıtlanmayan arkadaşlık istekleri: 90 gün. Oda davetleri: oda silinince.',
      'IP adresini içeren bağlantı ve güvenlik günlükleri: en çok 30 gün. Verilerini kendin silsen de bu günlükler süre sonunda silinir.',
      'Google, reklam verilerini kendi politikasındaki sürelerle saklar.',
    ] },
    { h: 'Nasıl toplanır?', p: ['Veriler, uygulamayı kullanırken elektronik ortamda ve otomatik yollarla toplanır.'] },
    { h: 'Haklarların', p: [
      'KVKK m. 11 kapsamında verilerinle ilgili bilgi isteyebilir, düzeltilmesini ya da silinmesini talep edebilir, işlenmesine itiraz edebilirsin. Başvurular en geç 30 gün içinde ücretsiz yanıtlanır.',
      'Beklemeden silmek için: ana menü > Gizlilik > Verilerimi sil. Yanıttan memnun kalmazsan Kişisel Verileri Koruma Kurulu\'na şikâyet edebilirsin.',
    ] },
  ] : [
    { h: 'Data controller', p: [`${c.name}, the developer of Bilge Sancak. Contact: ${c.email}`] },
    { h: 'Playing against bots', p: [
      'Your saved match, settings, age group and ad choice stay on your phone and are not sent to us.',
      'The game checks for new questions at most once a day. GitHub (USA), which hosts that file, sees your IP address when it does. Legal basis: legitimate interest in keeping questions up to date (KVKK art. 5/2-f).',
    ] },
    { h: 'Signing in with Google', p: [
      'You need to sign in with your Google account for friend matches, random rivals, the friend list and the leaderboard. Playing against bots does not need it.',
      'When you sign in, Google gives us your email address, the name on your account, the address of your profile photo and your Google account number. We never see your password.',
      'Purpose: to recognise you and keep your points and friend list yours. Legal basis: necessary to provide the service you asked for (KVKK art. 5/2-c). Accounts also help prevent fake players and cheating. Legal basis: legitimate interest (KVKK art. 5/2-f).',
      'Other players do not see this information, and it is not used for ads or marketing. It is stored on the Supabase server in Germany, so it is transferred outside Türkiye. The sign-in page belongs to Google, which processes data under its own policy.',
    ] },
    { h: 'Multiplayer matches', p: [
      'Data processed: nickname, banner, a randomly generated player number, room details, win and loss counts, match result, connection time and IP address. We never ask for your phone number or location.',
      'Purpose: to create the room, deliver moves to your opponent and record the result. Legal basis: necessary to provide the service you asked for (KVKK art. 5/2-c).',
      'The number of rooms you open and codes you try is kept briefly to prevent abuse. Legal basis: legitimate interest (KVKK art. 5/2-f).',
      'Players in the same room see your nickname and banner. If you join an open or random room, they may be people you do not know.',
      'This data is stored by our hosting provider Supabase on a server in Frankfurt, Germany, so it is transferred outside Türkiye.',
    ] },
    { h: 'Leaderboard', p: [
      'Points you earn in multiplayer matches are kept in the weekly and all-time leaderboards. If you finish a week in the top three, your medal and reward are recorded too. Legal basis: necessary to provide the service you asked for (KVKK art. 5/2-c).',
      'All players can see the leaderboard. Your nickname is not shown unless you choose "Show it"; otherwise only your banner, points and wins appear as "Hidden player". You can change this anytime on the leaderboard screen.',
      'Inappropriate nicknames can be reported. A name reported by three players is hidden; the record of who reported it is deleted when the name changes or the account is deleted. Legal basis: legitimate interest in protecting players (KVKK art. 5/2-f).',
    ] },
    { h: 'Friends', p: [
      'This part is optional. If you pick a username we keep: your username, friend list, pending requests, players you blocked, room invitations and the last time the app was open. Legal basis: necessary to provide the service you asked for (KVKK art. 5/2-c); for blocking and request limits, legitimate interest in protecting players (KVKK art. 5/2-f).',
      'Anyone who knows your exact username can send you a request and see your banner. Only friends you accepted can see that you are online or in a match; you can turn this off on the Friends screen.',
      'After you pick a username, the app contacts the server at short intervals while it is open, even when you play against bots, to show invitations. The content of your match is not sent. We suggest not using your real name as a username.',
    ] },
    { h: 'Ads', p: [
      'Ads are served by Google AdMob. Google may process IP address, device and advertising identifiers, ad interactions and diagnostics, including outside Türkiye.',
      'Personalised ads are shown only if you are 18 or older and give separate explicit consent (KVKK art. 5/1).',
      'If you decline or are under 18, you see non-personalised ads. Limited device data is still processed to deliver and count them and to prevent fraud. Legal basis: legitimate interest in keeping the game free (KVKK art. 5/2-f).',
    ] },
    { h: 'How long is it kept?', p: [
      'Rooms: deleted when the match ends or at most 15 minutes after the last activity. Match results: 90 days. Weekly points: 8 weeks. Weekly reward records: 13 weeks. Abuse counters: about 2 hours.',
      'Your account (information from Google, player number, nickname, username, friend list, total points, medals and win counts): until you delete it. It is deleted automatically if you do not use the online part for one year. Guest records from older versions are deleted after 30 days.',
      'Unanswered friend requests: 90 days. Room invitations: deleted with the room.',
      'Connection and security logs containing your IP address: up to 30 days. If you delete your data yourself, these logs still expire at the end of that period.',
      'Google keeps ad data for the periods in its own policy.',
    ] },
    { h: 'How is it collected?', p: ['Electronically and automatically while you use the app.'] },
    { h: 'Your rights', p: [
      'Under KVKK art. 11 you can ask about your data, have it corrected or deleted, and object to its processing. Requests are answered free of charge within 30 days.',
      'To delete it right away: main menu > Privacy > Delete my data. If you are not satisfied you can complain to the Turkish Personal Data Protection Board.',
    ] },
  ];
}

/** Açık rıza metni: aydınlatmadan ayrı ekranda, ayrı beyanla sorulur. */
export const adConsentText = {
  tr: 'Google AdMob\'un, bana ilgi alanlarıma göre reklam göstermek amacıyla reklam kimliğimi, IP adresimi, cihaz bilgilerimi ve reklam etkileşimlerimi işlemesine ve bu verilerin Google\'ın yurt dışındaki sunucularına aktarılmasına açık rıza veriyorum.',
  en: 'I give explicit consent to Google AdMob processing my advertising ID, IP address, device information and ad interactions to show me ads based on my interests, and to the transfer of this data to Google servers outside Türkiye.',
};
