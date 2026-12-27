/**
 * Sunucusuz deneme arka ucu: aynı tarayıcının sekmeleri arasında çalışır.
 * Supabase anahtarı yokken ve testlerde kullanılır; kurallar sunucudakilerle aynıdır.
 */
import { rankedPoints } from '../../config/gameBalance';
import { RoomError, type Backend, type BoardRow, type Packet, type Profile, type RoomLink, type RoomView } from '../types';

interface Row extends Omit<RoomView, 'players' | 'joinedAgo'> {
  proto: number;
  host: string;
  joinedAt: number;
  players: { seat: number; user: string; name: string; banner: string }[];
}
/** Puan tablosu: kullanıcı -> toplam. Gerçek sunucudaki günlük sınırlar burada yoktur. */
interface Score { name: string; banner: string; points: number; wins: number; listed: boolean | null; last: Record<string, number> }
const ROOMS = 'bilge-sancak-yerel-odalar';
const SCORES = 'bilge-sancak-yerel-puan';
const REWARDS = 'bilge-sancak-yerel-odul';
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
  const view = ({ proto: _, host, joinedAt, players, ...r }: Row): RoomView => ({
    ...r, joinedAgo: Math.round((Date.now() - joinedAt) / 1000),
    players: players.map((p) => ({ seat: p.seat, name: p.name, banner: p.banner, host: p.user === host, me: p.user === user })),
  });
  const scores = (): Record<string, Score> => JSON.parse(store.get(SCORES) ?? '{}');
  const sit = (row: Row, seat: number, qv: number) => {
    row.players.push({ seat, user, ...profile });
    row.players.sort((a, b) => a.seat - b.seat);
    row.qv = Math.min(row.qv, qv);
    row.joinedAt = Date.now();
  };
  const fresh = (length: Row['length'], open: boolean, bots: number, proto: number, qv: number): Row => ({
    id: crypto.randomUUID(), code: randomCode(), status: 'lobby', length, bots, seed: null, qv, proto, open, host: user, joinedAt: Date.now(),
    players: [{ seat: 0, user, ...profile }],
  });
  const mine = (roomId: string) => {
    const rows = all();
    const row = rows[roomId];
    const me = row?.players.find((p) => p.user === user);
    return me ? { rows, row, me } : null;
  };

  const claimKey = (roomId: string, who: string) => `${ROOMS}:${roomId}:${who}`;
  /** Herkes aynı kazananı bildirdiyse puanları yazar. İki sekme birbirinin kaydını ezmesin diye tek yazan ilk koltuktur. */
  const settle = (roomId: string) => {
    const f = mine(roomId);
    if (!f || f.row.status !== 'playing' || f.row.players[0].user !== user) return;
    const { players, length } = f.row;
    const claim = store.get(claimKey(roomId, user));
    if (claim === null || !players.every((p) => store.get(claimKey(roomId, p.user)) === claim)) return;
    const table = scores();
    for (const p of players) {
      const won = p.seat === Number(claim);
      const s = (table[p.user] ??= { name: p.name, banner: p.banner, points: 0, wins: 0, listed: null, last: {} });
      const points = rankedPoints(length, players.length, won);
      Object.assign(s, { name: p.name, banner: p.banner, points: s.points + points, wins: s.wins + (won ? 1 : 0), last: { [roomId]: points } });
    }
    store.set(SCORES, JSON.stringify(table));
    f.row.status = 'done';
    save(f.rows);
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
      async create({ length, proto, qv, open }) {
        const rows = all();
        const row = fresh(length, open, 0, proto, qv);
        rows[row.id] = row;
        save(rows);
        return view(row);
      },
      async quick({ proto, qv }) {
        const rows = all();
        let row = Object.values(rows).find((r) => r.open && r.status === 'lobby' && r.proto === proto && r.players.length < 6 && !r.players.some((p) => p.user === user));
        if (row) sit(row, [0, 1, 2, 3, 4, 5].find((s) => !row!.players.some((p) => p.seat === s))!, qv);
        else rows[(row = fresh('short', true, 1, proto, qv)).id] = row;
        save(rows);
        return view(row);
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
        sit(row, seat, qv);
        save(rows);
        return view(row);
      },
      async get(roomId) {
        const found = mine(roomId);
        return found ? view(found.row) : null;
      },
      async start(roomId, { length, bots }) {
        const f = mine(roomId);
        const late = f?.row.open && Date.now() - f.row.joinedAt > 30_000;
        if (!f || f.row.status !== 'lobby' || !(f.row.host === user || late) || f.row.players.length < 2) throw new RoomError('notFound');
        f.row.players.forEach((p, i) => { p.seat = i; });
        Object.assign(f.row, { status: 'playing', length, bots, seed: String(crypto.getRandomValues(new Uint32Array(1))[0]) });
        save(f.rows);
        return view(f.row);
      },
      async touch() {},
      async leave(roomId) {
        const f = mine(roomId);
        if (!f) return;
        if (f.row.status !== 'lobby') return;
        f.row.players = f.row.players.filter((p) => p.user !== user);
        if (!f.row.players.length) delete f.rows[roomId];
        else if (f.row.host === user) f.row.host = f.row.players[0].user;
        save(f.rows);
      },
      async finish(roomId, winner) {
        if (mine(roomId)) store.set(claimKey(roomId, user), String(winner));
        settle(roomId);
      },
      async points(roomId) {
        settle(roomId);
        const table = scores();
        const s = table[user];
        return s?.last[roomId] === undefined ? null
          : { points: s.last[roomId], week: s.points, rank: 1 + Object.values(table).filter((o) => o.points > s.points).length };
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
    ranks: {
      joined: () => true,
      async board() {
        const table = scores();
        const mineNow = table[user];
        const rows = Object.entries(table).filter(([, s]) => s.points > 0).sort(([, a], [, b]) => b.points - a.points).map(([id, s], i): BoardRow => ({
          rank: i + 1, name: id === user || s.listed ? s.name : null, banner: s.banner, points: s.points, wins: s.wins, me: id === user, tag: id, medals: [0, 0, 0],
        }));
        const day = 86_400_000;
        const monday = Math.ceil((Date.now() + 3 * 3_600_000 - 4 * day) / (7 * day)) * 7 * day + 4 * day - 3 * 3_600_000; // Türkiye saatiyle pazartesi
        return {
          players: rows.length, endsIn: Math.round((monday - Date.now()) / 1000), me: rows.find((r) => r.me) ?? null,
          listed: mineNow?.listed ?? null, nameHidden: false, medals: [0, 0, 0], rows, lastWeek: JSON.parse(store.get(`${REWARDS}-son`) ?? '[]'),
        };
      },
      async setListed(listed) {
        const table = scores();
        (table[user] ??= { ...profile, points: 0, wins: 0, listed, last: {} }).listed = listed;
        store.set(SCORES, JSON.stringify(table));
      },
      async report() {},
      async rewards() { return JSON.parse(store.get(REWARDS) ?? '[]'); },
      async claim() { store.set(REWARDS, '[]'); },
    },
    saves: {
      async backup() {},
      async restore() { return null; },
    },
  };
}
