/** Arkadaşlar uçtan uca: her oyuncu kendi modül kopyasıyla, ortak bir sahte depoda. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Channel } from '../services/local';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.stubGlobal('document', { hidden: false, addEventListener: () => {}, removeEventListener: () => {} });
  return { mem, users: 0, calls: 0, member: true, hub: new Map<string, Set<Channel>>() };
});
const services = async () => {
  const { localBackend } = await import('../services/local');
  const b = localBackend(`kisi${h.users++}`, undefined, (name) => {
    const all = h.hub.get(name) ?? h.hub.set(name, new Set()).get(name)!;
    const me: Channel = { onmessage: null, postMessage: (m) => { for (const c of [...all]) if (c !== me) queueMicrotask(() => c.onmessage?.({ data: structuredClone(m) })); }, close: () => void all.delete(me) };
    all.add(me);
    return me;
  });
  const view = b.friends.view;
  b.friends.joined = () => h.member;
  b.friends.view = () => { h.calls++; return view(); };
  return { backend: () => b };
};
const client = async () => {
  vi.resetModules();
  vi.doMock('../services', services);
  const [f, n, g, i, p] = [await import('./friends'), await import('./net'), await import('../store/useGame'), await import('./invite'), await import('../legal/privacy')];
  p.acknowledge(false);
  return { f: f.useFriends, net: n.useNet, game: g.useGame, invite: i.useInvite, init: f.initFriends };
};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => { h.mem.clear(); h.hub.clear(); h.calls = 0; vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

it('yazılan ad kullanıcı adına çevrilir', async () => {
  const { toHandle, validHandle } = await import('./friends');
  expect(['Yunus Dağ', '@Ali', 'ÇAĞRI', 'IŞIK', 'a.b-c', 'Şükrü!?', 'x'.repeat(30)].map(toHandle)).toEqual(['yunus_dag', 'ali', 'cagri', 'isik', 'a_b_c', 'sukru', 'x'.repeat(16)]);
  expect(['ali', 'ab', '1ali', '_ali', 'a_1'].map(validHandle)).toEqual([true, false, false, false, true]);
});

it('istek, kabul, panelden çağırma ve davetle aynı odaya girme', async () => {
  const [a, b] = [await client(), await client()];
  expect(await a.f.getState().setHandle('ali')).toBe(true);
  expect(await b.f.getState().setHandle('ali')).toBe(false);
  expect(b.f.getState().error).toBe('taken');
  expect(await b.f.getState().setHandle('can')).toBe(true);
  expect(await a.f.getState().add('yokboyle')).toBe(false);
  expect(a.f.getState().error).toBe('noUser');
  await a.f.getState().add('can');
  expect(a.f.getState().note).toBe('sent');
  await b.f.getState().refresh();
  expect(b.f.getState().view!.incoming.map((p) => p.handle)).toEqual(['ali']);
  await b.f.getState().add('ali');
  expect(b.f.getState().note).toBe('friends');
  await a.f.getState().refresh();
  expect(a.f.getState().view!.friends).toMatchObject([{ handle: 'can', status: 'online' }]);

  await a.f.getState().call('can');
  const room = a.net.getState().room!;
  expect(room.open).toBe(false);
  expect(a.game.getState().screen).toBe('lobby');
  expect(a.f.getState().called[`${room.id}:can`]).toBe(true);
  await b.f.getState().refresh();
  const [invite] = b.f.getState().view!.invites;
  expect(invite).toMatchObject({ code: room.code, handle: 'ali' });
  b.f.getState().accept(invite);
  expect(b.invite.getState().code).toBe(room.code);
  expect(b.game.getState().screen).toBe('lobby');
  await b.net.getState().join({ name: 'can', banner: 'ottoman' }, room.code); // lobi ekranının yaptığı
  await wait(100);
  expect(a.net.getState().room!.players).toHaveLength(2);
  await b.f.getState().refresh();
  expect(b.f.getState().view!.invites).toEqual([]);
  a.net.getState().leave(); b.net.getState().leave();
});

it('kapatılan davet geri gelmez, aynı kişi sonra yeniden çağırabilir; engellenen kişi bulamaz', async () => {
  const [a, b] = [await client(), await client()];
  await a.f.getState().setHandle('ali'); await b.f.getState().setHandle('can');
  await a.f.getState().add('can'); await b.f.getState().add('ali');
  await a.f.getState().call('can');
  await b.f.getState().refresh();
  b.f.getState().dismiss(b.f.getState().view!.invites[0]);
  await b.f.getState().refresh();
  expect(b.f.getState().view!.invites).toEqual([]);
  await wait(6000);
  await a.f.getState().call('can');
  await b.f.getState().refresh();
  expect(b.f.getState().view!.invites).toHaveLength(1);
  await b.f.getState().remove('ali', true);
  await a.f.getState().refresh();
  expect(a.f.getState().view!.friends).toEqual([]);
  await a.f.getState().add('can');
  expect(a.f.getState().error).toBe('noUser');
  a.net.getState().leave();
});

it('çevrimiçi kaydı olmayan oyuncu paneli açınca sunucuya gidilmez', async () => {
  h.member = false;
  const a = await client();
  await a.f.getState().refresh();
  expect(h.calls).toBe(0);
  expect(a.f.getState().view).toMatchObject({ handle: null, friends: [] });
  h.member = true;
});

it('kullanıcı adı almayan oyuncuda arka planda hiç istek yok; alanda yoklama ekrana göre seyrelir', async () => {
  const a = await client();
  const stop = a.init();
  await wait(120_000);
  expect(h.calls).toBe(0);
  await a.f.getState().setHandle('ali');
  const during = async (ms: number) => { const n = h.calls; await wait(ms); return h.calls - n; };
  a.game.setState({ screen: 'menu' });
  expect(await during(120_000)).toBeLessThanOrEqual(6);
  a.game.setState({ screen: 'game' });
  expect(await during(180_000)).toBeLessThanOrEqual(8);
  a.game.setState({ screen: 'friends' });
  expect(await during(60_000)).toBeGreaterThanOrEqual(5);
  Object.assign(document, { hidden: true });
  expect(await during(120_000)).toBe(0); // uygulama arkadayken bağlanmaz
  Object.assign(document, { hidden: false });
  stop();
});
