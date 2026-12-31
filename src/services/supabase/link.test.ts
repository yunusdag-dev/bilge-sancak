/** Canlı hat, gerçek kütüphaneyle sahte bir sunucuya karşı: kapanan kanal, ölü soket, hemen yeniden bağlanma. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';

/** Kütüphanenin yayın mesajı ikili gelir: [tür, uzunluklar…, kodlama, alanlar…, içerik] */
function unpack(buf: ArrayBuffer): [string, string, string, string, unknown] {
  const b = new Uint8Array(buf);
  let at = 7;
  const [join, ref, topic, event] = [1, 2, 3, 4].map((i) => new TextDecoder().decode(b.slice(at, (at += b[i]))));
  return [join, ref, topic, 'broadcast', { type: 'broadcast', event, payload: JSON.parse(new TextDecoder().decode(b.slice(at + b[5]))) }];
}
const server = { socks: [] as FakeSocket[], mute: false, ackLeave: 80, refuse: false };
class FakeSocket {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  readyState = 0; binaryType = ''; bufferedAmount = 0; protocol = '';
  onopen: (() => void) | null = null; onclose: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  joined = new Map<string, string>();
  url: string;
  constructor(url: string) {
    this.url = url;
    server.socks.push(this);
    setTimeout(() => { if (server.refuse || this.readyState !== 0) return; this.readyState = 1; this.onopen?.(); }, 20);
  }
  tell(join: string | null, ref: string | null, topic: string, event: string, payload: unknown) {
    if (!server.mute && this.readyState === 1) this.onmessage?.({ data: JSON.stringify([join, ref, topic, event, payload]) });
  }
  send(raw: string | ArrayBuffer) {
    if (server.mute) return;
    const [join, ref, topic, event, payload] = typeof raw === 'string' ? JSON.parse(raw) as [string, string, string, string, unknown] : unpack(raw);
    const ok = (ms = 5) => setTimeout(() => this.tell(join, ref, topic, 'phx_reply', { status: 'ok', response: {} }), ms);
    if (event === 'phx_join') { this.joined.set(topic, join); ok(); }
    else if (event === 'phx_leave') { this.joined.delete(topic); ok(server.ackLeave); }
    else if (event === 'heartbeat') ok();
    else if (event === 'broadcast') for (const s of server.socks) { const j = s.joined.get(topic); if (s !== this && j) setTimeout(() => s.tell(j, null, topic, 'broadcast', payload), 5); }
  }
  close(code = 1000) { if (this.readyState >= 2) return; this.readyState = 2; setTimeout(() => { this.readyState = 3; this.onclose?.({ code, wasClean: true }); }, 10); }
  /** Sunucu bir kanalı kapatır (oturum süresi dolunca olduğu gibi). */
  shutChannel(topic: string) { const j = this.joined.get(topic)!; this.joined.delete(topic); this.tell(j, j, topic, 'phx_close', {}); }
}
const client = () => createClient('https://ornek.supabase.co', 'anahtar', {
  auth: { persistSession: false, autoRefreshToken: false }, realtime: { transport: FakeSocket as never },
});
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const open = async (...a: Parameters<typeof import('./link')['openLink']>) => {
  const { openLink } = await import('./link');
  const seen: string[] = [];
  const got: unknown[] = [];
  const w = openLink(...a);
  await wait(50);
  const link = await w;
  link.onStatus((s) => seen.push(s));
  link.onPacket((seat, p) => got.push([seat, p]));
  return { link, seen, got, last: () => seen[seen.length - 1] };
};
beforeEach(async () => { await import('./link'); vi.useFakeTimers(); vi.stubGlobal('document', { hidden: false }); Object.assign(server, { socks: [], mute: false, ackLeave: 80, refuse: false }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('iki telefon birbirini duyar', async () => {
  const [a, b] = [await open(client(), 'oda', 0, null), await open(client(), 'oda', 1, null)];
  await wait(300);
  expect([a.last(), b.last()]).toEqual(['open', 'open']);
  a.link.send(['r']);
  await wait(50);
  expect(b.got).toEqual([[0, ['r']]]);
  a.link.close(); b.link.close();
});

it('sunucunun kapattığı kanal kendiliğinden yeniden açılır; boş koltuğun kanalı süren maçı hiç etkilemez', async () => {
  const [a, b] = [await open(client(), 'oda', 0, 2), await open(client(), 'oda', 1, 2)];
  await wait(300);
  server.socks[0].shutChannel('realtime:r:oda:5');
  await wait(100);
  expect(a.last()).toBe('open');
  server.socks[0].shutChannel('realtime:r:oda:0');
  await wait(100);
  expect(a.last()).toBe('lost');
  await wait(3000);
  expect(a.last()).toBe('open');
  a.link.send(['r']);
  await wait(50);
  expect(b.got).toEqual([[0, ['r']]]);
  a.link.close(); b.link.close();
});

it('hat kapatılıp hemen yeniden açılınca da kurulur (koltuk kayması, menüye girip dönme)', async () => {
  const sb = client();
  const first = await open(sb, 'oda', 1, null);
  await wait(300);
  expect(first.last()).toBe('open');
  server.ackLeave = 900;
  first.link.close();
  const { openLink } = await import('./link');
  const seen: string[] = [];
  const w = openLink(sb, 'oda', 0, 2);
  await wait(1500);
  const link = await w;
  link.onStatus((s) => seen.push(s));
  await wait(1500);
  expect(seen[seen.length - 1]).toBe('open');
  link.close();
});

it('bağlı görünüp ses vermeyen soket yoklanınca yenilenir; hiç açılamayan hat baştan kurulur', async () => {
  const a = await open(client(), 'oda', 0, 2);
  await wait(300);
  a.link.probe!();
  await wait(6000);
  expect(server.socks).toHaveLength(1); // sağlam soket yerinde kalır
  const old = server.socks[0];
  const talk = old.send.bind(old);
  old.send = () => {}; // bu soket öldü
  a.link.probe!();
  await wait(12_000);
  expect(server.socks.length).toBeGreaterThan(1);
  expect(a.last()).toBe('open');
  old.send = talk;
  server.refuse = true; // yeni soketler ne açılıyor ne kapanıyor
  server.socks[server.socks.length - 1].close(1006);
  await wait(5000);
  expect(a.last()).toBe('lost');
  server.refuse = false;
  await wait(40_000);
  expect(a.last()).toBe('open');
  a.link.close();
});
