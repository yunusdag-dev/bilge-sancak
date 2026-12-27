export type Lang = 'tr' | 'en';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Category = 'history' | 'geography' | 'general' | 'science' | 'sports' | 'art';
/** Sınav modu: sorular yalnızca bu sınavın derslerinden gelir. Yoksa genel mod. */
export type Exam = 'kpss' | 'tyt' | 'ayt';
export type Subject = 'tarih' | 'cografya' | 'vatandaslik' | 'guncel' | 'felsefe' | 'din' | 'edebiyat' | 'fizik' | 'kimya' | 'biyoloji';
export type GameMode = '1v1' | '1v2' | '1v3' | '1v4' | '1v5';
export type GameLength = 'short' | 'normal' | 'long';
/** fifty, time, swap, double düelloda; catapult kaleye saldırırken kullanılır. */
export type JokerKind = 'fifty' | 'time' | 'swap' | 'double' | 'catapult';
export type DuelJoker = Exclude<JokerKind, 'catapult'>;
/** Kuşatmanın aşaması: önce varsa kale, sonra surda gedik, en son bölge. */
export type SiegePhase = 'fort' | 'breach' | 'keep' | 'storm'; // keep: yalnızca başkentte, gedik ile son hücum arasındaki iç kale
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
  region?: QuestionRegion; // sorunun ait olduğu bölge; yolculuk bölümleri buna göre soru seçer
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
  /** İlk bu kadar fethinde komşu bir boş bölge de katılır: [az oyunculu maç, kalabalık maç] */
  vassals?: [few: number, crowd: number];
  defenceSeconds?: number; // savunurken bu kadar saniye önde sayılır
}

export interface Banner {
  id: string;
  name: Record<Lang, string>;
  short: Record<Lang, string>; // dar oyuncu kartları için
  color: string; // ana renk
  dark: string; // kenar / gölge
  accent: string; // vurgu
  years: string;
  home: string; // tarihî başkent (bölge id)
  lands: string[]; // tarihî başkenti seçerse elinde olan ata toprakları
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

export type GamePhase = 'pickCapital' | 'play' | 'ended';

export interface GameState {
  mode: GameMode;
  chapter?: string; // Fetih Yolculuğu bölümü; yoksa düello ya da arkadaş maçı
  exam?: Exam; // sınav modu; yoksa genel sorular
  report?: Partial<Record<Subject, [asked: number, correct: number]>>; // sınav modunda oyuncunun ders karnesi
  players: Player[];
  regions: Record<string, RegionState>;
  currentPlayer: number;
  round: number;
  maxRounds: number;
  phase: GamePhase;
  winnerId: string | null;
  chestJokers?: number; // bu maçta hazine sandığından alınan joker sayısı
  adJokers?: number; // bu maçta reklamla alınan joker sayısı
  usedQuestionIds: string[];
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
  sides?: Record<string, DuelSide>; // yalnızca arkadaş maçında
  waiting?: boolean; // cevap verildi, rakip bekleniyor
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
}

/** Hamle hesaplandı ama ekranda oynuyor: bitene dek harita önceki haliyle (before) kalır. */
export interface PendingWatch extends Watch {
  before: GameState;
  fx: FxEvent | null;
  realm: { playerId: string; realmId: string } | null;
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
