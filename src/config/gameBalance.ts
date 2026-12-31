/**
 * OYUN DENGESİ: bütün kotalar, bedeller, süreler ve olasılıklar yalnızca burada durur.
 * Bir değeri değiştirince `npm run denge` ile bot maçlarını yeniden oynat ve sonucu karşılaştır.
 * Arkadaş maçını etkileyen bir değer değişirse multiplayer/match.ts içindeki PROTO da artırılmalı:
 * farklı kurallı iki telefon aynı odada oynayamaz.
 * Diyarların altın ve jokerleri data/realms.ts, devletlerin üstünlükleri data/banners.ts içindedir.
 */
import type { Category, Difficulty, Exam, GameLength, JokerKind, SiegePhase, Subject } from '../types';

type ByLevel<T> = Record<Difficulty, T>;

// ---------- maç ----------

/** Kısa maç bir molaya sığsın, uzun maç haritanın çoğunu fethetmeye yetsin. */
export const ROUNDS: Record<GameLength, number> = { short: 15, normal: 30, long: 50 };
/** Bir kale parası: ilk turda "kale mi, saldırı mı" kararı gerçek bir seçim olsun. */
export const START_GOLD = 200;
/** Küçük: asıl kazanç sorudan gelsin, geride kalan yalnızca bölge sayısı yüzünden kopmasın. */
export const INCOME_PER_REGION = 10;
/** Büyük şehir iki bölge değerinde ek gelir verir; haritada uğruna savaşılacak yerler oluşsun. */
export const CITY_INCOME = 20;
/** Tamamlanan diyarın bölgesi başına ek puan. Bölge 10 puan; 7 ek, dağınık yayılma yerine diyar bitirmeyi ödüllendirir. */
export const REALM_SCORE = 7;

// ---------- soru ve ödül ----------

/** Her modda ve her savaşta aynı: uzun soruyu da acele etmeden okumaya yeter. Süre uygulama arkadayken de işler (utils/clock.ts). Değişirse match.ts içindeki PROTO artırılır. */
export const DUEL_SECONDS = 30;
/** Arabistan ve Acem diyarının üstünlüğü: herkesin süresi aynıdır, bu diyarların sahibi bu kadar saniye önce cevaplamış sayılır; iki diyarı birden almak belirgin ama kesin olmayan bir üstünlüktür. */
export const EXTRA_TIME_PERK = 1;
/** Zor soru kolayın 2,5 katı öder: riskli soruyu göze almak (ör. seçkin birlik) buna değsin. */
export const REWARDS: ByLevel<number> = { easy: 100, medium: 150, hard: 250 };
/** Hız en fazla yarım ödül ekler: acele eden değil, bilen kazansın. */
export const SPEED_BONUS_MAX = 0.5;
/** Gedik sorusu yarım öder: fetih iki soruya çıkınca altın iki katına çıkmasın. */
export const PHASE_PAY: Record<SiegePhase, number> = { fort: 1, breach: 0.5, keep: 1, storm: 1, contest: 0.5 };
/** O tur savaşı olmayan ya da biten oyuncu da aynı soruyu aynı anda görür; bilirse savaşanın alacağının bu kadarını alır. */
export const BENCH_PAY = 0.5;
/** Üst üste doğru sayısı -> altın çarpanı. 4'ten sonra artmaz: öndeki oyuncu iyice kopmasın. */
export const STREAK_MULTIPLIER: [streak: number, multiplier: number][] = [[4, 1.5], [3, 1.3], [2, 1.15]];
/** Sorunun kolay ve orta çıkma olasılığı (kalanı zor). Kale belirgin biçimde zor; başkentte her adım bir öncekinden zor. */
export const QUESTION_MIX = {
  strong: { easy: 0.1, medium: 0.5 },
  breach: { easy: 0.42, medium: 0.43 },
  storm: { easy: 0.28, medium: 0.48 },
  contest: { easy: 0.33, medium: 0.45 },
  capital: { breach: { easy: 0.25, medium: 0.55 }, keep: { easy: 0.05, medium: 0.6 }, storm: { easy: 0, medium: 0.4 } },
};
/**
 * Bota saldıran oyuncunun kolay soru olasılığından düşülür. Bota karşı sonucu hız değil bilgi belirler (engine.ts: outpaced);
 * zor bot bu yüzden hızıyla değil, toprağını daha zor sorularla koruyarak zorlar. Yolculukta bölümün kendi değeri geçerlidir.
 */
export const BOT_GUARD_HARDER: ByLevel<number> = { easy: -0.1, medium: 0.14, hard: 0.33 };
/**
 * Biri en yakın rakibini `lead` kat geçerse saldırı soruları zorlaşır (kolay soru olasılığından `harder` düşülür).
 * İlk turlarda sayılmaz: devletler farklı büyüklükte başlar. Öndeki durdurulmaz ama yavaşlar: maç son turlara kadar açık kalır. Kural herkese aynıdır, bot öndeyse ona da uygulanır.
 * Botların öndekine topluca saldırması da denendi: savunan her doğruda altın kazandığı için öndekine yaradı, kullanılmadı.
 */
export const FRONT_RUNNER = { fromRound: 5, lead: 1.1, harder: 0.35 };

// ---------- eş zamanlı tur ----------

/**
 * Aynı yere saldıranlar (ve varsa sahibi) aynı soruları cevaplar. Çok bilen kazanır; eşitlikte toplam süresi kısa olan.
 * Boş bölgeyi kazanan doğrudan alır. Sahipli bölgede kazananın her doğrusu bir kuşatma adımıdır: başkent yarışla ucuza düşmez.
 */
export const CONTEST = { questions: 3 };
/**
 * Soru alanı seçme. Yarışta her yarışan birer sorunun alanını seçer, kalanını oyun belirler (iki kişide: sen, rakip, oyun).
 * Kale ya da başkent savunan ilk sorunun alanını seçer; sıradan toprakta seçim yoktur ki tur uzamasın. Süre dolarsa oyun belirler.
 */
export const PICK_SECONDS = 8;
/** Bot, devletinin uzman olduğu (ek altın getiren) alanı bu olasılıkla seçer; yoksa rastgele. */
export const BOT_PICK_EXPERT: ByLevel<number> = { easy: 0, medium: 0.4, hard: 0.7 };
/** Yarışta süre sonucu belirler. Bot, soruyu okuyan bir insan kadar sürede cevaplar (saniye, en az–en çok). */
export const BOT_CONTEST_SECONDS: ByLevel<[number, number]> = { easy: [6, 11], medium: [5, 10], hard: [4, 8.5] };
/** Arkadaşın emrini verdiyse seni bu kadar saniye bekler; süre dolarsa o turu pas geçersin. */
export const ORDER_SECONDS = 60;
/** Arkadaş maçında sonuç ekranı bu kadar saniye sonra kendiliğinden kapanır; herkes o savaşın bitmesini bekliyor. */
export const RESULT_SECONDS = 30;
/** Arkadaş maçında karar istemeyen sonuç kartı bu kadar sonra kendiliğinden kapanır: sıradaki soru iki ekrana da aynı anda gelsin. */
export const NEXT_SECONDS = 10;
/** Sorum hazır ama öteki telefon hâlâ görüntü oynatıyorsa en çok bu kadar (ms) beklenir, sonra soru açılır. */
export const GATE_MS = 15_000;
/**
 * Arkadaş maçında oyalayan ya da kopan oyuncu maçı kilitlemesin: süresi üstüne grace saniye geçince koltuğuna bot oturur.
 * Oyuncu dönünce yerini geri alır; ama en çok max kez, sonra maçı bot tamamlar. Emir süresi iki kez üst üste dolan
 * telefon (skips) koltuğunu kendisi bota bırakır ve dokununca geri alır.
 */
export const TAKEOVER = {
  grace: 25, // emir, başkent, alan ve gedik kararı: olağan süresinin üstüne
  answer: 8, // soru: iki ekranda da açıldıktan sonraki süresinin üstüne
  scenes: 25, // sorum açılacak ama ekranı hâlâ önceki olayları oynatan telefona tanınan pay
  away: 2, // uygulamadan çıktığını bildirenin sorusu, süresi dolunca beklenmez
  awayOrder: 30, // uygulamadan çıkanın emri
  max: 10, skips: 2,
};
/** Soruyu okumadan verilen cevap en az bu kadar sürmüş sayılır (ms): hız altını ve eşitlik, insanca olmayan bir süreyle kazanılmaz. */
export const MIN_ANSWER_MS = 1000;
/** Emirlerin açıldığı kartın ekranda kalması (ms): başlangıç + oyuncu başına, en çok max. */
export const REVEAL = { baseMs: 1300, perPlayerMs: 350, maxMs: 3000 };

// ---------- kuşatma ----------

/**
 * Başkent üç doğru ister: gedik, iç kale (bu kalkan) ve taht. Normal bölge iki doğru ister.
 * Kırılan iç kale onarılmaz: yarım kalan kuşatma sonraki turda kaldığı yere yakın sürer.
 */
export const CAPITAL_SHIELDS = 2;
/** Seçkin birlikle alınan yer bir kez fazladan dayanır; zor soruyu göze almanın karşılığı. */
export const GARRISON_SHIELDS = 2;
/**
 * Başkente saldırmadan önce çevresi sarılmalı: ona komşu en az `neighbors` bölge saldıranın olmalı
 * (daha az komşusu olan başkentte hepsi). Yolu tek hamlede açılmasın, savunan hazırlanabilsin.
 */
export const CAPITAL_SIEGE = {
  neighbors: 3, // 2 ile ortalama oyuncu ilk başkenti kalabalık maçta 6. turda alıyordu
  /** Kuşatma parası. Gedik açık kaldıkça yeniden ödenmez. 500 denendi: sonucu değiştirmedi, yalnızca bekletti. */
  cost: 300,
  /** Başkenti alan ordu bu kadar tur saldıramaz; kale dikebilir. Fetheden hemen ikinci başkente yürüyemesin. */
  restTurns: 1,
};
/**
 * Başkentler arasındaki en az bölge adımı. Az kişilik maçta harita boştur, devletler daha da uzak başlar (few: en çok 3 devlet).
 * historic: devletin kendi tarihî toprağındaki başkenti (Paris ile Viyana arası 2 adımdır; ikisinden biri kendi başka toprağına geçer).
 * chapter: yolculuğun haritası küçüktür; seat: bölümün hazır yerleri. Yer kalmazsa sınır kendiliğinden bir adım iner.
 */
export const CAPITAL_GAP = { few: 5, many: 4, historic: 3, chapter: 3, seat: 2 };
/** Başkentin en az bu kadar komşusu olur: köşedeki başkent iki bölgeyle sarılıp erkenden düşüyordu. */
export const CAPITAL_ROOM = 3;
/** Düşen başkentin hazinesinden alana geçen pay. Üst sınır kuşatma parasını aşmaz: başkent almak para kazanma yolu olmasın. */
export const CAPITAL_LOOT = { share: 0.5, max: 300 };
/** Ortalama bir soru ödülü kadar: bölgeyi almak genelde daha iyi, ama yağma da boş hamle değil. */
export const RAID_GOLD = 150;

// ---------- kale ----------

/** İki-üç tur geliri. Ucuz olsa her tur kale dikilir, pahalı olsa kimse dikmezdi. */
export const FORTRESS_COST = 200;
export const FORTRESS_DISCOUNT = 50; // indirimli diyar başına
export const FORTRESS_MIN = 50; // indirimler üst üste binse de kale bedavaya gelmez
/**
 * Aynı anda ayakta durabilecek kale sayısı: base + her perRegions bölgeye 1, en çok max.
 * Sınırsızken her yer kaleye dönüp maçı kilitleyebiliyordu. 2 kale en baştan başkenti ve bir sınır
 * bölgesini korur; 6 bölgede 1 artış büyüyen devleti yeni sınırıyla baş başa bırakmaz; 6 tavanı lideri dokunulmaz yapmaz.
 * Yıkılan ya da kaybedilen kalenin hakkı geri gelir. Bölge kaybedince fazla kalan kale yıkılmaz, yalnızca yenisi dikilemez.
 */
export const FORT_QUOTA = { base: 2, perRegions: 6, max: 6 };

// ---------- geri çekilme (soruyu pas geçme) ----------

/**
 * Saldıran, bilmediği soruda geri çekilebilir. Bedeli: tur biter ve bu hak eksilir.
 * Kazancı: doğru cevap serisi ve daha önce açtığı gedik bozulmaz.
 * Maç uzunluğuyla artar ama yaklaşık 15 turda 1'i geçmez: her zor soruda kaçış yolu olmasın.
 */
export const RETREATS: Record<GameLength, number> = { short: 1, normal: 2, long: 3 };

// ---------- jokerler ----------

export const JOKERS: JokerKind[] = ['fifty', 'time', 'swap', 'double', 'catapult'];
export const DUEL_JOKERS = ['fifty', 'time', 'swap', 'double'] as const;
/** Yolculukta kaybeden oyuncunun reklam izleyip bölüme yeniden başlarken aldığı ek jokerler. */
export const HELP_JOKERS = { fifty: 1, time: 1, double: 1 } as const;
/** Yeni oyuncu her jokeri ilk maçında tanısın. Mancınık kaleyi tek hamlede yıktığı için hediye edilmez. */
export const START_JOKERS: Record<JokerKind, number> = { fifty: 2, time: 1, swap: 1, double: 1, catapult: 0 };
/** Yaklaşık bir soru ödülü. Mancınık bir kaleden pahalı: kaleyi parayla yıkmak dikmekten ucuz olmamalı. */
export const JOKER_PRICES: Record<JokerKind, number> = { fifty: 150, time: 120, swap: 150, double: 180, catapult: 350 };
export const TIME_JOKER_SECONDS = 8;
/** Diyar jokerleri bu kadar turda bir gelir; kısa maçta bile en az 4-5 hediye demek. */
export const JOKER_EVERY = 3;

// ---------- botlar ----------

/** Botun soruyu bilme olasılığı: [bot seviyesi][soru zorluğu]. Zor bot bile her şeyi bilmez. */
export const BOT_ACCURACY: ByLevel<ByLevel<number>> = {
  easy: { easy: 0.82, medium: 0.63, hard: 0.41 },
  medium: { easy: 0.94, medium: 0.76, hard: 0.55 },
  hard: { easy: 0.97, medium: 0.89, hard: 0.75 },
};
/**
 * Botun kuşatma aklı (hedef puanına eklenir; boş toprak 1,5 puandır). Kolay bot bunları düşünmez.
 * relief: başkentini saran bölgeyi geri almak; ring: rakip başkentin çevresinde yer tutmak; crown: çevresi sarılmış başkente yürümek.
 */
export const BOT_SIEGE: ByLevel<{ relief: number; ring: number; crown: number }> = {
  easy: { relief: 0, ring: 0, crown: 0.5 }, medium: { relief: 1.2, ring: 0.5, crown: 1 }, hard: { relief: 2.5, ring: 1.2, crown: 2.5 },
};
/**
 * Sahibi sefere çıkmış toprağı kimse korumaz; saldıranın bilmesi yeter. Bot böyle bir yere saldırırken bilme şansı bu oranla çarpılır:
 * yoksa her tur sefere çıkan oyuncunun toprağı, eskiden kendi cevabıyla koruduğundan çok daha hızlı erirdi.
 */
export const BOT_RAID_KNOWS: ByLevel<number> = { easy: 0.3, medium: 0.27, hard: 0.22 };
/** Botun cevap süresi (saniye, en az–en çok). Aralık geniş: aynı bot her soruda aynı hızda olmasın. */
export const BOT_ANSWER_SECONDS: ByLevel<[number, number]> = { easy: [5, 10], medium: [3.3, 7.8], hard: [2.3, 5.8] };
/** Ek süre üstünlüğünün bota çevrimi: her saniye bilme şansını bu kadar artırır. */
export const BOT_EXTRA_SECOND_ACCURACY = 0.015;
/** Bot, bölgeyi alacağı son soruda bu kadar saniye kısalmış gibi oynar; oyuncunun savunma şansı düşmesin. */
export const BOT_STORM_SECONDS = 4;
/** Hamle seçmeden önceki bekleme (ms). Zor bot daha kararlı görünür. */
export const BOT_DECIDE_MS: ByLevel<[number, number]> = { easy: [1700, 2800], medium: [1200, 2100], hard: [800, 1500] };
/** Bu sayıdan fazla bot varsa beklemeler kısalır; altı kişilik maçta sıra gecikmesin. */
export const BOT_DECIDE_FULL_SPEED = 3;
/** Botun elinde tutmak istediği joker sayısı; fiyatı oyuncununkiyle aynı. */
export const BOT_STOCK: ByLevel<{ swap: number; catapult: number }> = {
  easy: { swap: 0, catapult: 0 }, medium: { swap: 1, catapult: 1 }, hard: { swap: 2, catapult: 1 },
};
/** Parası ve kotası varken kale dikme olasılığı. */
export const BOT_BUILD_CHANCE: ByLevel<number> = { easy: 0.12, medium: 0.2, hard: 0.28 };
/** Bilemeyeceği soruda, koruyacak serisi ya da gediği varsa geri çekilme olasılığı. Kolay bot bunu çoğu kez akıl etmez. */
export const BOT_RETREAT_CHANCE: ByLevel<number> = { easy: 0.2, medium: 0.45, hard: 0.7 };

// ---------- rakibin sırasını izleme ----------

/**
 * Rakibin cevap süresi ekranda bu oranla kısaltılarak oynar (gerçek süre sonucu belirler).
 * Çok rakip varsa daha da kısalır ki sıra sana makul sürede gelsin; alt ve üst sınır gerilimi korur.
 */
export const WATCH = {
  speed: 0.65,
  fullRivals: 1.5, // bu kadar rakibe dek tam süre; fazlasında fullRivals / rakip sayısı kadar
  minMs: 1200,
  maxMs: 6000,
  marchCreditMs: 600, // birliğin yürüyüşü düşünme süresinin bu kadarından düşülür; sıra uzamasın
  verdictMs: 1100, // "Doğru / Yanlış" yazısının ekranda kalması
};
/** Kendi düellomda cevabımdan sonra rakibin cevabını bekleme (ms): sonuç hiç bir zaman anında gelmez, ama uzamaz da. */
export const DUEL_WAIT = { minMs: 900, maxMs: 2800 };
/**
 * Cevabın açıklanışı (ms). suspense: dokunuştan renge kadar en az bekleme. truth: yanlışta doğru şıkkın yanması.
 * right / wrong: sonuç kartı ve "Devam" gelmeden önce şıkların ekranda kaldığı süre. Ekrana dokunan beklemez.
 */
export const ANSWER_SHOW = { suspenseMs: 900, truthMs: 700, rightMs: 1900, wrongMs: 2700 };
/** Düello sahnesi (ms): ara sorudaki kılıç çarpışması ve savaşı bitiren son hücum. Ekrana dokunan beklemez. */
export const DUEL_SCENE = { clashMs: 1500, finalMs: 2600 };

// ---------- Fetih Yolculuğu ----------

export interface JourneyLevel {
  rounds: number;
  retreats: number;
  bots: number;
  botLevel: Difficulty; // strateji ve cevap hızı: zor bot hedefini seçer, kaleyi doğru yere diker, joker biriktirir
  /** Botun kolay, orta ve zor soruyu bilme olasılığı. Her bölümde bir öncekinden yüksek olmalı. */
  knows: ByLevel<number>;
  /** Kolay soru olasılığından düşülür (eksi değer kolaylaştırır). */
  harder: number;
}

/**
 * Her bölüm bir öncekinden yalnızca birkaç adım zor: önce yeni rakip, sonra daha bilgili bot. Sorular bütün bölümlerde her konudan karışık gelir.
 * İlk bölüm öğretici: tek rakip, kısa maç. Son bölümde bilgi az artar ama strateji ve hız zor bota çıkar;
 * rakip sayısı bu yüzden 3: ölçümde 5 usta rakibe karşı ortalama oyuncu yirmi maçta bir kazanıyordu.
 */
export const JOURNEY_LEVELS: Record<string, JourneyLevel> = {
  ortadogu: { rounds: 12, retreats: 2, bots: 1, botLevel: 'easy', knows: { easy: 0.78, medium: 0.58, hard: 0.36 }, harder: -0.17 },
  horasan: { rounds: 14, retreats: 2, bots: 2, botLevel: 'easy', knows: { easy: 0.83, medium: 0.64, hard: 0.42 }, harder: -0.08 },
  anadolu: { rounds: 16, retreats: 2, bots: 2, botLevel: 'medium', knows: { easy: 0.86, medium: 0.68, hard: 0.46 }, harder: 0 },
  kuzey: { rounds: 18, retreats: 2, bots: 3, botLevel: 'medium', knows: { easy: 0.89, medium: 0.72, hard: 0.5 }, harder: 0.05 },
  avrupa: { rounds: 22, retreats: 2, bots: 4, botLevel: 'medium', knows: { easy: 0.92, medium: 0.75, hard: 0.54 }, harder: 0.1 },
  cihan: { rounds: 30, retreats: 2, bots: 3, botLevel: 'hard', knows: { easy: 0.95, medium: 0.8, hard: 0.6 }, harder: 0.2 },
};
/** Yıldızlar: kazanmak 1; en yakın rakibin puanının bu katına ulaşmak 2 ve 3. Bölümü tekrar oynamanın nedeni. */
export const STAR_LEAD: [two: number, three: number] = [1.5, 2.2];

// ---------- sıralama ve haftalık ödül ----------

/**
 * Puan yalnızca gerçek kişilerle oynanan maçtan gelir ve sunucuda hesaplanır: docs/sunucu/0002-oda-ve-siralama.sql ve 0004-saglamlastirma.sql.
 * Buradaki sayılar ekrandaki açıklama içindir; schema.test.ts ikisinin aynı olduğunu denetler.
 * Kazanmak kaybetmenin en az 3 katı verir; maçı bitiren kaybeden de eli boş dönmez ki yarıda bırakmasın.
 */
export const RANKED = {
  win: 20,
  perRival: 10,
  loss: 10,
  length: { short: 1, normal: 1.5, long: 2 } satisfies Record<GameLength, number>,
  sameRivalPerDay: 3, // iki arkadaş birbirini yenerek tabloyu dolduramasın
  matchesPerDay: 20,
  minMinutes: { short: 4, normal: 8, long: 12 } satisfies Record<GameLength, number>, // bundan kısa süren maç puan getirmez
};
export const rankedPoints = (length: GameLength, players: number, won: boolean) =>
  Math.round((won ? RANKED.win + RANKED.perRival * (players - 1) : RANKED.loss) * RANKED.length[length]);
/**
 * Çevrimiçi maçta günlük hak. KAPALI. Haklar sunucuda sayılır (docs/sunucu/0007-gunluk-hak.sql); buradaki sayılar yalnız bilgidir, test eşitliği denetler.
 * Açmak için: 0007 sunucuya uygulanır, enabled burada true olur, güncelleme yayılınca sunucudaki anahtar açılır.
 */
export const QUOTA = { enabled: false as boolean, free: 3, extra: 3 };
/**
 * Haftalık ilk üçün hazine sandığı: birinci, ikinci ve üçüncü, dört düello jokerinin her birinden kaçar tane alır.
 * Yalnızca bota karşı maçta ve yolculukta kullanılır; gerçek rakibe karşı üstünlük sağlamaz.
 */
export const WEEKLY_CHEST: [number, number, number] = [3, 2, 1];
/** Bir maçta sandıktan en çok bu kadar joker çıkar: ödül sevindirsin ama bölümü tek başına kazandırmasın. */
export const CHEST_PER_MATCH = 3;

// ---------- açık oda ----------

/**
 * Saniye. autoStart: ikinci oyuncu gelince maç kendiliğinden başlar, ev sahibi beklemeden de başlatabilir.
 * takeover: ev sahibi başlatmadıysa sıradaki oyuncu başlatır (sunucu 30 saniyeden önce izin vermez).
 */
export const OPEN_ROOM = { autoStart: 20, takeover: 34 };

// ---------- sınav modu ----------

/**
 * Genel sorularda alanların gelme ağırlığı (düello, yolculuk ve arkadaş maçı): 1'den büyük olan daha sık gelir.
 * Tarih ve sanat dosyaları kalabalıktır; ağırlıksız bırakılınca maç tarih sınavına dönüyordu. Değişirse PROTO artırılır.
 */
export const CATEGORY_WEIGHTS: Record<Category, number> = { history: 0.6, art: 0.75, sports: 0.9, geography: 1.1, science: 1.2, general: 1.25 };

/** Sınav soruları daha uzundur: yarışta bot da okumak için bu kadar saniye fazla harcar. */
export const BOT_EXAM_READ_SECONDS = 2;
/** Derslerin gelme ağırlığı: sınavdaki yeri ve dersin soru sayısı birlikte gözetilir. Türkçe ve matematik sınavdakinden seyrektir; soruları azdır, 30 saniyede çözülecek olanları sorulur. */
export const EXAM_WEIGHTS: Record<Exam, Partial<Record<Subject, number>>> = {
  kpss: { tarih: 27, cografya: 18, vatandaslik: 16, guncel: 8, turkce: 9, matematik: 8 },
  tyt: { tarih: 12, cografya: 10, turkce: 8, matematik: 7, felsefe: 5, din: 4, fizik: 6, kimya: 6, biyoloji: 6 },
  ayt: { edebiyat: 24, tarih: 16, cografya: 14, felsefe: 7, fizik: 9, kimya: 9, biyoloji: 9, matematik: 5 },
};
/** Sınavda spor dersi yoktur: spor uzmanı devletin bonusu bu kategoride işler. */
export const EXAM_SPORTS_AS: Category = 'general';
