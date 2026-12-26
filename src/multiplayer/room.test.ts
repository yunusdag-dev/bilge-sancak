import { expect, it, vi } from 'vitest';
import { MAX_PLAYERS, type NetMessage, type RoomState } from './protocol';
import { Room, type RoomError } from './room';
import type { Transport } from './transport';

/** Bellekte çalışan ağ: gönderen dışında herkese iletir. */
function network() {
  const peers = new Map<object, (m: NetMessage) => void>();
  return (): Transport => {
    const key = {};
    return {
      send: (m) => [...peers].forEach(([k, fn]) => k !== key && fn(structuredClone(m))),
      onMessage: (fn) => peers.set(key, fn),
      close: () => peers.delete(key),
    };
  };
}
function client() {
  const c = { room: null as RoomState | null, error: null as RoomError | null };
  return Object.assign(c, { on: { onState: (r: RoomState) => { c.room = r; }, onError: (e: RoomError) => { c.error = e; } } });
}
const me = (name: string) => ({ name, bannerId: 'ottoman' });

it('katılma, sancak çakışması, hazır olma ve ayrılma iki tarafta da aynı görünür', () => {
  const net = network(), h = client(), a = client();
  const host = Room.host(me('Ev'), h.on, 'ABCDE', net());
  const guest = Room.join('ABCDE', me('Misafir'), a.on, net());
  expect(a.room!.players.map((p) => p.name)).toEqual(['Ev', 'Misafir']);
  expect(new Set(a.room!.players.map((p) => p.bannerId)).size).toBe(2);
  guest.setBanner(h.room!.players[0].bannerId); // dolu sancak alınamaz
  expect(new Set(h.room!.players.map((p) => p.bannerId)).size).toBe(2);
  guest.setReady(true);
  expect(h.room!.players[1].ready).toBe(true);
  host.setLength('long');
  guest.setLength('short'); // misafir ayar değiştiremez
  expect(a.room!.length).toBe('long');
  guest.leave();
  expect(h.room!.players).toHaveLength(1);
});

it('dolu oda reddeder, ev sahibi çıkınca oda kapanır', () => {
  const net = network(), h = client();
  const host = Room.host(me('Ev'), h.on, 'ABCDE', net());
  const guests = Array.from({ length: MAX_PLAYERS }, () => client());
  guests.forEach((c, i) => Room.join('ABCDE', me(`M${i}`), c.on, net()));
  expect(h.room!.players).toHaveLength(MAX_PLAYERS);
  expect(guests[guests.length - 1].error).toBe('full');
  host.leave();
  expect(guests[0].error).toBe('closed');
});

it('olmayan oda zaman aşımıyla bildirilir', () => {
  vi.useFakeTimers();
  const c = client();
  Room.join('ZZZZZ', me('X'), c.on, network()());
  vi.advanceTimersByTime(4000);
  expect(c.error).toBe('notFound');
  vi.useRealTimers();
});
