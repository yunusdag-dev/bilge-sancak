export type Lang = 'tr' | 'en';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Category = 'history' | 'geography' | 'general' | 'science' | 'sports' | 'art';
export type GameMode = '1v1' | '1v2';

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

export type EmblemKind = 'sun' | 'bird' | 'leaf' | 'wheat';

export interface Banner {
  id: string;
  name: Record<Lang, string>;
  color: string; // ana renk
  dark: string; // kenar / gölge
  accent: string; // vurgu
  emblem: EmblemKind;
}

export interface Region {
  id: string;
  name: Record<Lang, string>;
  d: string; // Gerçek SVG path (Natural Earth 50m)
  cx: number; // etiket ve ikon merkezi
  cy: number;
  x: number; // cx ile aynı (mesafe hesapları için)
  y: number;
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
  jokers: number;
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
