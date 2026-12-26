export type Lang = 'tr' | 'en';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Category = 'history' | 'geography' | 'general' | 'science' | 'sports' | 'art';
export type GameMode = '1v1' | '1v2' | '1v3' | '1v4' | '1v5';
export type GameLength = 'short' | 'normal' | 'long';
/** fifty, time, swap, double düelloda; catapult kaleye saldırırken kullanılır. */
export type JokerKind = 'fifty' | 'time' | 'swap' | 'double' | 'catapult';
export type DuelJoker = Exclude<JokerKind, 'catapult'>;

export interface Question {
  id: string;
  category: Category;
  difficulty: Difficulty;
  lang: 'tr';
  question: string;
  options: string[]; // 4 şık
  correctIndex: number;
  explanation?: string;
}

export type EmblemKind = 'zulfikar' | 'cup' | 'lionSun' | 'saltire' | 'lilies' | 'eagle';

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
  defenceSeconds?: number; // savunurken bu kadar saniye önde sayılır
}

export interface Banner {
  id: string;
  name: Record<Lang, string>;
  short: Record<Lang, string>; // dar oyuncu kartları için
  color: string; // ana renk
  dark: string; // kenar / gölge
  accent: string; // vurgu
  ink?: string; // sembol rengi (yoksa vurgu rengi)
  emblem: EmblemKind;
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
}

export type GamePhase = 'pickCapital' | 'play' | 'ended';

export interface GameState {
  mode: GameMode;
  players: Player[];
  regions: Record<string, RegionState>;
  currentPlayer: number;
  round: number;
  maxRounds: number;
  phase: GamePhase;
  winnerId: string | null;
  usedQuestionIds: string[];
  log: string[];
}

export type DuelOutcome =
  | 'captured'
  | 'capitalFell'
  | 'fortressBroken'
  | 'shieldDown'
  | 'repelled'
  | 'failed';

export interface AnswerResult {
  correct: boolean;
  timeMs: number;
  choice: number | null;
}

export interface DuelResult {
  outcome: DuelOutcome;
  attackerWins: boolean;
  gold: Record<string, number>; // oyuncu id -> kazanılan altın
  streakBonus?: number;
}

export interface DuelState {
  attackerId: string;
  defenderId: string | null;
  regionId: string;
  fromId: string;
  stage: number; // kuşatmada 1 = kale, 2 = bölge
  siege: boolean; // kaleli bölgeye saldırı
  seconds: number;
  removed: number[]; // %50 jokeriyle elenen şıklar
  used: DuelJoker[]; // bu soruda kullanılan jokerler
  question: Question;
  botResult: AnswerResult | null;
  botId: string | null;
  result: DuelResult | null;
}

export type FxKind = 'attack' | 'defend' | 'breach' | 'capture' | 'capital' | 'build' | 'repel';
export interface FxEvent {
  id: number;
  kind: FxKind;
  regionId: string;
  fromId?: string;
  bannerId?: string;
}
