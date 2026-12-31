/**
 * Arka ucun oyundan göründüğü yüz. Oyunun geri kalanı yalnızca bunu bilir; Supabase'ten kendi
 * sunucumuza geçerken yeni bir adaptör yazıp index.ts'te seçmek yeterlidir.
 */
import type { GameLength, Kind } from '../types';
import type { Entry, Move } from '../multiplayer/match';

export interface RoomMember { seat: number; name: string; banner: string; host: boolean; me: boolean }

export interface RoomView {
  id: string;
  code: string;
  status: 'lobby' | 'playing' | 'done';
  length: GameLength;
  bots: number;
  seed: string | null;
  qv: number;
  open?: boolean; // rastgele oda arayanlar da girebilir
  joinedAgo?: number; // son oyuncu kaç saniye önce katıldı
  players: RoomMember[];
}

export type Packet =
  | ['m', n: number, ...move: Move] // n: bu koltuğun kaçıncı hamlesi
  | ['h', question: string] // bu soru ekranımda açılmaya hazır (herkes hazır olunca birlikte açılır)
  | ['r'] // bana hamle listesini yolla
  | ['l', Entry[], fresh?: 0 | 1] // hamle listesi; 1: yeni döndüm, çelişirsek seninki geçerli
  | ['u'] // oda listesi değişti
  | ['g'] // maç başladı
  | ['k', Kind | null] // lobide: ev sahibinin seçtiği soru türü (null: genel)
  | ['s', word: number] // hazır söz ya da baykuş ifadesi (multiplayer/words.ts)
  | ['z', 0 | 1] // 1: uygulamadan çıktım, 0: döndüm
  | ['i', n?: number, sum?: number]; // yaşam sinyali; maçta hamle sayısı ve maçın özeti

export interface RoomLink {
  send(packet: Packet): void;
  /** seat: gönderen koltuk. Sunucu kuralı bir oyuncunun başkasının koltuğuna yazmasını engeller. */
  onPacket(fn: (seat: number, packet: Packet) => void): void;
  onStatus(fn: (s: 'open' | 'lost') => void): void;
  /** Maç başladı: yalnızca bu kadar koltuğun kanalı gerekir. */
  seats?(n: number): void;
  /** Uygulamaya dönüldü: soket gerçekten yaşıyor mu? Ölüyse hat yenilenir. */
  probe?(): void;
  close(): void;
}

export type RoomFailure = 'notFound' | 'full' | 'started' | 'version' | 'serverFull' | 'rateLimited' | 'offline' | 'signIn' | 'noRights'
  | 'taken' | 'badHandle' | 'noUser' | 'self' | 'friendLimit'; // kullanıcı adı ve arkadaşlık
export class RoomError extends Error {
  reason: RoomFailure;
  constructor(reason: RoomFailure) {
    super(reason);
    this.reason = reason;
  }
}

export interface Profile { name: string; banner: string }

export interface RoomService {
  /** Oturum yoksa misafir oturumu açar ve adı/sancağı kaydeder. */
  setProfile(p: Profile): Promise<void>;
  create(o: { length: GameLength; proto: number; qv: number; open: boolean }): Promise<RoomView>;
  /** Bekleyen bir açık odaya girer; yoksa yenisini açıp bekler. */
  quick(o: { proto: number; qv: number }): Promise<RoomView>;
  /** Kopan oyuncu da aynı çağrıyla koltuğuna döner. */
  join(code: string, o: { proto: number; qv: number }): Promise<RoomView>;
  get(roomId: string): Promise<RoomView | null>;
  start(roomId: string, o: { length: GameLength; bots: number }): Promise<RoomView>;
  touch(roomId: string): Promise<void>;
  leave(roomId: string): Promise<void>;
  finish(roomId: string, winnerSeat: number): Promise<void>;
  /** Maçın puanı; diğer oyuncuların onayı gelmediyse null. */
  points(roomId: string): Promise<MatchPoints | null>;
  rights(): Promise<MatchRights>;
  /** Bir ek maç açar; üst sınırı sunucu sayar. */
  extra(): Promise<MatchRights>;
  connect(room: RoomView): Promise<RoomLink>;
}

/** Günlük çevrimiçi maç hakkı. left: bugün kalan, extra: isteyenin açabileceği ek maç, resetsIn: gün dönümüne kalan saniye */
export interface MatchRights { enabled: boolean; left: number; extra: number; resetsIn: number }
export interface MatchPoints { points: number; week: number; rank: number | null }

export type Medals = [gold: number, silver: number, bronze: number];
export interface BoardRow { rank: number; name: string | null; banner: string; points: number; wins: number; me: boolean; tag: string; medals: Medals } // name null: adını gizlemiş
export interface BoardView {
  players: number;
  endsIn: number; // haftanın bitmesine kalan saniye
  me: { rank: number; points: number; wins: number } | null;
  listed: boolean | null; // null: oyuncuya henüz sorulmadı
  nameHidden: boolean;
  medals: Medals;
  rows: BoardRow[];
  lastWeek: { rank: number; name: string | null; banner: string; points: number; me: boolean }[];
}
export type BoardScope = 'week' | 'all';
export interface WeeklyReward { week: string; rank: 1 | 2 | 3; points: number }

export interface RankService {
  /** Bu telefonda çevrimiçi oyuncu kaydı var mı? Yoksa hiçbir istek atılmaz. */
  joined(): boolean;
  board(scope: BoardScope): Promise<BoardView>;
  setListed(listed: boolean): Promise<void>;
  report(tag: string): Promise<void>;
  rewards(): Promise<WeeklyReward[]>;
  claim(week: string): Promise<void>;
}

export interface Person { handle: string; banner: string }
/** online: uygulaması açık, game: çok oyunculu maçta, off: kapalı ya da gizlemiş */
export interface Friend extends Person { status: 'online' | 'game' | 'off' }
export interface FriendsView {
  handle: string | null; // benim kullanıcı adım; null: henüz almadım
  visible: boolean; // arkadaşlarım çevrimiçi olduğumu görüyor mu?
  friends: Friend[];
  incoming: Person[];
  outgoing: Person[];
  invites: (Person & { code: string })[]; // beni odasına çağıranlar
}

export interface FriendService {
  /** Bu telefonda çevrimiçi oyuncu kaydı var mı? Yoksa hiçbir istek atılmaz. */
  joined(): boolean;
  /** Listeyi getirir ve "uygulamam açık" bilgisini tazeler. */
  view(): Promise<FriendsView>;
  /** Alınan adı döner; hesap yoksa misafir hesabı açar. */
  setHandle(handle: string): Promise<string>;
  /** İstek gönderir; karşı taraf zaten istemişse arkadaşlık kurulur. */
  add(handle: string): Promise<'sent' | 'friends'>;
  remove(handle: string, block: boolean): Promise<void>;
  setVisible(on: boolean): Promise<void>;
  invite(roomId: string, handle: string): Promise<void>;
  dropInvite(code: string): Promise<void>;
}

export interface SaveService {
  backup(payload: string, saveV: number): Promise<void>;
  restore(): Promise<{ payload: string; saveV: number } | null>;
}

export interface Backend {
  /** Sunucudaki oyuncuyu ve ona bağlı her satırı siler. Hesap yoksa bir şey yapmaz; ulaşılamazsa hata verir. */
  deleteAccount(): Promise<void>;
  /** false: odalar yalnızca bu cihazda çalışır (deneme). */
  online: boolean;
  rooms: RoomService;
  ranks: RankService;
  friends: FriendService;
  saves: SaveService;
}
