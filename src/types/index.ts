export type Lang = 'tr' | 'en';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Category = 'history' | 'geography' | 'general' | 'science' | 'sports' | 'art';
/** Sınav modu: sorular yalnızca bu sınavın derslerinden gelir. Yoksa genel mod. */
export type Exam = 'kpss' | 'tyt' | 'ayt';
/** Genel dışındaki soru türleri: sınavlar ve Genç Bilge (ortaokul-lise düzeyi). */
export type Kind = Exam | 'genc';
export type Subject = 'tarih' | 'cografya' | 'vatandaslik' | 'guncel' | 'felsefe' | 'din' | 'edebiyat' | 'fizik' | 'kimya' | 'biyoloji' | 'turkce' | 'matematik';
/** Oyuncunun seçebildiği soru alanı: genel modda kategori, sınav modunda ders. */
export type Field = Category | Subject;
export type GameMode = '1v1' | '1v2' | '1v3' | '1v4' | '1v5';
export type GameLength = 'short' | 'normal' | 'long';
/** fifty, time, swap, double düelloda; catapult kaleye saldırırken kullanılır. */
export type JokerKind = 'fifty' | 'time' | 'swap' | 'double' | 'catapult';
export type DuelJoker = Exclude<JokerKind, 'catapult'>;
/** Kuşatmanın aşaması: önce varsa kale, sonra surda gedik, en son bölge. */
export type SiegePhase = 'fort' | 'breach' | 'keep' | 'storm' | 'contest'; // keep: yalnızca başkentte, gedik ile son hücum arasındaki iç kale; contest: aynı yere saldıranların yarışı
/** Gedik açıldıktan sonra: hücum, seçkin birlik (zor soru, alınan yer korunaklı olur) veya yağmalayıp çekilme. */
export type Tactic = 'assault' | 'elite' | 'raid';

export type QuestionRegion = 'ortadogu' | 'horasan' | 'anadolu' | 'kuzey' | 'avrupa' | 'dunya';
export interface Question {
  id: string;
  category: Category;
  difficulty: Difficulty;
  lang: 'tr';
  question: string;
  options: string[]; // 4 şık
  correctIndex: number;
  explanation?: string;
  region?: QuestionRegion; // sorunun ait olduğu bölge; yalnız bilgi, seçimi etkilemez
  source?: string; // cevabın denetlendiği ansiklopedi maddesi
  v?: number; // pakete eklendiği sürüm (yoksa 1)
  subject?: Subject; // yalnızca sınav modunda: dersi
  exams?: Exam[]; // yalnızca sınav modunda: çıktığı sınavlar
  x?: number; // emekliye ayrıldığı sürüm; eski sürümle oynanan maç için dosyada kalır
}


/** Devlete özel bonus: her devletin bir uzmanlık kategorisi ve bir üstünlüğü vardır. */
export interface StatePerk {
  name: Record<Lang, string>;
  category: Category; // uzmanlık kategorisi
  categoryBonus: number; // o kategoride ek altın (0.6 = %60)
  joker?: JokerKind; // oyuna bununla başlar, jokerEvery turda bir yenisi gelir
  jokerEvery?: number;
  gold?: number; // her tur ek altın
  seconds?: number; // sorularda ek süre
  fortDiscount?: number; // kale indirimi
  /** İlk bu kadar fethinde komşu bir boş bölge de katılır: 2, 3, 4, 5 ve 6 kişilik maçta */
  vassals?: [two: number, three: number, four: number, five: number, six: number];
  defenceSeconds?: number; // savunurken bu kadar saniye önde sayılır
}

export interface Banner {
  id: string;
  name: Record<Lang, string>;
  short: Record<Lang, string>; // dar oyuncu kartları için
  color: string; // ana renk
  dark: string; // kenar / gölge
  accent: string; // vurgu
  /** Haritada toprağın ve sınırının rengi; verilmezse `color` ve `dark`. Zemine karışan devletler için ayrı seçilir. */
  field?: string; ink?: string;
  years: string;
  home: string; // tarihî başkent (bölge id)
  lands: string[]; // tarihî başkenti seçerse elinde olan ata toprakları
  duelLands?: string[]; // iki kişilik maçta lands yerine bunlar: 1v1'de bölge katılması olmadığı için denge buradan kurulur
  track: number; // music.ts içindeki parça
  perk: StatePerk;
}

export interface Region {
  id: string;
  name: Record<Lang, string>;
  realm: string; // ait olduğu diyar (bonus grubu)
  d: string; // Gerçek SVG path (Natural Earth il sınırları)
  cx: number; // etiket ve ikon merkezi
  cy: number;
  neighbors: string[];
}

export interface RegionState {
  owner: string | null; // oyuncu id, null = tarafsız
  shields: number;
  hasFortress: boolean;
  isCapital: boolean;
  breach?: string | null; // surda gediği olan oyuncu; bölgeyi tek doğru cevapla alabilir
}

export interface Player {
  id: string;
  bannerId: string;
  isBot: boolean;
  botLevel?: Difficulty;
  gold: number;
  alive: boolean;
  capitalId: string | null;
  jokers: Record<JokerKind, number>;
  streak: number; // üst üste doğru cevap serisi
  conquests: number; // toplam fethedilen bölge
  retreats: number; // kalan geri çekilme hakkı
  restUntil?: number; // başkent alan ordu bu turun sonuna dek saldıramaz
}

/** Bir turun gizli emri. Herkes verince emirler aynı anda açılır (utils/round.ts). */
export type Order =
  | { type: 'attack'; regionId: string; catapult?: boolean }
  | { type: 'build'; regionId: string }
  | { type: 'pass' };

/** Açılan emirlerden doğan savaş ve nerede kaldığı. Turun bütün savaşları birlikte, ortak sorularla ilerler (utils/round.ts). */
export interface Battle {
  regionId: string;
  attackers: { id: string; fromId: string }[]; // birden fazlaysa üç soruluk yarış
  capital: boolean; // aynı soruda en son işlenir
  guard: boolean; // sahibi bu tur sefere çıkmadı: soruyu cevaplayıp yerini korur
  stage: number; // sıradaki soru bu savaşın kaçıncı sorusu
  siege: boolean; // kaleyle başladı
  tactic?: Tactic; // gedikten sonraki karar
  score?: Contest['score']; // yalnızca yarışta
}

/** Turun ortak soruları: saldıran herkes aynı anda aynı soruyu görür. */
export interface Volley {
  seed: number;
  n: number; // turun kaçıncı ortak sorusu
  fields: Field[]; // bu tur seçilmiş alanlar; bir alan iki kez seçilemez
}
/** Aynı soruyu başka bir savaşta cevaplayan. knew yalnızca sonuç açıklanınca dolar. */
/** Soruyu benimle aynı anda gören başka biri. regionId: savaştığı yer; o tur savaşmıyorsa yok. ms: botun cevap süresi. said: cevabını verdi. */
export interface Peer { id: string; regionId?: string; knew?: boolean; ms?: number; said?: boolean }

export type GamePhase = 'pickCapital' | 'play' | 'ended';

export interface GameState {
  mode: GameMode;
  chapter?: string; // Fetih Yolculuğu bölümü; yoksa düello ya da arkadaş maçı
  exam?: Kind; // soru türü: sınav ya da Genç Bilge; yoksa genel sorular
  report?: Partial<Record<Subject, [asked: number, correct: number]>>; // sınav modunda oyuncunun ders karnesi
  players: Player[];
  regions: Record<string, RegionState>;
  currentPlayer: number; // yalnızca başkent seçilirken sıra vardır
  orders: Record<string, Order>; // bu tur emrini veren insanlar
  battles?: Battle[]; // emirler açıldı, süren savaşlar; yoksa emir bekleniyor
  volley?: Volley;
  bouts?: DuelState[]; // ekrandaki soruyu cevaplayan botların savaşları; insanlar da cevaplayınca birlikte işlenir
  taken?: { id: string; regionId: string }[]; // bu turun fetihleri
  front?: string | null; // emirler açılırken önde olan oyuncu; tur boyunca değişmez
  round: number;
  maxRounds: number;
  phase: GamePhase;
  winnerId: string | null;
  chestJokers?: number; // bu maçta hazine sandığından alınan joker sayısı
  adJokers?: number; // bu maçta reklamla alınan joker sayısı
  usedQuestionIds: string[];
  slots?: number[]; // cevaplanan son iki sorunun doğru şık yeri (turn.ts: breakRun)
  log: string[];
  simulated?: boolean; // denge ölçümü: yalnızca botlar kalsa da maç sürer
}

export type DuelOutcome =
  | 'captured'
  | 'capitalFell'
  | 'fortressBroken'
  | 'breached'
  | 'shieldDown'
  | 'repelled'
  | 'retreated'
  | 'contest'
  | 'failed';

export interface AnswerResult {
  correct: boolean;
  timeMs: number;
  choice: number | null; // arkadaş maçında hep null: işaretlenen şık karşı telefona gönderilmez
  passed?: boolean; // saldıran soruyu pas geçip geri çekildi
}

export interface DuelResult {
  outcome: DuelOutcome;
  attackerWins: boolean;
  gold: Record<string, number>; // oyuncu id -> kazanılan altın
  bonus?: Record<string, number>; // seri bonusu, oyuncu id -> altın
}

/** Arkadaş maçında her insanın kendi süresi, jokerleri ve cevabı. */
export interface DuelSide {
  seconds: number;
  removed: number[];
  used: DuelJoker[];
  answer: AnswerResult | null;
}

export interface DuelState {
  attackerId: string;
  defenderId: string | null;
  regionId: string;
  fromId: string;
  stage: number; // bu hamledeki kaçıncı soru
  phase: SiegePhase;
  tactic?: Tactic;
  siege: boolean; // kaleli bölgeye saldırı
  seconds: number;
  removed: number[]; // %50 jokeriyle elenen şıklar
  used: DuelJoker[]; // bu soruda kullanılan jokerler
  question: Question;
  botResult: AnswerResult | null;
  choice?: number | null; // oyuncunun işaretlediği şık; null = süre doldu
  botId: string | null;
  result: DuelResult | null;
  sides?: Record<string, DuelSide>; // düellodaki her insanın süresi, jokerleri ve cevabı
  guard?: boolean; // savunan cevap veriyor; yoksa ya sahipsiz yer ya da sahibi seferde
  bots?: Record<string, AnswerResult>; // savaştaki botların cevapları
  peers?: Peer[]; // aynı soruyu benimle aynı anda cevaplayan herkes
  bench?: string[]; // bu turda savaşı olmayan ya da bitenler: aynı soruyu yalnız altın için cevaplar
  idle?: boolean; // ekrandaki oyuncu onlardan biri
  shared?: boolean; // soruyu başka bir insan da görüyor (ya da yarış sorusu): değiştirilemez
  contest?: Contest;
  waiting?: boolean; // cevap verildi, rakip bekleniyor
  pick?: { by: string; options: Field[] }; // sorunun alanını bu oyuncu seçecek; o zamana dek question boştur
  pickedBy?: string; // sorunun alanını seçen oyuncu; yoksa oyun belirledi
}

/** Aynı yere saldıranların yarışı: çok bilen, eşitlikte toplam süresi kısa olan kazanır. */
export interface Contest {
  ids: string[]; // yarışanlar; bölgenin sahibi varsa o da
  total: number;
  score: Record<string, { correct: number; ms: number }>;
  bots: Record<string, AnswerResult>; // bu sorudaki bot cevapları
  winnerId?: string | null; // yarış bitince; null: kimse alamadı
  outcome?: DuelOutcome; // kazanan saldıransa bölgeye ne oldu
}

/** Rakibin sorusu benim ekranımda. Doğru şık, açıklama ve rakibin seçimi bilerek yok. */
export interface WatchStep {
  question: Pick<Question, 'category' | 'subject' | 'difficulty' | 'question' | 'options'>;
  phase: SiegePhase;
  timeMs: number; // rakibin cevap süresi
  verdict: 'right' | 'late' | 'wrong' | 'retreat' | null; // late: bildi ama savunan daha hızlıydı; null: henüz cevaplamadı
}

export interface Watch {
  id: number;
  attackerId: string;
  regionId: string;
  fromId: string;
  steps: WatchStep[];
  contest?: Contest; // aynı yere saldıranların biten yarışı
  picking?: string; // savunan, sorunun alanını seçiyor
}

/** Açılan bir emir; ekrandaki listede ve haritadaki oklarda. */
export interface Revealed { id: string; order: Order; fromId?: string }

/**
 * Hamleler hemen hesaplanır, ekranda sırayla oynar. Sahne bitene dek harita önceki haliyle (before) kalır.
 * reveal: emirler açıldı · open: savaş başlıyor · result: sorunun sonucu · watch: başkasının savaşı · fx: yalnızca görüntü
 */
export interface Scene {
  id: number;
  kind: 'reveal' | 'open' | 'result' | 'watch' | 'fx';
  before: GameState;
  fx: FxEvent | null;
  realm: { playerId: string; realmId: string } | null;
  orders?: Revealed[];
  battle?: Battle;
  duel?: DuelState;
  watch?: Watch;
  wave?: string; // aynı ortak sorunun sonuçları aynı değeri taşır
  delta?: Record<string, RegionState>; // bu sonucun haritada değiştirdiği bölgeler
}

/** march: rakibin birliği hedefe yürür ve sorusu bitene dek önünde bekler. */
export type FxKind = 'attack' | 'defend' | 'march' | 'breach' | 'capture' | 'capital' | 'build' | 'repel';
export interface FxEvent {
  id: number;
  kind: FxKind;
  regionId: string;
  fromId?: string;
  bannerId?: string;
  arrived?: boolean; // birlik zaten hedefin önünde: baştan yürümez
}
