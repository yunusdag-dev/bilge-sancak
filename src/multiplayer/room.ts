import { BANNERS } from '../data/banners';
import type { GameLength } from '../types';
import { MAX_PLAYERS, type NetMessage, type RoomPlayer, type RoomState } from './protocol';
import { createTransport, type Transport } from './transport';

export type RoomError = 'notFound' | 'full' | 'closed';
interface Handlers {
  onState: (room: RoomState) => void;
  onError: (e: RoomError) => void;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // karışan 0/O, 1/I yok
const JOIN_TIMEOUT_MS = 3000;

export const randomCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => CODE_CHARS[n % CODE_CHARS.length]).join('');

/** Bir oyun odası. Ev sahibinde durumun sahibi, misafirde durumun aynasıdır. */
export class Room {
  readonly selfId = crypto.randomUUID();
  readonly isHost: boolean;
  private state: RoomState | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private transport: Transport;
  private on: Handlers;

  private constructor(transport: Transport, isHost: boolean, on: Handlers) {
    this.transport = transport;
    this.isHost = isHost;
    this.on = on;
    transport.onMessage((m) => (isHost ? this.hostReceive(m) : this.guestReceive(m)));
  }

  static host(me: { name: string; bannerId: string }, on: Handlers, code = randomCode(), transport = createTransport(code)) {
    const room = new Room(transport, true, on);
    room.commit({
      code, hostId: room.selfId, length: 'normal',
      players: [{ id: room.selfId, ...me, ready: true }],
    });
    return room;
  }

  static join(code: string, me: { name: string; bannerId: string }, on: Handlers, transport = createTransport(code)) {
    const room = new Room(transport, false, on);
    room.timer = setTimeout(() => room.fail('notFound'), JOIN_TIMEOUT_MS);
    transport.send({ type: 'join', from: room.selfId, ...me });
    return room;
  }

  setBanner(bannerId: string) {
    this.change({ bannerId });
  }
  setReady(ready: boolean) {
    if (!this.isHost) this.change({ ready });
  }
  setLength(length: GameLength) {
    if (this.isHost && this.state) this.commit({ ...this.state, length });
  }

  leave() {
    this.transport.send(this.isHost ? { type: 'closed', from: this.selfId } : { type: 'leave', from: this.selfId });
    this.dispose();
  }

  // ---- ortak ----
  private change(patch: { bannerId?: string; ready?: boolean }) {
    if (this.isHost) this.patchPlayer(this.selfId, patch);
    else this.transport.send({ type: 'update', from: this.selfId, ...patch });
  }
  private dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.transport.close();
  }
  private fail(e: RoomError) {
    this.dispose();
    this.on.onError(e);
  }

  // ---- ev sahibi ----
  private commit(room: RoomState) {
    this.state = room;
    this.on.onState(room);
    this.transport.send({ type: 'state', from: this.selfId, room });
  }
  private patchPlayer(id: string, patch: { bannerId?: string; ready?: boolean }) {
    const room = this.state!;
    const taken = room.players.some((p) => p.id !== id && p.bannerId === patch.bannerId);
    const known = BANNERS.some((b) => b.id === patch.bannerId);
    const apply = (p: RoomPlayer): RoomPlayer => ({
      ...p,
      ...(patch.bannerId && known && !taken ? { bannerId: patch.bannerId } : {}),
      ...(typeof patch.ready === 'boolean' ? { ready: patch.ready } : {}),
    });
    this.commit({ ...room, players: room.players.map((p) => (p.id === id ? apply(p) : p)) });
  }
  private hostReceive(m: NetMessage) {
    const room = this.state;
    if (!room) return;
    const known = room.players.some((p) => p.id === m.from);
    if (m.type === 'join' && !known) {
      if (room.players.length >= MAX_PLAYERS) {
        this.transport.send({ type: 'rejected', from: this.selfId, to: m.from, reason: 'full' });
        return;
      }
      // İstediği sancak doluysa ilk boş olan verilir.
      const free = BANNERS.filter((b) => !room.players.some((p) => p.bannerId === b.id));
      const bannerId = (free.find((b) => b.id === m.bannerId) ?? free[0]).id;
      const name = String(m.name).trim().slice(0, 16) || '?';
      this.commit({ ...room, players: [...room.players, { id: m.from, name, bannerId, ready: false }] });
    } else if (m.type === 'update' && known) {
      this.patchPlayer(m.from, m);
    } else if (m.type === 'leave' && known) {
      this.commit({ ...room, players: room.players.filter((p) => p.id !== m.from) });
    }
  }

  // ---- misafir ----
  private guestReceive(m: NetMessage) {
    if (m.type === 'rejected' && m.to === this.selfId) return this.fail(m.reason);
    if (this.state && m.from !== this.state.hostId) return; // yalnızca ev sahibi dinlenir
    if (m.type === 'closed' && this.state) return this.fail('closed');
    if (m.type === 'state' && m.room.players.some((p) => p.id === this.selfId)) {
      if (this.timer) clearTimeout(this.timer);
      this.state = m.room;
      this.on.onState(m.room);
    }
  }
}
