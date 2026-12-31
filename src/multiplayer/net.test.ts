/** Oda akışı uçtan uca: her oyuncu kendi modül kopyasıyla, ortak bir sahte depoda oynar. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Channel } from '../services/local';
import { TAKEOVER } from '../config/gameBalance';

const h = vi.hoisted(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.stubGlobal('document', { hidden: false });
  return { mem, users: 0, loss: 0, hub: new Map<string, Set<{ onmessage: ((e: { data: unknown }) => void) | null }>>() };
});
const services = async () => {
  const { localBackend } = await import('../services/local');
  const channel = (name: string): Channel => {
    const all = h.hub.get(name) ?? h.hub.set(name, new Set()).get(name)!;
    const me: Channel = {
      onmessage: null,
      postMessage: (m) => { const data = structuredClone(m); for (const c of [...all]) if (c !== me && Math.random() >= h.loss) queueMicrotask(() => c.onmessage?.({ data })); },
      close: () => void all.delete(me),
    };
    all.add(me);
    return me;
  };
  const b = localBackend(`oyuncu${h.users++}`, undefined, channel);
  return { backend: () => b };
};

const client = async () => { vi.resetModules(); vi.doMock('../services', services); return (await import('./net')).useNet; };
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const me = (name: string) => ({ name, banner: 'ottoman' });

beforeEach(() => { h.loss = 0; h.mem.clear(); h.hub.clear(); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

it('rastgele arama bekleyen odayı bulur, sancakları ayırır ve maç kendiliğinden başlar', async () => {
  const [a, b] = [await client(), await client()];
  await a.getState().quick(me('Ali'));
  expect(a.getState().room).toMatchObject({ open: true, length: 'short' });
  expect(a.getState().startsAt).toBeNull(); // tek başına geri sayım yok
  await b.getState().quick(me('Can'));
  await wait(100);
  expect(b.getState().room!.id).toBe(a.getState().room!.id);
  expect(new Set(a.getState().room!.players.map((p) => p.banner)).size).toBe(2);
  expect(a.getState().startsAt).not.toBeNull();
  await wait(21_000);
  expect(a.getState().match!.cfg).toEqual(b.getState().match!.cfg);
  a.getState().leave(); b.getState().leave();
});

it('davetli odaya rastgele arayan giremez, kodu bilen girer; geri sayım işlemez', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  await b.getState().quick(me('Can'));
  expect(b.getState().room!.id).not.toBe(a.getState().room!.id);
  await c.getState().join(me('Ece'), a.getState().room!.code);
  await wait(60_000);
  expect(a.getState().room!.players).toHaveLength(2);
  expect(a.getState().match).toBeNull();
  for (const x of [a, b, c]) x.getState().leave();
});

it('ortadaki oyuncu çıkınca koltuklar kayar ve hamleler yine herkese ulaşır', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  const code = a.getState().room!.code;
  await b.getState().join(me('Can'), code);
  await c.getState().join(me('Ece'), code);
  await wait(100);
  expect(c.getState().seat).toBe(2);
  b.getState().leave();
  await wait(100);
  a.setState({ setup: { length: 'short', bots: 0, exam: null } });
  await a.getState().start();
  await wait(3000);
  expect(c.getState().seat).toBe(1);
  expect(c.getState().link).toBe('open');
  const free = Object.keys(a.getState().match!.game.regions);
  const [first, second] = a.getState().match!.game.currentPlayer === 0 ? [a, c] : [c, a];
  expect(free.some((id) => first.getState().act(['c', id] as never))).toBe(true);
  await wait(100);
  expect(second.getState().match!.log).toEqual(first.getState().match!.log);
  a.getState().leave(); c.getState().leave();
});

it('ev sahibi çıkınca oda kapanmaz; açık odada maçı sıradaki oyuncu başlatır', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), true);
  await b.getState().quick(me('Can'));
  await c.getState().quick(me('Ece'));
  a.getState().leave();
  await wait(6000);
  expect(b.getState().room!.players.map((p) => [p.name, p.host])).toEqual([['Can', true], ['Ece', false]]);
  await wait(40_000);
  expect(b.getState().match).not.toBeNull();
  expect(c.getState().match!.cfg).toEqual(b.getState().match!.cfg);
  b.getState().leave(); c.getState().leave();
});

it('ev sahibi sınav seçince arkadaşı lobide görür ve maç iki telefonda da o sınavla açılır', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  a.getState().setExam('ayt'); // kimse yokken seçildi
  await b.getState().join(me('Can'), a.getState().room!.code);
  await wait(200);
  expect(b.getState().hostExam).toBe('ayt');
  a.getState().setExam('kpss');
  await wait(50);
  expect(b.getState().hostExam).toBe('kpss');
  await c.getState().join(me('Ece'), a.getState().room!.code); // sonradan gelen de görür
  await wait(200);
  expect(c.getState().hostExam).toBe('kpss');
  await a.getState().start();
  await wait(3000);
  for (const x of [a, b, c]) {
    expect(x.getState().match!.game.exam).toBe('kpss');
    expect(x.getState().match!.log).toEqual([[0, 'e', 'kpss']]);
  }
  for (const x of [a, b, c]) x.getState().leave();
});

it('seçim anında bağlantı yoksa ev sahibinin başkent hamlesiyle birlikte yine gider', async () => {
  const [a, b] = [await client(), await client()];
  await a.getState().create(me('Ali'), false);
  await b.getState().join(me('Can'), a.getState().room!.code);
  a.getState().setExam('tyt');
  await wait(100);
  a.setState({ link: 'lost' });
  await a.getState().start();
  await wait(100);
  expect(a.getState().match!.game.exam).toBeUndefined();
  a.setState({ link: 'open' });
  const free = Object.keys(a.getState().match!.game.regions);
  expect(free.some((id) => a.getState().act(['c', id] as never))).toBe(true);
  await wait(100);
  expect(b.getState().match!.game.exam).toBe('tyt');
  expect(b.getState().match!.log).toEqual(a.getState().match!.log);
  expect(b.getState().match!.log.map((e) => e[1])).toEqual(['e', 'w', 'c']); // tür, gördüğüm sorular, başkent
  a.getState().leave(); b.getState().leave();
});

it('ev sahibi çıkınca yeni ev sahibinin seçimi geçer; genel seçilirse maç geneldir', async () => {
  const [a, b, c] = [await client(), await client(), await client()];
  await a.getState().create(me('Ali'), false);
  const code = a.getState().room!.code;
  a.getState().setExam('ayt');
  await b.getState().join(me('Can'), code);
  await c.getState().join(me('Ece'), code);
  await wait(200);
  expect(c.getState().hostExam).toBe('ayt');
  a.getState().leave();
  await wait(6000);
  expect(c.getState().hostExam).toBeNull();
  await b.getState().start();
  await wait(3000);
  for (const x of [b, c]) expect(x.getState().match!.game.exam).toBeUndefined();
  b.getState().leave(); c.getState().leave();
});

/** İki kişilik maçı başlatıp başkentleri seçtirir. */
async function begin(names = ['Ali', 'Can']) {
  const all: Awaited<ReturnType<typeof client>>[] = [];
  for (const _ of names) all.push(await client()); // sırayla: her biri kendi modül kopyasıyla
  await all[0].getState().create(me(names[0]), false);
  for (const [i, x] of all.slice(1).entries()) await x.getState().join(me(names[i + 1]), all[0].getState().room!.code);
  all[0].setState({ setup: { length: 'short', bots: 0, exam: null } });
  await wait(200);
  await all[0].getState().start();
  await wait(3000);
  for (const x of all) {
    expect(Object.keys(x.getState().match!.game.regions).some((id) => x.getState().act(['c', id]))).toBe(true);
    await wait(50);
  }
  for (const x of all) x.setState({ scenes: [], fx: null });
  return all;
}

it('iki telefon aynı anda emir verince hamleler yolda kesişse de emirler ikisinde de birlikte açılır', async () => {
  const [a, b] = await begin();
  expect(a.getState().act(['p'])).toBe(true);
  expect(a.getState().scenes).toEqual([]); // rakibi bekliyor
  expect(b.getState().act(['p'])).toBe(true); // a'nınki henüz ulaşmadı
  await wait(20);
  for (const x of [a, b]) {
    expect(x.getState().scenes.map((s) => s.kind)).toEqual(['reveal']);
    expect(x.getState().match!.game.round).toBe(2);
  }
  a.getState().leave(); b.getState().leave();
});

it.each([2, 3])('%i telefon baştan sona rastgele oynar: hepsi aynı maçı aynı kazananla bitirir', async (n) => {
  const { mayAct, randomMove } = await import('./testkit');
  const { digest } = await import('./match');
  const all = await begin(['Ali', 'Can', 'Ece'].slice(0, n));
  for (let i = 0; all.some((x) => x.getState().match!.game.phase !== 'ended'); i++) {
    expect(i).toBeLessThan(6000);
    for (const [seat, x] of all.entries()) {
      const m = x.getState().match!;
      if (mayAct(m, seat) && Math.random() < 0.7) x.getState().act(randomMove(m, seat));
      if (Math.random() < 0.5) while (x.getState().scenes.length) x.getState().nextScene();
    }
    if (Math.random() < 0.5) await wait(30);
  }
  await wait(5000);
  const [first] = all.map((x) => x.getState().match!);
  for (const x of all) expect(digest(x.getState().match!)).toBe(digest(first));
  expect(new Set(all.map((x) => x.getState().room!.status))).toEqual(new Set(['done']));
  for (const x of all) x.getState().leave();
}, 30_000);

it('kaybolan hamle ve kopan bağlantı: listeler birleşir, kimsenin emri silinmez', async () => {
  const [a, b] = await begin();
  const { digest } = await import('./match');
  // b'nin hattı kopukken a emrini verir; paket kaybolur
  const lost = [...h.hub.values()].find((s) => s.size === 2)!;
  const ears = [...lost].map((c) => c.onmessage);
  for (const c of lost) c.onmessage = null;
  expect(a.getState().act(['p'])).toBe(true);
  expect(b.getState().act(['p'])).toBe(true);
  await wait(20);
  [...lost].forEach((c, i) => { c.onmessage = ears[i]; });
  expect(a.getState().match!.game.round).toBe(1);
  await wait(40_000); // yaşam sinyali farkı yakalar
  for (const x of [a, b]) expect(x.getState().match!.game.round).toBe(2);
  expect(digest(a.getState().match!)).toBe(digest(b.getState().match!));
  a.getState().leave(); b.getState().leave();
});

it('üç telefon da aynı soruyu görür; sonuçlar son cevapla birlikte, herkeste önce kendi sonucuyla açılır', async () => {
  const { attackableRegions } = await import('../utils/engine');
  const [a, b, c] = await begin(['Ali', 'Can', 'Ece']);
  const free = (x: typeof a, id: string) => attackableRegions(x.getState().match!.game, id);
  const targets: string[] = [];
  for (const [i, x] of [a, b, c].entries()) {
    const to = free(x, `p${i}`).find((r) => !targets.includes(r))!;
    targets.push(to);
    expect(x.getState().act(['a', to, 0])).toBe(true);
  }
  await wait(30);
  for (const x of [a, b, c]) while (x.getState().scenes.length) x.getState().nextScene();
  expect(a.getState().match!.duels).toHaveLength(3);
  expect(new Set([a, b, c].flatMap((x) => x.getState().match!.duels.map((d) => d.question.id))).size).toBe(1);
  b.getState().answer(null, 100);
  c.getState().answer(null, 100);
  await wait(30);
  expect(a.getState().scenes).toEqual([]);
  expect(a.getState().match!.game.round).toBe(1);
  a.getState().answer(null, 100);
  await wait(30);
  for (const [i, x] of [a, b, c].entries()) {
    expect(x.getState().scenes[0]).toMatchObject({ kind: 'result', duel: { attackerId: `p${i}` } });
    expect(x.getState().match!.game.round).toBe(2);
  }
  for (const x of [a, b, c]) x.getState().leave();
});

// ---------- hile, oyalama, kötü bağlantı ----------

type Client = Awaited<ReturnType<typeof client>>;
const log = (x: Client) => x.getState().match!.log;
const seatOf = (x: Client) => x.getState().seat;
/** Bir koltuğun hattından elle paket yollar: değiştirilmiş bir uygulamanın yapabileceği her şey. */
const inject = (seat: number, packet: unknown) => { for (const set of h.hub.values()) for (const c of set) c.onmessage?.({ data: { seat, packet } }); };
/** Telefonlar tek bir sahte depoyu paylaşır; her birinin kendi kaydı burada tutulur. */
const pause = (x: Client) => {
  const { room, seat, match } = x.getState();
  const saved = JSON.stringify({ code: room!.code, roomId: room!.id, seat, cfg: match!.cfg, log: match!.log, proto: PROTO });
  x.getState().suspend();
  return async () => { h.mem.set('bilge-sancak-oda', saved); await x.getState().resume(); };
};
const { PROTO, digest: sum } = await import('./match');
const agree = (all: Client[]) => new Set(all.map((x) => sum(x.getState().match!))).size === 1;
const drop = (x: Client) => { x.setState({ scenes: [], aside: [], fx: null }); };

it('rakip benim adıma hamle yazamaz, kendi eski hamlesini değiştiremez, ben buradayken koltuğuma bot koyamaz', async () => {
  const [a, b] = await begin();
  const before = structuredClone(log(a));
  for (const forged of [[0, 'p'], [0, 't'], [0, 'u']]) {
    inject(1, ['l', [...before, forged]]);
    expect(log(a)).toEqual(before);
  }
  const mine = before.find((e) => e[0] === 1 && e[1] === 'c')!;
  const other = Object.keys(a.getState().match!.game.regions).find((id) => id !== mine[2] && !before.some((e) => e[2] === id))!;
  inject(1, ['l', [...before.map((e) => (e === mine ? [1, 'c', other] : e)), [1, 'p']]]);
  expect(log(a)).toEqual(before);
  inject(1, ['l', [...before, [1, 'p']]]); // kendi yeni hamlesi geçerli
  expect(log(a)).toEqual([...before, [1, 'p']]);
  a.getState().leave(); b.getState().leave();
});

it('rakip üçüncü oyuncunun ağzından hamle uyduramaz; o da bildirince kabul edilir', async () => {
  const [a, b, c] = await begin(['Ali', 'Can', 'Ece']);
  const before = structuredClone(log(a));
  inject(1, ['l', [...before, [2, 'p'], [1, 'p']]]);
  expect(log(a)).toEqual([...before, [1, 'p']]); // yalnızca kendi hamlesi işlendi
  inject(2, ['l', [...before, [2, 'p']]]);
  inject(1, ['l', [...before, [2, 'p'], [1, 'p']]]);
  expect(log(a)).toEqual([...before, [1, 'p'], [2, 'p']]);
  for (const x of [a, b, c]) x.getState().leave();
});

type Phone = Awaited<ReturnType<typeof begin>>[number];
/** Bu telefon turun bütün sorularını cevaplar. */
const answerOut = (x: Phone) => { for (let i = 0; i < 20 && x.getState().match!.duels.length; i++) if (!x.getState().act(['q', 0, 3000]) && !x.getState().act(['f', '']) && !x.getState().act(['x', 'assault'])) break; };

it('soru iki telefonda birden açılır: önce hazır olan ötekini bekler, ses vermeyeni en çok 15 saniye', async () => {
  const { attackableRegions } = await import('../utils/engine');
  const { askedKey } = await import('./match');
  const [a, b] = await begin();
  a.getState().act(['a', attackableRegions(a.getState().match!.game, 'p0')[0], 0]);
  b.getState().act(['p']);
  await wait(50);
  const key = askedKey(a.getState().match);
  expect(key).toBeTruthy();
  expect(askedKey(b.getState().match)).toBe(key); // savaşı olmayana da aynı soru
  a.getState().arrive();
  await wait(3000);
  expect([a, b].map((x) => x.getState().opened)).toEqual([null, null]);
  b.getState().arrive();
  await wait(50);
  expect([a, b].map((x) => x.getState().opened)).toEqual([key, key]);
  a.getState().act(['q', 0, 3000]); b.getState().act(['q', 1, 3000]);
  await wait(50);
  a.getState().leave(); b.getState().leave();

  const [c, d] = await begin();
  c.getState().act(['a', attackableRegions(c.getState().match!.game, 'p0')[0], 0]);
  d.getState().act(['p']);
  await wait(50);
  c.getState().arrive();
  await wait(14_000);
  expect(c.getState().opened).toBeNull();
  await wait(1500);
  expect(c.getState().opened).toBe(askedKey(c.getState().match));
  c.getState().leave(); d.getState().leave();
});

it('bozuk paketler maçı etkilemez, uygulamayı düşürmez', async () => {
  const [a, b] = await begin();
  const before = sum(a.getState().match!);
  for (const p of [null, 5, [], ['m'], ['m', 1, 'a', '__proto__', 0], ['m', 1, 's', '__proto__'], ['m', 1, 'q', 1, null], ['m', NaN, 'p'], ['m', 1, 'constructor'], ['l', [null]], ['l', [[1]]], ['l', {}],
    ['l', [[7, 'p']]], ['h', 5], ['h', 'x'.repeat(99)], ['k', 'yok'], ['i', '9', {}], ['yok']]) expect(() => inject(1, p)).not.toThrow();
  expect(sum(a.getState().match!)).toBe(before);
  expect(a.getState().act(['p'])).toBe(true);
  expect(b.getState().act(['p'])).toBe(true);
  await wait(20);
  expect(agree([a, b])).toBe(true);
  a.getState().leave(); b.getState().leave();
});

it('bağlı kalıp emir vermeyen rakibin yerine iki dakikada bot geçer; maç iptal olmaz, dönünce yerini alır', async () => {
  const [a, b] = await begin();
  expect(a.getState().act(['p'])).toBe(true);
  await wait(80_000);
  expect(a.getState().match!.game.round).toBe(1); // süresi ve payı dolmadan yerine geçilmez
  expect(log(a).some((e) => e[1] === 't')).toBe(false);
  await wait(30_000);
  // Yerine geçen bot saldırmayıp kale diktiyse savaş ve soru çıkmaz: tur kimse cevap vermeden biter
  if (a.getState().match!.game.round !== 1) expect(log(a).some((e) => e[1] === 'a')).toBe(false);
  await wait(20_000);
  // Turun sorusu bana da düştü. Bot onun yerine gedik açtıysa ikinci soru, dönmüş olan oyuncunun kendisine sorulur
  for (let i = 0; i < 4 && a.getState().match!.game.round === 1; i++) {
    answerOut(a);
    await wait(50);
    expect(b.getState().match!.duels.every((d) => !d.result)).toBe(true); // görmediği savaşın kararı ondan beklenmez
    answerOut(b);
    await wait(50);
  }
  expect(a.getState().match!.game.round).toBeGreaterThan(1);
  expect(log(a).some((e) => e[0] === 1 && e[1] === 't')).toBe(true);
  await wait(1000);
  expect(b.getState().match!.game.players[1].isBot).toBe(false); // telefonu açık: yerini kendiliğinden aldı
  expect(agree([a, b])).toBe(true);
  expect([a.getState().error, b.getState().error]).toEqual([null, null]);
  a.getState().leave(); b.getState().leave();
});

it('başkentini seçmeyen ilk oyuncu da maçı kilitleyemez', async () => {
  const [a, b] = [await client(), await client()];
  await a.getState().create(me('Ali'), false);
  await b.getState().join(me('Can'), a.getState().room!.code);
  await a.getState().start();
  await wait(3000);
  await wait(130_000);
  expect(b.getState().match!.game.players[0].capitalId).not.toBeNull();
  expect(agree([a, b])).toBe(true);
  a.getState().leave(); b.getState().leave();
});

it('süresi üst üste dolan oyuncu koltuğunu bota bırakır, dokununca geri alır; dönüş hakkı sınırsız değildir', async () => {
  const [a, b] = await begin();
  a.getState().timeUp();
  expect(log(a).slice(-1)[0]).toEqual([0, 'p']);
  b.getState().act(['p']);
  await wait(20);
  a.getState().timeUp();
  expect(a.getState()).toMatchObject({ resting: true });
  expect(a.getState().match!.game.players[0].isBot).toBe(true);
  a.getState().wake();
  expect(a.getState().match!.game.players[0].isBot).toBe(false);
  await wait(20);
  expect(agree([a, b])).toBe(true);
  for (let i = 1; i < TAKEOVER.max; i++) { expect(a.getState().act(['t'])).toBe(true); a.getState().wake(); }
  expect(a.getState().match!.game.players[0].isBot).toBe(true);
  await wait(20);
  expect(agree([a, b])).toBe(true);
  a.getState().leave(); b.getState().leave();
});

it.each([2, 3])('%i telefon kötü bağlantıda: paketler kaybolur, oyuncular kopup döner; sonunda herkes aynı maçı görür', async (n) => {
  const { mayAct, randomMove } = await import('./testkit');
  for (let game = 0; game < 4; game++) {
    const all = await begin(['Ali', 'Can', 'Ece'].slice(0, n));
    const back = new Map<Client, () => Promise<void>>();
    for (let i = 0; i < 260; i++) {
      h.loss = 0.15;
      for (const x of all) {
        const m = x.getState().match;
        if (!m) continue;
        drop(x);
        const seat = seatOf(x);
        if (m.game.phase !== 'ended' && mayAct(m, seat) && Math.random() < 0.5) x.getState().act(randomMove(m, seat));
        if (m.game.phase !== 'ended' && !back.size && Math.random() < 0.01) back.set(x, pause(x));
      }
      for (const [x, go] of back) if (Math.random() < 0.06) { h.loss = 0; back.delete(x); await go(); }
      await wait(1000);
    }
    h.loss = 0;
    for (const go of back.values()) await go();
    await wait(150_000);
    const live = all.filter((x) => x.getState().match);
    expect(live, 'maç kimsede düşmedi').toHaveLength(n);
    // Bakılan an bir hamlenin yolda olduğu ana denk gelebilir: en geç bir yaşam sinyali sonra herkes aynı yerde olmalı
    for (let i = 0; i < 40 && !agree(live); i++) await wait(1000);
    expect(agree(live), `${game}. maç: ${live.map((x) => log(x).length)}`).toBe(true);
    for (const x of all) x.getState().leave();
    h.hub.clear();
  }
}, 60_000);

it('alan seçecek oyuncu maçtan koparsa yerine bot seçer, öteki telefonda maç kilitlenmez', async () => {
  const { canAttack } = await import('../utils/engine');
  const [a, b] = await begin();
  // İki telefonda da aynı düzen: ikisinin de saldırabildiği boş bir yer
  const spot = (() => {
    const g = a.getState().match!.game;
    return Object.keys(g.regions).find((r) => canAttack(g, 'p0', r) && canAttack(g, 'p1', r)) ?? null;
  })();
  const to = spot ?? 'bursa';
  if (!spot) for (const x of [a, b]) {
    const m = structuredClone(x.getState().match!);
    const near = (await import('../data/regions')).REGION_MAP[to].neighbors.filter((r) => !m.game.regions[r].isCapital);
    m.game.regions[to].owner = null; m.game.regions[near[0]].owner = 'p0'; m.game.regions[near[1]].owner = 'p1';
    x.setState({ match: m });
  }
  expect(a.getState().act(['a', to, 0])).toBe(true);
  expect(b.getState().act(['a', to, 0])).toBe(true);
  await wait(50);
  const duel = () => a.getState().match!.duels[0];
  expect(duel().pick).toBeDefined();
  expect(b.getState().match!.duels[0].pick).toEqual(duel().pick);
  const by = duel().pick!.by;
  const [gone, stays] = by === 'p0' ? [a, b] : [b, a];
  expect(stays.getState().act(['f', 'art'])).toBe(false); // sıra onda değil
  gone.getState().suspend();
  await wait(150_000);
  const left = stays.getState().match!;
  expect(left.game.players[Number(by[1])].isBot).toBe(true);
  expect(left.duels[0].pick?.by).not.toBe(by);
  expect(left.log.some((e) => e[1] === 't' && e[0] === Number(by[1]))).toBe(true);
  stays.getState().leave();
}, 20_000);

it('yaşam sinyali seyrek gider; tek sinyalin kaybolması kimseyi maçtan düşürmez', async () => {
  const [a, b] = await begin();
  const wire = [...h.hub.values()].find((s) => s.size === 2)!;
  const ears = [...wire].map((c) => c.onmessage);
  let sent = 0;
  let deaf = false;
  [...wire].forEach((c, i) => { c.onmessage = (e) => { sent++; if (!deaf) ears[i]?.(e); }; });
  const from = Date.now();
  await wait(60_000);
  expect(sent).toBeLessThanOrEqual(4); // iki telefon, bir dakika: en çok ikişer
  deaf = true; // birer sinyal kaybolur
  await wait(35_000);
  deaf = false;
  await wait(100_000 - (Date.now() - from));
  for (const x of [a, b]) expect(x.getState().match!.game.players.map((p) => p.isBot).slice(0, 2)).toEqual([false, false]);
  a.getState().leave(); b.getState().leave();
});

it('kopan oyuncunun yerine bot geçer; kayıttan dönen oyuncu yerini alır ve maç iki telefonda aynı sürer', async () => {
  const [a, b] = await begin();
  const kept = JSON.stringify({ ...JSON.parse(h.mem.get('bilge-sancak-oda')!), seat: 1 }); // sahte depo ortak: b'nin kaydı
  b.setState({ link: 'lost' }); // haber veremeden kapandı
  b.getState().suspend();
  await wait(60_000);
  expect(a.getState().match!.game.players[1].isBot).toBe(false); // kısa kopuş affedilir
  await wait(35_000);
  expect(a.getState().match!.game.players[1].isBot).toBe(true);
  expect(a.getState().act(['p'])).toBe(true);
  answerOut(a);
  expect(a.getState().match!.game.round).toBeGreaterThan(1); // maç durmadı
  h.mem.set('bilge-sancak-oda', kept);
  await b.getState().resume();
  await wait(5000);
  for (const x of [a, b]) expect(x.getState().match!.game.players[1].isBot).toBe(false);
  expect(agree([a, b])).toBe(true);
  expect(b.getState().act(['p'])).toBe(true);
  expect(a.getState().act(['p'])).toBe(true);
  await wait(200);
  expect(agree([a, b])).toBe(true);
  a.getState().leave(); b.getState().leave();
});

it('uygulamayı arkaya alan oyuncu dönünce yerini hemen alır, rakibini haksız yere düşürmez', async () => {
  // Arkadaki telefonun zamanlayıcısı işlemeye devam eder ama ekranı kapalıdır: ikinci açılan zamanlayıcı b'nin
  const real = globalThis.setInterval;
  let made = 0;
  let away = false;
  vi.stubGlobal('setInterval', (fn: () => void, ms: number) => {
    const mine = made++;
    return real(() => { (document as { hidden: boolean }).hidden = away && mine === 1; fn(); (document as { hidden: boolean }).hidden = false; }, ms);
  });
  const [a, b] = await begin();
  away = true;
  await wait(100_000);
  expect(a.getState().match!.game.players[1].isBot).toBe(true);
  away = false;
  await wait(6000);
  for (const x of [a, b]) expect(x.getState().match!.game.players.slice(0, 2).map((p) => p.isBot)).toEqual([false, false]);
  expect(agree([a, b])).toBe(true);
  a.getState().leave(); b.getState().leave();
  vi.stubGlobal('setInterval', real);
});

it('hazır söz karşıya ulaşır; sık yollanan ve listede olmayan söz gösterilmez, maç etkilenmez', async () => {
  const [a, b] = [await client(), await client()];
  await a.getState().create(me('Ali'), false);
  await b.getState().join(me('Can'), a.getState().room!.code);
  await wait(100);
  expect(a.getState().say(2)).toBe(false); // lobide söz yok
  await a.getState().start();
  await wait(3000);
  const before = b.getState().match!.log.length;
  expect(a.getState().say(2)).toBe(true);
  await wait(50);
  expect(b.getState().said[0]).toMatchObject({ word: 2 });
  expect(a.getState().said[0]).toMatchObject({ word: 2 });
  expect(a.getState().say(3)).toBe(false); // birkaç saniyede bir
  expect(a.getState().say(99)).toBe(false);
  await wait(5100);
  expect(a.getState().say(12)).toBe(true);
  await wait(50);
  expect(b.getState().said[0]).toMatchObject({ word: 12 });
  expect(b.getState().match!.log).toHaveLength(before);
  a.getState().leave(); b.getState().leave();
  expect(b.getState().said).toEqual({});
});
