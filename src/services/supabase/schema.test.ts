/** Sunucu kurallarını gerçek PostgreSQL'de (PGlite) sınar: önce ilk şema, sonra 0002–0007 yükseltmeleri. auth, realtime ve cron taklittir. */
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { RANKED, rankedPoints } from '../../config/gameBalance';
import type { GameLength } from '../../types';

const sql = (f: string) => readFileSync(`docs/sunucu/${f}`, 'utf8');
const U = Array.from({ length: 9 }, (_, i) => `00000000-0000-0000-0000-00000000000${i + 1}`);
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync('scripts/sahte-supabase.sql', 'utf8'));
  await db.exec(sql('sema.sql').replace('create extension if not exists pg_cron;', ''));
  // Yükseltmeden önce açılmış oda ve profil bozulmamalı
  await db.query('insert into auth.users(id) values ($1)', [U[8]]);
  await as(8, `select save_profile('Eski','russia')`);
  await as(8, `select create_room('normal',4,3)`);
  await db.exec(sql('0002-oda-ve-siralama.sql'));
  await db.exec(sql('0003-arkadaslar.sql'));
  await db.exec(sql('0004-saglamlastirma.sql'));
  await db.exec(sql('0005-kilit-sirasi.sql'));
  await db.exec(sql('0006-uyelik.sql'));
  await db.exec(sql('0007-gunluk-hak.sql')); // kapalı gelir: buradaki kuralların hiçbiri değişmemeli
}, 60_000);

beforeEach(async () => {
  await db.exec(`truncate match_rooms, match_results, weekly_scores, weekly_rewards, weekly_closed, name_reports, rate_limits, profiles cascade; delete from auth.users;`);
  for (const [i, u] of U.entries()) {
    await db.query('insert into auth.users(id) values ($1)', [u]);
    await as(i, `select save_profile('Oyuncu ${i}','ottoman')`);
  }
});

async function as<T = any>(i: number | null, q: string, p: unknown[] = []): Promise<T> {
  await db.exec(`reset role; select set_config('t.uid','${i === null ? '' : U[i]}',false); set role ${i === null ? 'anon' : 'authenticated'};`);
  try {
    const row = (await db.query(q, p)).rows[0] as Record<string, T> | undefined;
    return row ? Object.values(row)[0] : (undefined as T);
  } finally { await db.exec('reset role'); }
}
const one = async (q: string, p: unknown[] = []) => Object.values((await db.query(q, p)).rows[0] as object)[0];

/** Maçı kurar ve herkese kazananı bildirtir. */
async function play(players: number[], winner = 0, length: GameLength = 'short', claims = players) {
  const room = await as(players[0], `select create_room($1,4,3)`, [length]);
  for (const p of players.slice(1)) expect((await as(p, `select join_room($1,4,3)`, [room.code])).error).toBeUndefined();
  await as(players[0], `select start_room($1,$2,0)`, [room.id, length]);
  await db.query(`update match_rooms set started_at = now() - interval '15 minutes' where id = $1`, [room.id]);
  let done = false;
  for (const p of claims) done = await as(p, `select finish_room($1,$2)`, [room.id, winner]);
  return { id: room.id as string, done };
}
const week = (i: number) => as(i, `select leaderboard('week')`);
const reset = () => db.exec('truncate rate_limits');

it('aynı anda rastgele oda arayanlar aynı odada buluşur; davetli oda bulunmaz', async () => {
  const hidden = await as(5, `select create_room('normal',4,3)`);
  expect(hidden.open).toBe(false);
  const a = await as(0, `select quick_match(4,3)`);
  expect(a).toMatchObject({ open: true, status: 'lobby', length: 'short' });
  expect(a.id).not.toBe(hidden.id);
  const b = await as(1, `select quick_match(4,2)`);
  expect(b.id).toBe(a.id);
  expect(b.qv).toBe(2);
  expect(b.players).toHaveLength(2);
  expect((await as(2, `select quick_match(5,3)`)).id).not.toBe(a.id); // farklı sürüm
});

it('uygulamayı kapatan ev sahibinin odası rastgele aramada çıkmaz ve temizlenir', async () => {
  const a = await as(0, `select quick_match(4,3)`);
  await db.exec(`update room_players set last_seen = now() - interval '80 seconds'`);
  const b = await as(1, `select quick_match(4,3)`);
  expect(b.id).not.toBe(a.id);
  await db.query(`update room_players set last_seen = now() - interval '3 minutes' where room_id = $1`, [a.id]);
  await db.exec('select private.cleanup()');
  expect(await one('select count(*)::int from match_rooms')).toBe(1);
});

it('davetli oda, ev sahibi daveti gönderirken uygulamadan 10 dakika çıksa da yaşar', async () => {
  const a = await as(0, `select create_room('normal',4,3)`);
  await db.exec(`update room_players set last_seen = now() - interval '10 minutes'; update match_rooms set last_active = now() - interval '10 minutes'; select private.cleanup()`);
  expect((await as(1, `select join_room($1,4,3)`, [a.code])).players).toHaveLength(2);
});

it('ev sahibi çıkınca oda sıradaki oyuncuya geçer; başlarken koltuklar ardışık olur', async () => {
  const r = await as(0, `select create_room('normal',4,3)`);
  for (const p of [1, 2]) await as(p, `select join_room($1,4,3)`, [r.code]);
  await as(0, `select leave_room($1)`, [r.id]);
  const v = await as(1, `select room_view($1)`, [r.id]);
  expect(v.players.map((p: any) => [p.seat, p.host])).toEqual([[1, true], [2, false]]);
  const s = await as(1, `select start_room($1,'short',5)`, [r.id]);
  expect(s.players.map((p: any) => p.seat)).toEqual([0, 1]);
  expect(s.bots).toBe(4); // toplam 6 devlet
  expect(s.seed).toBeTruthy();
});

it('açık odayı misafir ancak ev sahibi 30 saniye başlatmazsa başlatır; davetli odayı hiç başlatamaz', async () => {
  const a = await as(0, `select quick_match(4,3)`);
  await as(1, `select quick_match(4,3)`);
  await expect(as(1, `select start_room($1,'short',1)`, [a.id])).rejects.toThrow(/cannot_start/);
  await db.exec(`update match_rooms set joined_at = now() - interval '35 seconds'`);
  expect((await as(1, `select start_room($1,'short',1)`, [a.id])).status).toBe('playing');
  const b = await as(2, `select create_room('normal',4,3)`);
  await as(3, `select join_room($1,4,3)`, [b.code]);
  await db.exec(`update match_rooms set joined_at = now() - interval '5 minutes'`);
  await expect(as(3, `select start_room($1,'short',1)`, [b.id])).rejects.toThrow(/cannot_start/);
  await expect(as(4, `select start_room($1,'short',1)`, [b.id])).rejects.toThrow(/cannot_start/);
});

it('puan tablosu uygulamadaki formülle aynı', async () => {
  for (const len of ['short', 'normal', 'long'] as const) for (let n = 2; n <= 6; n++) for (const won of [true, false]) {
    expect(await one('select private.points($1,$2,$3)', [len, n, won]), `${len} ${n} ${won}`).toBe(rankedPoints(len, n, won));
  }
  for (const len of ['short', 'normal', 'long'] as const) expect(await one('select private.min_minutes($1)', [len])).toBe(RANKED.minMinutes[len]);
});

it('herkes onaylayınca puan yazılır; tek kişinin sözü ya da çelişen söz yetmez', async () => {
  const m = await play([0, 1], 0, 'normal', [0]);
  expect(m.done).toBe(false);
  expect(await as(0, `select match_points($1)`, [m.id])).toBeNull();
  expect(await as(1, `select finish_room($1,1)`, [m.id])).toBe(false); // çelişki
  expect((await week(0)).rows).toEqual([]);
  expect(await as(1, `select finish_room($1,0)`, [m.id])).toBe(true);
  expect(await as(0, `select match_points($1)`, [m.id])).toMatchObject({ points: 45, week: 45, rank: 1 });
  expect(await as(1, `select match_points($1)`, [m.id])).toMatchObject({ points: 15, rank: 2 });
  await expect(as(3, `select finish_room($1,0)`, [(await play([0, 1], 0, 'short', [])).id])).rejects.toThrow(/not_member/);
});

it('maçı bırakan rakip kazananın puanını engelleyemez, kendisi puan alamaz', async () => {
  const m = await play([0, 1], 0, 'short', [0]);
  expect(m.done).toBe(false);
  await db.exec(`update room_players set last_seen = now() - interval '4 minutes' where claim is null; select private.cleanup()`);
  expect(await as(0, `select match_points($1)`, [m.id])).toMatchObject({ points: 30 });
  expect(await as(1, `select match_points($1)`, [m.id])).toMatchObject({ points: 0 });
  // "Odadan çık" diyen beklenmez
  const n = await play([2, 3], 0, 'short', []);
  await as(3, `select leave_room($1)`, [n.id]);
  expect(await as(2, `select finish_room($1,0)`, [n.id])).toBe(true);
  // Kazananın yeni oda kurması bekleyen onayı silmez
  await reset();
  const k = await play([4, 5], 0, 'short', [4]);
  await as(4, `select create_room('short',4,3)`);
  await db.exec(`update room_players set last_seen = now() - interval '4 minutes' where claim is null and room_id = '${k.id}'; select private.cleanup()`);
  expect(await as(4, `select match_points($1)`, [k.id])).toMatchObject({ points: 30 });
});

it('aynı rakiple günde 3 maçtan sonrası ve çok kısa maç puan getirmez', async () => {
  for (let i = 0; i < 4; i++) { await play([0, 1]); await reset(); }
  expect((await week(0)).me).toMatchObject({ points: 90, wins: 3 });
  await play([0, 2]);
  expect((await week(0)).me).toMatchObject({ points: 120, wins: 4 });
  expect(await one('select wins from profiles where id=$1', [U[0]])).toBe(5); // galibiyet sayılır, puan gelmez
  await reset();
  const r = await as(3, `select create_room('short',4,3)`);
  await as(4, `select join_room($1,4,3)`, [r.code]);
  await as(3, `select start_room($1,'short',0)`, [r.id]);
  for (const p of [3, 4]) await as(p, `select finish_room($1,0)`, [r.id]);
  expect(await as(3, `select match_points($1)`, [r.id])).toMatchObject({ points: 0, rank: null });
});

it('takma ad yalnızca izin verince başkasına görünür; hesap numarası hiç görünmez', async () => {
  await play([0, 1]);
  const seen = async () => (await week(1)).rows[0];
  expect(await seen()).toMatchObject({ rank: 1, name: null, me: false });
  expect((await week(0)).rows[0].name).toBe('Oyuncu 0');
  await as(0, 'select set_listed(true)');
  expect((await seen()).name).toBe('Oyuncu 0');
  expect(JSON.stringify(await week(1))).not.toContain(U[0]);
  const { tag } = await seen();
  for (const p of [4, 5, 6]) await as(p, 'select report_name($1)', [tag]); // puanlı maçı olmayanın bildirimi tek başına ad gizletmez
  expect((await seen()).name).toBe('Oyuncu 0');
  await reset();
  await play([2, 3]);
  for (const p of [1, 2]) await as(p, 'select report_name($1)', [tag]);
  expect((await seen()).name).toBe('Oyuncu 0');
  await as(2, 'select report_name($1)', [tag]); // aynı kişi iki kez sayılmaz
  expect((await seen()).name).toBe('Oyuncu 0');
  await as(3, 'select report_name($1)', [tag]);
  expect((await seen()).name).toBeNull();
  expect((await week(0)).nameHidden).toBe(true);
  await as(0, `select save_profile('Yeni Ad','ottoman')`);
  expect((await seen()).name).toBe('Yeni Ad');
});

it('uygunsuz ya da kişisel bilgi içeren ad temizlenir', async () => {
  const clean = (n: string) => one('select private.clean_name($1)', [n]);
  for (const [n, want] of [['  Kara \n Murat ', 'Kara Murat'], ['Şehzade İlyas', 'Şehzade İlyas'], ['Klasik Musiki', 'Klasik Musiki'], ['Amina', 'Amina'], ['Piçoğlu', 'Piçoğlu'],
    ['', 'Oyuncu'], ['S1KT1R git', 'Oyuncu'], ['o.r.o.s.p.u', 'Oyuncu'], ['AMK', 'Oyuncu'], ['0532 111 22 33', 'Oyuncu'], ['a@b.com', 'Oyuncu']]) expect(await clean(n), n).toBe(want);
});

it('biten haftanın ilk üçü bir kez ödül alır; ödül bir kez teslim edilir', async () => {
  for (const g of [[0, 1], [0, 2], [2, 3], [1, 4]]) { await play(g); await reset(); }
  const before = await week(0);
  expect(before.endsIn).toBeGreaterThan(0);
  expect(before.endsIn).toBeLessThanOrEqual(7 * 86400);
  await db.exec(`update weekly_scores set week = week - 7; select private.cleanup(); select private.cleanup()`);
  expect(await one('select count(*)::int from weekly_rewards')).toBe(3);
  const rewards = await as(0, 'select my_rewards()');
  expect(rewards).toMatchObject([{ rank: 1, points: 60 }]);
  await as(3, 'select claim_reward($1)', [rewards[0].week]); // başkası alamaz
  expect(await as(0, 'select my_rewards()')).toHaveLength(1);
  await as(0, 'select claim_reward($1)', [rewards[0].week]);
  expect(await as(0, 'select my_rewards()')).toEqual([]);
  const now = await week(0);
  expect(now).toMatchObject({ rows: [], medals: [1, 0, 0], me: null });
  expect(now.lastWeek.map((r: any) => r.rank)).toEqual([1, 2, 3]);
  expect((await as(0, `select leaderboard('all')`)).me).toMatchObject({ rank: 1, points: 60 });
});

it('hafta Türkiye saatiyle pazartesi başlar', async () => {
  expect(await one(`select private.week('2027-01-03 20:59:59+00')::text`)).toBe('2026-12-28');
  expect(await one(`select private.week('2027-01-03 21:00:00+00')::text`)).toBe('2027-01-04');
});

it('tablolara doğrudan erişim, oturumsuz çağrı ve iç işlevler kapalı; hesap silinince her şey gider', async () => {
  await play([0, 1]);
  for (const t of ['weekly_scores', 'weekly_rewards', 'name_reports', 'weekly_closed', 'match_rooms']) await expect(as(0, `select * from ${t}`), t).rejects.toThrow(/permission/);
  await expect(as(0, `update profiles set points = 9999`)).rejects.toThrow(/permission/);
  for (const f of [`settle('${U[0]}')`, 'close_weeks()', `exit_lobby('${U[0]}','${U[0]}')`, 'cleanup()', `new_room('short',4,3,true,0)`]) await expect(as(0, `select private.${f}`), f).rejects.toThrow(/permission/);
  for (const f of [`leaderboard('week')`, 'quick_match(4,3)', 'my_rewards()', `create_room('short',4,3)`, 'set_listed(true)']) await expect(as(null, `select ${f}`), f).rejects.toThrow(/permission/);
  await as(0, 'select delete_account()');
  expect(await one('select count(*)::int from weekly_scores')).toBe(1);
  expect(await one('select count(*)::int from match_results')).toBe(1);
});

// ---------- 0003: arkadaşlar ----------
const names = ['ali', 'can', 'ece', 'mert'];
const named = async () => { for (const [i, n] of names.entries()) expect(await as(i, 'select set_handle($1)', [n])).toEqual({ handle: n }); };
const view = (i: number) => as(i, 'select friends_view()');
const befriend = async (a: number, b: number) => { await as(a, 'select friend_add($1)', [names[b]]); expect(await as(b, 'select friend_add($1)', [names[a]])).toEqual({ status: 'friends' }); };

it('kullanıcı adı tektir; büyük harf aynı addır; uygunsuz ve resmî görünen adlar alınamaz', async () => {
  await named();
  expect(await as(4, "select set_handle('ALI')")).toEqual({ error: 'taken' });
  for (const bad of ['ab', '1ali', 'a b', 'çınar', 'x'.repeat(17), 'orospu1', 'admin_ali', 'yolgezer', 'a5551234567', 'got_x', null]) {
    await reset();
    expect(await as(4, 'select set_handle($1)', [bad]), String(bad)).toEqual({ error: 'bad_handle' });
  }
  expect(await as(0, "select set_handle('ali_2')")).toEqual({ handle: 'ali_2' }); // değiştirince eskisi boşa çıkar
  expect(await as(4, "select set_handle('ali')")).toEqual({ handle: 'ali' });
});

it('arkadaşlık karşılıklı onayla kurulur; red ve çıkarma iki tarafta da siler', async () => {
  await named();
  expect(await as(0, "select friend_add(' Can ')")).toEqual({ status: 'sent' });
  expect(await as(0, "select friend_add('can')")).toEqual({ status: 'sent' }); // yinelenen istek
  expect(await view(0)).toMatchObject({ friends: [], outgoing: [{ handle: 'can' }] });
  expect(await view(1)).toMatchObject({ friends: [], incoming: [{ handle: 'ali' }] });
  expect(await as(1, "select friend_add('ali')")).toEqual({ status: 'friends' });
  expect((await view(0)).friends).toEqual([{ handle: 'can', banner: 'ottoman', status: 'online' }]);
  expect((await view(1)).friends[0].handle).toBe('ali');
  await as(1, "select friend_remove('ali')");
  expect((await view(0)).friends).toEqual([]);
  await as(0, "select friend_add('can')");
  await as(1, "select friend_remove('ali')"); // reddet
  expect((await view(0)).outgoing).toEqual([]);
  expect(await as(0, "select friend_add('ali')")).toEqual({ error: 'self' });
  expect(await as(0, "select friend_add('kimse')")).toEqual({ error: 'no_user' });
  expect(await as(5, "select friend_add('ali')")).toEqual({ error: 'bad_handle' }); // kullanıcı adı olmayan istek gönderemez
});

it('engelleyen kişi bulunamaz; engeli koyan isterse yeniden ekler', async () => {
  await named();
  await befriend(0, 1);
  await as(1, "select friend_remove('ali', true)");
  expect(await as(0, "select friend_add('can')")).toEqual({ error: 'no_user' });
  expect(await as(1, "select friend_add('ali')")).toEqual({ status: 'sent' });
  expect(await as(0, "select friend_add('can')")).toEqual({ status: 'friends' });
});

it('çevrimiçi bilgisi: açık, maçta, kapalı ve gizli; yanıtta hesap numarası yoktur', async () => {
  await named();
  await befriend(0, 1);
  const status = async () => (await view(0)).friends[0].status;
  expect(await status()).toBe('online');
  await db.query("update profiles set seen_at = now() - interval '2 minutes' where id = $1", [U[1]]);
  expect(await status()).toBe('off');
  await play([1, 2], 0, 'short', []);
  expect(await status()).toBe('game');
  await as(1, 'select set_online_visible(false)');
  expect(await status()).toBe('off');
  expect((await view(1)).visible).toBe(false);
  expect(JSON.stringify([await view(0), await view(1)])).not.toMatch(/00000000-0000/);
});

it('odaya yalnızca arkadaş, yalnızca odadaki kişi tarafından çağrılır; davet oda başlayınca ya da kabul edilince düşer', async () => {
  await named();
  await befriend(0, 1);
  const room = await as(0, "select create_room('short',7,3)");
  const call = (i: number, h: string) => as(i, 'select invite_friend($1,$2)', [room.id, h]);
  expect(await call(0, 'ece')).toEqual({ error: 'no_user' }); // arkadaşı değil
  expect(await call(1, 'ali')).toEqual({ error: 'not_found' }); // odada değil
  expect(await call(0, 'can')).toEqual({ status: 'sent' });
  expect(await call(0, 'can')).toEqual({ status: 'sent' });
  expect((await view(1)).invites).toEqual([{ code: room.code, handle: 'ali', banner: 'ottoman' }]);
  await as(2, 'select drop_invite($1)', [room.code]); // başkasının davetini düşüremez
  expect((await view(1)).invites).toHaveLength(1);
  await as(1, 'select join_room($1,7,3)', [room.code]);
  expect((await view(1)).invites).toEqual([]);
  await as(1, 'select leave_room($1)', [room.id]);
  expect((await view(1)).invites).toHaveLength(1);
  await as(1, 'select drop_invite($1)', [room.code]);
  expect((await view(1)).invites).toEqual([]);
  await call(0, 'can');
  await as(0, 'select leave_room($1)', [room.id]); // oda silindi, davet de
  expect((await view(1)).invites).toEqual([]);
  expect(await one('select count(*)::int from room_invites')).toBe(0);
});

it('istek sayısı sınırlıdır; başarısız arama da sayılır', async () => {
  await named();
  for (let i = 0; i < 20; i++) await as(0, "select friend_add('kimse')");
  await expect(as(0, "select friend_add('can')")).rejects.toThrow(/rate_limited/);
});

it('tablolar ve iç işlevler kapalı; hesap silinince arkadaşlık, engel ve davet de silinir', async () => {
  await named();
  await befriend(0, 1);
  await as(0, "select friend_remove('ece', true)");
  const room = await as(0, "select create_room('short',7,3)");
  await as(0, 'select invite_friend($1,$2)', [room.id, 'can']);
  for (const t of ['friendships', 'friend_blocks', 'room_invites']) await expect(as(0, `select * from ${t}`), t).rejects.toThrow(/permission/);
  await expect(as(0, "update profiles set handle = 'x'")).rejects.toThrow(/permission/);
  for (const f of ["by_handle('ali')", `presence('${U[0]}')`, `are_friends('${U[0]}','${U[1]}')`]) await expect(as(0, `select private.${f}`), f).rejects.toThrow(/permission/);
  for (const f of ['friends_view()', "set_handle('ali')", "friend_add('ali')", "friend_remove('ali')", "drop_invite('ABC234')", 'set_online_visible(true)']) await expect(as(null, `select ${f}`), f).rejects.toThrow(/permission/);
  await as(0, 'select delete_account()');
  for (const t of ['friendships', 'friend_blocks', 'room_invites']) expect(await one(`select count(*)::int from ${t}`), t).toBe(0);
  expect((await view(1)).friends).toEqual([]);
});

it('uygulamayı açan kullanıcı adlı misafir silinmez, 30 gün açmayan silinir; bekleyen eski istek düşer', async () => {
  await named();
  await as(0, "select friend_add('can')");
  await as(2, "select friend_add('can')");
  await db.exec(`update auth.users set is_anonymous = true, created_at = now() - interval '40 days';
    update profiles set seen_at = now() - interval '31 days' where handle = 'mert';
    update friendships set created_at = now() - interval '91 days' where from_id = '${U[0]}'; select private.cleanup_daily()`);
  expect((await db.query('select handle from profiles order by handle')).rows.map((r: any) => r.handle)).toEqual(['ali', 'can', 'ece']);
  expect((await view(1)).incoming.map((r: any) => r.handle)).toEqual(['ece']);
});

// ---------- 0004: sağlamlaştırma ----------
const start = async (players: number[], length: GameLength = 'short') => {
  const room = await as(players[0], 'select create_room($1,4,3)', [length]);
  for (const p of players.slice(1)) await as(p, 'select join_room($1,4,3)', [room.code]);
  await as(players[0], 'select start_room($1,$2,0)', [room.id, length]);
  return room;
};
const count = (t: string) => one(`select count(*)::int from ${t}`);

it('aynı iki oyuncu art arda maç açarak sunucudaki yeri dolduramaz', async () => {
  const rooms: string[] = [];
  for (let i = 0; i < 30; i++) {
    rooms.push((await start([0, 1])).id);
    await reset();
    // Dört dakika geçer; iki oyuncu bütün eski odaları açık tutmayı dener
    await db.exec("update match_rooms set last_active = last_active - interval '4 minutes'; update room_players set last_seen = greatest(last_seen - interval '4 minutes', 'epoch') where last_seen > 'epoch'");
    for (const id of rooms) for (const p of [0, 1]) await as(p, 'select touch_room($1)', [id]);
    await reset();
    await db.exec('select private.cleanup()');
  }
  expect(await count('match_rooms')).toBeLessThanOrEqual(2);
  expect((await as(5, 'select quick_match(4,3)')).error).toBeUndefined();
});

it('yer sayımı kişiye göredir: 190 farklı kişi bağlıyken yeni oyuncu alınmaz, sessiz kalan ve odadaki oyuncu sayılmaz', async () => {
  const own = await as(0, "select create_room('normal',4,3)");
  await db.exec(`insert into auth.users(id) select ('10000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 190) g;
    insert into profiles(id) select id from auth.users where id::text like '1%';
    insert into match_rooms(code, host_id, status, proto, questions_v) select 'AAAAA' || chr(65 + g), ('10000000-0000-0000-0000-' || lpad((g * 6 + 1)::text, 12, '0'))::uuid, 'playing', 4, 3 from generate_series(0, 7) g;
    insert into match_rooms(code, host_id, status, proto, questions_v) select 'BBB' || translate(lpad(g::text, 3, '0'), '01', 'YZ'), ('10000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'playing', 4, 3 from generate_series(1, 24) g;
    insert into room_players(room_id, seat, user_id) select r.id, (u.n - 1) % 6, u.id from (select id, row_number() over (order by code) n from match_rooms where status = 'playing') r
      join (select id, row_number() over (order by id) n from auth.users where id::text like '1%') u on (u.n - 1) / 6 + 1 = r.n`);
  expect(await one("select count(distinct user_id)::int from room_players where user_id::text like '1%'")).toBe(190);
  expect(await as(5, "select create_room('normal',4,3)")).toEqual({ error: 'server_full' });
  expect(await as(5, 'select quick_match(4,3)')).toEqual({ error: 'server_full' });
  expect(await as(5, 'select join_room($1,4,3)', [own.code])).toEqual({ error: 'server_full' });
  expect((await as(0, 'select join_room($1,4,3)', [own.code])).id).toBe(own.id); // odadaki oyuncu geri dönebilir
  await db.exec("update room_players set last_seen = now() - interval '4 minutes' where user_id::text like '1%' and seat = 0");
  expect((await as(5, "select create_room('normal',4,3)")).error).toBeUndefined();
});

it('bir oyuncu aynı anda tek maçtan sonuç alır: başka odaya geçtiği maça dönemez, sonucunu bildiremez', async () => {
  const a = await start([0, 1]);
  const b = await start([0, 1]);
  await db.exec("update match_rooms set started_at = now() - interval '1 hour'");
  expect(await as(0, 'select join_room($1,4,3)', [a.code])).toEqual({ error: 'not_found' });
  for (const p of [0, 1]) expect(await as(p, 'select finish_room($1,0)', [a.id])).toBe(false);
  expect(await count('match_results')).toBe(0);
  await as(0, 'select finish_room($1,0)', [b.id]);
  expect(await as(1, 'select finish_room($1,0)', [b.id])).toBe(true);
  expect((await week(0)).me).toMatchObject({ points: 30, wins: 1 });
  // Bağlantısı kopan (maçı bırakmayan) oyuncu koduyla döner
  await reset();
  const c = await start([2, 3]);
  await db.exec("update room_players set last_seen = now() - interval '4 minutes' where seat = 1");
  expect((await as(3, 'select join_room($1,4,3)', [c.code])).status).toBe('playing');
});

it('puan için en kısa süre maç uzunluğuna göredir', async () => {
  for (const [i, len] of (['short', 'normal', 'long'] as const).entries()) for (const [k, extra] of ([-1, 1] as const).entries()) {
    const pair = [[0, 1], [2, 3], [4, 5]][i];
    const r = await start(pair, len);
    await db.query('update match_rooms set started_at = now() - make_interval(mins => $2) where id = $1', [r.id, RANKED.minMinutes[len] + extra]);
    for (const p of pair) await as(p, 'select finish_room($1,0)', [r.id]);
    expect((await as(pair[0], 'select match_points($1)', [r.id])).points, `${len} ${extra}`).toBe(k ? rankedPoints(len, 2, true) : 0);
  }
});

it('iki kişi farklı kazanan bildirirse maç bir dakika sonra kazanansız kapanır; yalan söyleyen kazanamaz', async () => {
  const m = await play([0, 1], 0, 'short', [0]);
  expect(await as(1, 'select finish_room($1,1)', [m.id])).toBe(false);
  await db.exec('select private.cleanup()');
  expect(await as(0, 'select match_points($1)', [m.id])).toBeNull();
  await db.exec("update match_rooms set dispute_at = now() - interval '61 seconds'; select private.cleanup()");
  for (const p of [0, 1]) expect(await as(p, 'select match_points($1)', [m.id])).toMatchObject({ points: 10 });
  expect((await db.query('select wins, losses from profiles where id = any($1)', [[U[0], U[1]]])).rows).toEqual([{ wins: 0, losses: 0 }, { wins: 0, losses: 0 }]);
});

it('üç ve daha çok kişilik maçta çoğunluğun bildirdiği kazanır', async () => {
  const m = await play([0, 1, 2], 0, 'short', [0, 1]);
  expect(m.done).toBe(false); // üçüncü oyuncu beklenir
  expect(await as(2, 'select finish_room($1,2)', [m.id])).toBe(true);
  expect(await as(0, 'select match_points($1)', [m.id])).toMatchObject({ points: 40 });
  expect(await as(2, 'select match_points($1)', [m.id])).toMatchObject({ points: 10 });
  await reset();
  const n = await play([3, 4, 5, 6], 0, 'short', [3, 4]); // ikiye iki: çoğunluk yok
  await as(5, 'select finish_room($1,2)', [n.id]);
  expect(await as(6, 'select finish_room($1,2)', [n.id])).toBe(false);
});

it('hiçbir işlev sınırsız çağrılamaz; hatalı girdi veritabanına ulaşmaz; hesap silme sınırlanmaz', async () => {
  await named();
  const room = await start([0, 1]);
  await db.query("insert into rate_limits values ($1, 'call', date_bin('10 minutes', now(), 'epoch'), 900) on conflict (user_id, action, window_at) do update set hits = 900", [U[0]]);
  for (const f of ["save_profile('Ad','ottoman')", 'friends_view()', 'my_rewards()', 'set_listed(true)', 'set_online_visible(true)', "friend_remove('can')", "drop_invite('ABC234')", "claim_reward('2026-12-28')",
    ...['room_view', 'touch_room', 'leave_room', 'match_points', 'start_room'].map((x) => `${x}('${room.id}')`), `finish_room('${room.id}',0)`]) await expect(as(0, `select ${f}`), f).rejects.toThrow(/rate_limited/);
  await expect(as(0, "select create_room('bozuk',4,3)")).rejects.toThrow(/bad_input/);
  await expect(as(0, "select backup_save(repeat('x', 9000), 1)")).rejects.toThrow(/too_big/);
  for (const f of ['tick()', "min_minutes('short')", `show_room('${room.id}')`]) await expect(as(0, `select private.${f}`), f).rejects.toThrow(/permission/);
  await as(0, 'select delete_account()');
  expect(await one('select count(*)::int from profiles where id = $1', [U[0]])).toBe(0);
});

it('yoğun ama olağan kullanım sınıra takılmaz', async () => {
  // Lobide 5 saniyede bir oda yoklaması, menüde 10 saniyede bir arkadaş listesi: 10 dakikada 180 çağrı
  const r = await as(0, "select create_room('normal',4,3)");
  for (let i = 0; i < 120; i++) await as(0, 'select room_view($1)', [r.id]);
  for (let i = 0; i < 60; i++) await as(0, 'select friends_view()');
  expect(await one("select max(hits) from rate_limits where action = 'call'")).toBeLessThan(900 / 4);
});

it('misafir oturumu çevrimiçi hiçbir şey yapamaz, ama verisini silebilir', async () => {
  const room = await as(1, "select create_room('normal',4,3)");
  await db.exec("select set_config('t.guest','on',false)");
  try {
    for (const f of ["save_profile('Ad','ottoman')", "create_room('normal',4,3)", `join_room('${room.code}',4,3)`, 'quick_match(4,3)', "leaderboard('week')", 'my_rewards()', "set_handle('ali')", 'friends_view()', "friend_add('can')",
      `report_name('${U[1]}')`, "backup_save('{}',1)"]) await expect(as(0, `select ${f}`), f).rejects.toThrow(/sign_in/);
    await as(0, 'select delete_account()');
  } finally { await db.exec("select set_config('t.guest','',false)"); }
  expect(await one('select count(*)::int from auth.users where id = $1', [U[0]])).toBe(0);
});

it('bir yıl hiç kullanılmayan üyelik silinir; yakın zamanda oynayanınki kalır', async () => {
  await db.query("update auth.users set created_at = now() - interval '400 days' where id = any($1)", [[U[0], U[1]]]);
  await db.query("update profiles set seen_at = now() - interval '380 days' where id = $1", [U[0]]);
  await db.query("update profiles set seen_at = now() - interval '200 days' where id = $1", [U[1]]);
  await db.exec('select private.cleanup_daily()');
  expect((await db.query('select id from auth.users where id = any($1)', [[U[0], U[1]]])).rows).toEqual([{ id: U[1] }]);
});
