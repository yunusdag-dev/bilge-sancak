/**
 * Aydınlatma metni ve açık rıza metni: TEK kaynak. Uygulama bunu gösterir,
 * scripts/publish-legal.mjs aynı metinden internet sayfasını üretir.
 * Metin değişirse NOTICE_V artırılır; oyuncular yeni metni bir kez daha görür.
 * Kurul'un 18/02/2026 tarihli 2026/347 sayılı ilke kararı: aydınlatma ile rıza ayrı metin ve ayrı beyan olmalı.
 */
export const NOTICE_V = 1;
export const NOTICE_DATE = '26.12.2026';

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
    { h: 'Arkadaş maçında', p: [
      'İşlenen veriler: takma adın, sancağın, rastgele üretilen oyuncu numaran, oda bilgisi, galibiyet ve mağlubiyet sayın, maç sonucu, bağlantı zamanı ve IP adresin. Gerçek ad, telefon ya da konum istenmez.',
      'Amaç: odayı kurmak, hamleleri rakibine iletmek ve sonucu kaydetmek. Hukuki sebep: istediğin hizmetin sunulması için zorunlu olması (KVKK m. 5/2-c).',
      'Oda açma ve kod deneme sayın, kötüye kullanımı önlemek için kısa süre tutulur. Hukuki sebep: meşru menfaat (KVKK m. 5/2-f).',
      'Takma adını ve sancağını aynı odadaki oyuncular görür.',
      'Bu veriler, barındırma hizmeti veren Supabase aracılığıyla Almanya (Frankfurt) sunucusunda tutulur; yani yurt dışına aktarılır.',
    ] },
    { h: 'Reklamlar', p: [
      'Reklamları Google AdMob gösterir. Google; IP adresi, cihaz ve reklam kimliği bilgileri, reklam etkileşimi ve tanılama verilerini yurt dışında da işleyebilir.',
      'Kişiselleştirilmiş reklam yalnızca 18 yaşından büyüksen ve ayrıca açık rıza verirsen gösterilir (KVKK m. 5/1).',
      'Rıza vermezsen ya da 18 yaşından küçüksen kişiselleştirilmemiş reklam gösterilir. Bu reklamların sunulması, sayılması ve sahteciliğin önlenmesi için de sınırlı cihaz verisi işlenir. Hukuki sebep: oyunu ücretsiz sunabilmekteki meşru menfaat (KVKK m. 5/2-f).',
    ] },
    { h: 'Ne kadar saklanır?', p: [
      'Odalar: son hareketten yaklaşık 5 dakika sonra silinir. Maç sonuçları: 90 gün. Kötüye kullanım sayaçları: yaklaşık 2 saat.',
      'Oyuncu numaran, takma adın ve galibiyet sayın: 30 gün çevrimiçi oynamazsan silinir.',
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
    { h: 'Playing with friends', p: [
      'Data processed: nickname, banner, a randomly generated player number, room details, win and loss counts, match result, connection time and IP address. We never ask for your real name, phone number or location.',
      'Purpose: to create the room, deliver moves to your opponent and record the result. Legal basis: necessary to provide the service you asked for (KVKK art. 5/2-c).',
      'The number of rooms you open and codes you try is kept briefly to prevent abuse. Legal basis: legitimate interest (KVKK art. 5/2-f).',
      'Players in the same room see your nickname and banner.',
      'This data is stored by our hosting provider Supabase on a server in Frankfurt, Germany, so it is transferred outside Türkiye.',
    ] },
    { h: 'Ads', p: [
      'Ads are served by Google AdMob. Google may process IP address, device and advertising identifiers, ad interactions and diagnostics, including outside Türkiye.',
      'Personalised ads are shown only if you are 18 or older and give separate explicit consent (KVKK art. 5/1).',
      'If you decline or are under 18, you see non-personalised ads. Limited device data is still processed to deliver and count them and to prevent fraud. Legal basis: legitimate interest in keeping the game free (KVKK art. 5/2-f).',
    ] },
    { h: 'How long is it kept?', p: [
      'Rooms: deleted about 5 minutes after the last activity. Match results: 90 days. Abuse counters: about 2 hours.',
      'Player number, nickname and win counts: deleted if you do not play online for 30 days.',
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
