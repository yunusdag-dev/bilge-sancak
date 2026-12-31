/**
 * Odanın canlı hattı. Her koltuğun kendi kanalı vardır: herkes hepsini dinler, yalnızca kendi kanalına yazar (RLS denetler).
 * Kütüphane kopan soketi kendisi onarır ama iki şeyi onarmaz: sunucunun kapattığı kanalı (ör. oturum süresi dolunca) ve
 * bağlı görünüp ses vermeyen soketi. İkisi de maçı sonsuza dek bekletirdi; burada kanal yeniden açılır, hat baştan kurulur.
 */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { Packet, RoomLink } from '../types';

const SEATS = 6;
export const LINK = {
  reopenMs: 1000, // kapanan kanal bu kadar sonra yeniden açılır (üst üste kapanırsa giderek seyrek)
  leaveMs: 3000, // önceki hattın kapanması en çok bu kadar beklenir
  stuckMs: 20_000, // bu kadar süre açılamayan hat baştan kurulur
  probeMs: 5000, // uygulamaya dönünce sunucu bu sürede ses vermezse soket ölüdür
};
const nap = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });

export async function openLink(sb: SupabaseClient, roomId: string, me: number, players: number | null): Promise<RoomLink> {
  let onPacket: (seat: number, p: Packet) => void = () => {};
  let onStatus: (s: 'open' | 'lost') => void = () => {};
  let needed = players ?? SEATS; // lobide sonradan katılanları duymak için altı koltuğun tamamı dinlenir
  let shut = false;
  let said: 'open' | 'lost' | null = null;
  let round = 0; // hat baştan kurulunca eski kanalların sesi yok sayılır
  let downAt = Date.now();
  let building = false;
  const ready = new Set<number>();
  const tries: Record<number, number> = {};
  const channels = new Map<number, RealtimeChannel>();
  const topic = (seat: number) => `r:${roomId}:${seat}`;

  const report = () => {
    const now = Array.from({ length: needed }, (_, s) => s).every((s) => ready.has(s)) && ready.has(me) ? 'open' : 'lost';
    if (now === said) return;
    if (now === 'lost') downAt = Date.now();
    said = now;
    onStatus(now);
  };

  const listen = (seat: number) => {
    const mine = round;
    const ch = sb.channel(topic(seat), { config: { private: true, broadcast: { self: false } } });
    channels.set(seat, ch);
    ch.on('broadcast', { event: 'p' }, ({ payload }) => {
      if (mine === round && !shut && seat !== me && Array.isArray(payload?.d)) onPacket(seat, payload.d as Packet);
    });
    ch.subscribe((status) => {
      if (mine !== round || shut || channels.get(seat) !== ch) return;
      if (status === 'SUBSCRIBED') { ready.add(seat); tries[seat] = 0; } else ready.delete(seat);
      report();
      if (status !== 'CLOSED') return; // hata ve zaman aşımında kütüphane kendisi yineler
      channels.delete(seat);
      const n = (tries[seat] = (tries[seat] ?? 0) + 1);
      setTimeout(() => {
        if (mine !== round || shut || channels.has(seat)) return;
        void sb.realtime.setAuth().catch(() => {}).then(() => { if (mine === round && !shut && !channels.has(seat)) listen(seat); });
      }, LINK.reopenMs * Math.min(n, 10));
    });
  };

  /** Aynı adlı eski kanal hâlâ kapanıyorsa kütüphane yenisi yerine onu verir ve hat hiç açılmaz: önce onun gitmesi beklenir. */
  const clear = async () => {
    const names = new Set(Array.from({ length: SEATS }, (_, s) => `realtime:${topic(s)}`));
    const old = () => sb.getChannels().filter((c) => names.has(c.topic));
    if (!old().length) return;
    await Promise.race([Promise.all(old().map((c) => sb.removeChannel(c))), nap(LINK.leaveMs)]);
    if (old().length) await cutSocket();
  };
  const cutSocket = async () => {
    const down = sb.realtime.disconnect();
    for (const c of [...sb.getChannels()]) void sb.removeChannel(c); // soket kapalıyken beklemeden silinir
    await Promise.race([down, nap(LINK.leaveMs)]);
  };

  const build = async (hard: boolean) => {
    if (building || shut) return;
    building = true;
    const mine = ++round;
    ready.clear();
    channels.clear();
    downAt = Date.now();
    try {
      if (hard) { report(); await cutSocket(); await sb.realtime.setAuth().catch(() => {}); } else await clear();
      if (!shut && mine === round) for (let seat = 0; seat < SEATS; seat++) listen(seat);
    } finally { building = false; }
  };

  await build(false);
  const guard = setInterval(() => {
    if (said !== 'open' && !document.hidden && Date.now() - downAt > LINK.stuckMs) void build(true);
  }, 2000);

  return {
    send: (d) => { if (ready.has(me)) void channels.get(me)?.send({ type: 'broadcast', event: 'p', payload: { d } }); },
    onPacket: (fn) => { onPacket = fn; },
    onStatus: (fn) => { onStatus = fn; if (said === 'open') fn('open'); },
    seats: (n) => { needed = n; report(); },
    probe: () => {
      if (said !== 'open') return;
      let alive = false;
      const mine = round;
      sb.realtime.onHeartbeat((s) => { if (s === 'ok') alive = true; });
      void sb.realtime.sendHeartbeat();
      setTimeout(() => { if (!alive && !shut && mine === round && said === 'open') void build(true); }, LINK.probeMs);
    },
    close: () => {
      shut = true;
      clearInterval(guard);
      for (const ch of channels.values()) void sb.removeChannel(ch);
    },
  };
}
