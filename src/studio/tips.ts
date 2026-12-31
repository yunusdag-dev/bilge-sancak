/**
 * Yükleniyor ekranındaki tüyolar. Hepsi oyunun gerçek kurallarıdır; sayılar gameBalance.ts'ten gelir, kural değişince metin de değişir.
 * Sıra telefonda karıştırılıp saklanır: oyuncu listeyi bitirmeden aynı tüyoyu ikinci kez görmez.
 */
import { CAPITAL_SIEGE, CONTEST, DUEL_SECONDS, FORTRESS_COST, FORT_QUOTA, JOKER_EVERY, RAID_GOLD, STREAK_MULTIPLIER, TIME_JOKER_SECONDS } from '../config/gameBalance';
import type { Lang } from '../types';

export const TIPS: Record<Lang, string>[] = [
  { tr: 'Bir bölgeyi almak için önce surunda gedik aç, sonra ikinci soruyu bil.', en: 'To take a region, breach its wall first, then answer a second question.' },
  { tr: 'Arka arkaya doğru cevap verdikçe kazandığın altın artar.', en: 'Correct answers in a row earn you more gold.' },
  { tr: 'Zor sorular daha çok altın getirir.', en: 'Hard questions pay more gold.' },
  { tr: 'Her devletin kendine özgü bir gücü var. Seninkini iyi kullan.', en: 'Every realm has a power of its own. Use yours well.' },
  { tr: 'Hızlı ve doğru cevap, ödülüne hız altını ekler.', en: 'A quick correct answer adds speed gold to your reward.' },
  { tr: `Üst üste ${STREAK_MULTIPLIER[0][0]} doğru, altın çarpanını en yükseğe çıkarır.`, en: `${STREAK_MULTIPLIER[0][0]} correct answers in a row bring the gold multiplier to its peak.` },
  { tr: `Her soruda ${DUEL_SECONDS} saniyen var. Acele etme, şıkların hepsini oku.`, en: `You have ${DUEL_SECONDS} seconds for every question. Take your time and read all the options.` },
  { tr: 'Bir diyarın bütün bölgelerini topla: ek altın ve özel bir üstünlük kazan.', en: 'Hold every region of a land to earn extra gold and a special advantage.' },
  { tr: 'Büyük şehirler her tur ek altın getirir. Onları erken almaya bak.', en: 'Great cities bring extra gold every round. Try to take them early.' },
  { tr: `Kale dikmek ${FORTRESS_COST} altındır, bazı diyarlar bunu ucuzlatır.`, en: `A fortress costs ${FORTRESS_COST} gold, and some lands make it cheaper.` },
  { tr: 'Kaleyi sınırına ve geçitlere dik: en çok orada işe yarar.', en: 'Build fortresses on your borders and passes, where they matter most.' },
  { tr: `Her ${FORT_QUOTA.perRegions} bölge sana bir kale hakkı daha verir.`, en: `Every ${FORT_QUOTA.perRegions} regions let you hold one more fortress.` },
  { tr: 'Mancınık, bir kaleyi tek hamlede yıkar.', en: 'A catapult brings down a fortress in one move.' },
  { tr: `Başkente saldırmadan önce çevresini sar: komşu ${CAPITAL_SIEGE.neighbors} bölge senin olmalı.`, en: `Surround a capital before you attack it: ${CAPITAL_SIEGE.neighbors} neighbouring regions must be yours.` },
  { tr: `Başkent kuşatması ${CAPITAL_SIEGE.cost} altın ister. Hazineni önceden doldur.`, en: `Besieging a capital costs ${CAPITAL_SIEGE.cost} gold. Fill your treasury first.` },
  { tr: 'Başkent üç adımda düşer: gedik, iç kale ve taht.', en: 'A capital falls in three steps: breach, keep and throne.' },
  { tr: 'Kendi başkentinin komşu bölgelerini koru. Çevren sarılmadan kimse başkentine yürüyemez.', en: 'Guard the regions around your capital. No one can march on it until it is surrounded.' },
  { tr: 'Bilmediğin soruda geri çekilebilirsin: serin ve açtığın gedik bozulmaz.', en: 'You can retreat from a question you do not know: your streak and your breach stay.' },
  { tr: `Gediği açtıktan sonra yağmala ve çekil dersen ${RAID_GOLD} altın alırsın, bölge sahibinde kalır.`, en: `After a breach you can raid and withdraw for ${RAID_GOLD} gold; the region stays with its owner.` },
  { tr: 'Seçkin Birlik zor soru sorar, ama çok altın verir ve aldığın yer korunaklı olur.', en: 'Elite Troops bring a hard question, but pay well and leave the region guarded.' },
  { tr: 'Jokerler Divan’daki Pazar’dan altınla alınır.', en: 'Buy jokers with gold at the Market in the Council.' },
  { tr: '%50 Eleme, iki yanlış şıkkı siler.', en: 'Fifty-Fifty removes two wrong options.' },
  { tr: `Kum Saati, sorunun süresine ${TIME_JOKER_SECONDS} saniye ekler.`, en: `The Hourglass adds ${TIME_JOKER_SECONDS} seconds to the question.` },
  { tr: 'Çift Altın jokerini iyi bildiğin bir soruda kullan: ödülün ikiye katlanır.', en: 'Play Double Gold on a question you know well: your reward doubles.' },
  { tr: 'Soruyu sevmedin mi? Soru Değiştir jokeri yenisini getirir.', en: 'Do not like the question? Swap brings you a new one.' },
  { tr: `Bazı diyarları tamamlarsan ${JOKER_EVERY} turda bir joker hediye gelir.`, en: `Completing certain lands brings a free joker every ${JOKER_EVERY} rounds.` },
  { tr: `İki ordu aynı yere yürürse yarış başlar: ${CONTEST.questions} soruda çok bilen kazanır, eşitlikte hızlı olan.`, en: `When two armies march on the same place, a race begins: over ${CONTEST.questions} questions the one who knows more wins, and speed breaks ties.` },
  { tr: 'Savaşmadığın turda da ortak soruyu bil: altın kazanırsın.', en: 'Answer the shared question even when you are not fighting: it earns you gold.' },
  { tr: 'Devletinin uzman olduğu alandaki sorular sana fazladan altın verir.', en: 'Questions in your realm’s field of expertise pay you extra gold.' },
  { tr: 'Haritadaki hava, seferinin nasıl gittiğini söyler.', en: 'The weather on the map tells you how your campaign is going.' },
  { tr: 'Telefonun ısınıyorsa Ses ve Görüntü’den Performans Modu’nu aç.', en: 'If your phone runs hot, turn on Performance Mode in the sound and display settings.' },
  { tr: 'KPSS, TYT ve AYT sorularıyla oynayarak sınava da hazırlanabilirsin.', en: 'You can also practise for Turkish exams by playing with KPSS, TYT and AYT questions.' },
];

const KEY = 'bilge-sancak-tuyolar';
/** Sıradaki tüyo. Liste bitince yeniden karışır; yeni turun ilki, az önce görülen olmaz. */
export function nextTip(random = Math.random): number {
  let queue: number[] = [];
  let last = -1;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { queue?: unknown; last?: unknown };
    if (Array.isArray(kept.queue)) queue = [...new Set(kept.queue)].filter((n): n is number => Number.isInteger(n) && n >= 0 && n < TIPS.length);
    if (Number.isInteger(kept.last)) last = kept.last as number;
  } catch { /* bozuk kayıt: baştan karışır */ }
  if (!queue.length) {
    queue = TIPS.map((_, i) => i);
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    if (queue[0] === last) queue.push(queue.shift()!);
  }
  const tip = queue.shift()!;
  try { localStorage.setItem(KEY, JSON.stringify({ queue, last: tip })); } catch { /* saklanamazsa yalnızca rastgele olur */ }
  return tip;
}
