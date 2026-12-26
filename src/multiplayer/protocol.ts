import type { GameLength } from '../types';

export const MAX_PLAYERS = 6;

export interface RoomPlayer {
  id: string;
  name: string;
  bannerId: string;
  ready: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  length: GameLength;
  players: RoomPlayer[];
}

/** Oyuncuların maç sırasında ev sahibine göndereceği hamleler. */
export type GameAction =
  | { type: 'pickCapital'; regionId: string }
  | { type: 'attack'; regionId: string; catapult?: boolean }
  | { type: 'build'; regionId: string }
  | { type: 'answer'; choice: number | null; timeMs: number }
  | { type: 'pass' };

/**
 * Ev sahibi tek yetkilidir: misafirler istek yollar, güncel oda durumunu yalnızca ev sahibi yayınlar.
 * `action` mesajı maç aşaması için ayrılmıştır; veritabanı kurulunca bağlanacak.
 */
export type NetMessage =
  | { type: 'join'; from: string; name: string; bannerId: string }
  | { type: 'update'; from: string; bannerId?: string; ready?: boolean }
  | { type: 'leave'; from: string }
  | { type: 'state'; from: string; room: RoomState }
  | { type: 'rejected'; from: string; to: string; reason: 'full' }
  | { type: 'closed'; from: string }
  | { type: 'action'; from: string; action: GameAction };
