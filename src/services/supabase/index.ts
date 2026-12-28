import type { RealtimeChannel } from '@supabase/supabase-js';
import { RoomError, type Backend, type Packet, type FriendsView, type RoomFailure, type RoomLink, type BoardView, type MatchPoints, type RoomView, type WeeklyReward } from '../types';
import { within } from '../within';
import { signInRequired, supabase } from './client';

const FAIL: Record<string, RoomFailure> = {
  not_found: 'notFound', full: 'full', started: 'started', version: 'version', server_full: 'serverFull', rate_limited: 'rateLimited',
  taken: 'taken', bad_handle: 'badHandle', no_user: 'noUser', self: 'self', friend_limit: 'friendLimit',
  sign_in: 'signIn',
};

async function session() {
  const sb = await supabase();
  const { data, error } = await sb.auth.getSession();
  if (signInRequired) {
    if (error?.name === 'AuthRetryableFetchError') throw new RoomError('offline');
    if (!data.session || data.session.user.is_anonymous) throw new RoomError('signIn');
  } else if (!data.session) {
    const { error } = await sb.auth.signInAnonymously();
    if (error) throw new RoomError(error.status === 429 ? 'rateLimited' : 'offline');
  }
  return sb;
}

/** Sunucu işlevini çağırır; hataları oyunun anladığı nedenlere çevirir. */
const call = <T>(fn: string, args: Record<string, unknown>): Promise<T> => within(ask<T>(fn, args));
async function ask<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const sb = await session();
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new RoomError(Object.entries(FAIL).find(([k]) => error.message.includes(k))?.[1] ?? 'offline');
  const soft = (data as { error?: string } | null)?.error;
  if (soft) throw new RoomError(FAIL[soft] ?? 'offline');
  return data as T;
}

/** Her koltuğun kendi kanalı: herkes hepsini dinler, yalnızca kendi kanalına yazar (RLS denetler). */
async function connect(room: RoomView): Promise<RoomLink> {
  const sb = await within(session());
  await within(sb.realtime.setAuth());
  const me = room.players.find((p) => p.me)!.seat;
  let onPacket: (seat: number, p: Packet) => void = () => {};
  let onStatus: (s: 'open' | 'lost') => void = () => {};
  const ready = new Set<number>();
  const channels: RealtimeChannel[] = [];
  let own: RealtimeChannel | null = null;
  // Lobide sonradan katılanları duymak için altı koltuğun tamamı dinlenir
  for (let seat = 0; seat < 6; seat++) {
    const ch = sb.channel(`r:${room.id}:${seat}`, { config: { private: true, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'p' }, ({ payload }) => {
      if (seat !== me && Array.isArray(payload?.d)) onPacket(seat, payload.d as Packet);
    });
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') ready.add(seat);
      else ready.delete(seat);
      onStatus(ready.size === 6 ? 'open' : 'lost');
    });
    if (seat === me) own = ch;
    channels.push(ch);
  }
  return {
    send: (d) => { if (ready.has(me)) void own!.send({ type: 'broadcast', event: 'p', payload: { d } }); },
    onPacket: (fn) => { onPacket = fn; },
    onStatus: (fn) => { onStatus = fn; if (ready.size === 6) fn('open'); },
    close: () => { for (const ch of channels) void sb.removeChannel(ch); },
  };
}

const token = () => {
  const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
  return key ? localStorage.getItem(key) : null;
};
/** Hiç çevrimiçi oynamamış kişinin sunucuda verisi yoktur; onun adına hiçbir istek atılmaz. */
const joined = () => {
  const saved = token();
  if (!saved || !signInRequired) return !!saved;
  try { return JSON.parse(saved).user?.is_anonymous === false; } catch { return false; }
};

async function dropAccount() {
  if (!token()) return;
  const sb = await supabase();
  const { data, error } = await sb.auth.getSession();
  if (!data.session) {
    if (error?.name === 'AuthRetryableFetchError') throw new RoomError('offline');
    return; // hesap sunucuda zaten silinmiş
  }
  const r = await sb.rpc('delete_account');
  if (r.error) throw new RoomError('offline');
}

export const supabaseBackend: Backend = {
  online: true,
  deleteAccount: () => within(dropAccount()),
  rooms: {
    setProfile: (p) => call<void>('save_profile', { p_name: p.name, p_banner: p.banner }),
    create: (o) => call('create_room', { p_length: o.length, p_proto: o.proto, p_questions_v: o.qv, p_open: o.open }),
    quick: (o) => call('quick_match', { p_proto: o.proto, p_questions_v: o.qv }),
    join: (code, o) => call('join_room', { p_code: code, p_proto: o.proto, p_questions_v: o.qv }),
    get: (id) => call<RoomView | null>('room_view', { p_room: id }),
    start: (id, o) => call('start_room', { p_room: id, p_length: o.length, p_bots: o.bots }),
    touch: (id) => call<void>('touch_room', { p_room: id }),
    leave: (id) => call<void>('leave_room', { p_room: id }),
    finish: async (id, seat) => { await call('finish_room', { p_room: id, p_winner: seat }); },
    points: (id) => call<MatchPoints | null>('match_points', { p_room: id }),
    connect,
  },
  ranks: {
    joined,
    board: (scope) => call<BoardView>('leaderboard', { p_scope: scope }),
    setListed: (on) => call<void>('set_listed', { p_listed: on }),
    report: (tag) => call<void>('report_name', { p_tag: tag }),
    rewards: () => call<WeeklyReward[]>('my_rewards', {}),
    claim: (week) => call<void>('claim_reward', { p_week: week }),
  },
  friends: {
    joined,
    view: () => call<FriendsView>('friends_view', {}),
    setHandle: async (handle) => (await call<{ handle: string }>('set_handle', { p_handle: handle })).handle,
    add: async (handle) => (await call<{ status: 'sent' | 'friends' }>('friend_add', { p_handle: handle })).status,
    remove: (handle, block) => call<void>('friend_remove', { p_handle: handle, p_block: block }),
    setVisible: (on) => call<void>('set_online_visible', { p_visible: on }),
    invite: async (roomId, handle) => { await call('invite_friend', { p_room: roomId, p_handle: handle }); },
    dropInvite: (code) => call<void>('drop_invite', { p_code: code }),
  },
  saves: {
    backup: (payload, saveV) => call<void>('backup_save', { p_payload: payload, p_save_v: saveV }),
    async restore() {
      const sb = await within(session());
      const { data } = await within(Promise.resolve(sb.from('cloud_saves').select('payload, save_v').maybeSingle()));
      return data ? { payload: data.payload as string, saveV: data.save_v as number } : null;
    },
  },
};
