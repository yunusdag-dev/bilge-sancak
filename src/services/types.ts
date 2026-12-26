/**
 * Arka ucun oyundan göründüğü yüz. Oyunun geri kalanı yalnızca bunu bilir; Supabase'ten kendi
 * sunucumuza geçerken yeni bir adaptör yazıp index.ts'te seçmek yeterlidir.
 */
import type { GameLength } from '../types';
import type { Provider } from '../utils/auth';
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
  players: RoomMember[];
}

export type Packet =
  | ['m', n: number, ...move: Move] // n: bu koltuğun kaçıncı hamlesi
  | ['r'] // bana hamle listesini yolla
  | ['l', Entry[]] // hamle listesi
  | ['u'] // oda listesi değişti
  | ['g'] // maç başladı
  | ['i']; // buradayım

export interface RoomLink {
  send(packet: Packet): void;
  /** seat: gönderen koltuk. Sunucu kuralı bir oyuncunun başkasının koltuğuna yazmasını engeller. */
  onPacket(fn: (seat: number, packet: Packet) => void): void;
  onStatus(fn: (s: 'open' | 'lost') => void): void;
  close(): void;
}

export type RoomFailure = 'notFound' | 'full' | 'started' | 'version' | 'serverFull' | 'rateLimited' | 'offline';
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
  create(o: { length: GameLength; proto: number; qv: number }): Promise<RoomView>;
  /** Kopan oyuncu da aynı çağrıyla koltuğuna döner. */
  join(code: string, o: { proto: number; qv: number }): Promise<RoomView>;
  get(roomId: string): Promise<RoomView | null>;
  start(roomId: string, o: { length: GameLength; bots: number }): Promise<RoomView>;
  touch(roomId: string): Promise<void>;
  leave(roomId: string): Promise<void>;
  finish(roomId: string, winnerSeat: number): Promise<void>;
  connect(room: RoomView): Promise<RoomLink>;
}

export interface AccountService {
  signIn(provider: Provider): Promise<void>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
}

export interface SaveService {
  backup(payload: string, saveV: number): Promise<void>;
  restore(): Promise<{ payload: string; saveV: number } | null>;
}

export interface Backend {
  /** false: odalar yalnızca bu cihazda çalışır (deneme). */
  online: boolean;
  rooms: RoomService;
  saves: SaveService;
}
