/**
 * Sunucusuz deneme arka ucu: aynı tarayıcının sekmeleri arasında çalışır.
 * Supabase anahtarı yokken ve testlerde kullanılır; kurallar sunucudakilerle aynıdır.
 */
import { RoomError, type Backend, type Packet, type Profile, type RoomLink, type RoomView } from '../types';

interface Row extends Omit<RoomView, 'players'> {
  proto: number;
  players: { seat: number; user: string; name: string; banner: string }[];
}
const ROOMS = 'bilge-sancak-yerel-odalar';
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // karışan 0/O, 1/I yok

export const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => CHARS[n & 31]).join('');

export interface Store { get(k: string): string | null; set(k: string, v: string): void }
export interface Channel { postMessage(m: unknown): void; onmessage: ((e: { data: any }) => void) | null; close(): void }

export function localBackend(
  user: string,
  store: Store = { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
  channel: (name: string) => Channel = (name) => new BroadcastChannel(name) as unknown as Channel,
): Backend {
  let profile: Profile = { name: 'Oyuncu', banner: 'ottoman' };
  const all = (): Record<string, Row> => JSON.parse(store.get(ROOMS) ?? '{}');
  const save = (rows: Record<string, Row>) => store.set(ROOMS, JSON.stringify(rows));
  const view = ({ proto: _, players, ...r }: Row): RoomView => ({
    ...r, players: players.map((p) => ({ seat: p.seat, name: p.name, banner: p.banner, host: p.seat === 0, me: p.user === user })),
  });
  const mine = (roomId: string) => {
    const rows = all();
    const row = rows[roomId];
    const me = row?.players.find((p) => p.user === user);
    return me ? { rows, row, me } : null;
  };

  return {
    online: false,
    deleteAccount: async () => {},
    rooms: {
      async setProfile(p) {
        profile = p;
        const rows = all();
        for (const r of Object.values(rows)) for (const m of r.players) if (m.user === user) Object.assign(m, p);
        save(rows);
      },
      async create({ length, proto, qv }) {
        const rows = all();
        const id = crypto.randomUUID();
        rows[id] = {
          id, code: randomCode(), status: 'lobby', length, bots: 0, seed: null, qv, proto,
          players: [{ seat: 0, user, ...profile }],
        };
        save(rows);
        return view(rows[id]);
      },
      async join(code, { proto, qv }) {
        const rows = all();
        const row = Object.values(rows).find((r) => r.code === code.toUpperCase());
        if (!row) throw new RoomError('notFound');
        if (row.players.some((p) => p.user === user)) return view(row);
        if (row.status !== 'lobby') throw new RoomError('started');
        if (row.proto !== proto) throw new RoomError('version');
        const seat = [0, 1, 2, 3, 4, 5].find((s) => !row.players.some((p) => p.seat === s));
        if (seat === undefined) throw new RoomError('full');
        row.players.push({ seat, user, ...profile });
        row.players.sort((a, b) => a.seat - b.seat);
        row.qv = Math.min(row.qv, qv);
        save(rows);
        return view(row);
      },
      async get(roomId) {
        const found = mine(roomId);
        return found ? view(found.row) : null;
      },
      async start(roomId, { length, bots }) {
        const f = mine(roomId);
        if (!f || f.me.seat !== 0 || f.row.players.length < 2) throw new RoomError('notFound');
        Object.assign(f.row, { status: 'playing', length, bots, seed: String(crypto.getRandomValues(new Uint32Array(1))[0]) });
        save(f.rows);
        return view(f.row);
      },
      async touch() {},
      async leave(roomId) {
        const f = mine(roomId);
        if (!f) return;
        if (f.me.seat === 0) delete f.rows[roomId];
        else if (f.row.status === 'lobby') f.row.players = f.row.players.filter((p) => p.user !== user);
        save(f.rows);
      },
      async finish(roomId) {
        const f = mine(roomId);
        if (!f) return;
        f.row.status = 'done';
        save(f.rows);
      },
      async connect(room): Promise<RoomLink> {
        const seat = room.players.find((p) => p.me)!.seat;
        const ch = channel(`bilge-sancak:${room.id}`);
        return {
          send: (packet) => ch.postMessage({ seat, packet }),
          onPacket: (fn) => { ch.onmessage = (e) => fn(e.data.seat, e.data.packet as Packet); },
          onStatus: (fn) => fn('open'),
          close: () => ch.close(),
        };
      },
    },
    saves: {
      async backup() {},
      async restore() { return null; },
    },
  };
}
