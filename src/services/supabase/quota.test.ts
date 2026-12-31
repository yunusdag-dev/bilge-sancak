/** 0007 günlük hak kuralları, gerçek PostgreSQL'de (PGlite). 0006'dan önce de sonra da uygulanabildiği burada görülür: 0006 en son gelir. */
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { QUOTA } from '../../config/gameBalance';

const U = Array.from({ length: 4 }, (_, i) => `00000000-0000-0000-0000-00000000000${i + 1}`);
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync('scripts/sahte-supabase.sql', 'utf8'));
  for (const f of ['sema', '0002-oda-ve-siralama', '0003-arkadaslar', '0004-saglamlastirma', '0005-kilit-sirasi', '0007-gunluk-hak', '0006-uyelik']) {
    await db.exec(readFileSync(`docs/sunucu/${f}.sql`, 'utf8').replace('create extension if not exists pg_cron;', ''));
  }
}, 60_000);

async function as<T = any>(i: number, q: string, p: unknown[] = []): Promise<T> {
  await db.exec(`reset role; select set_config('t.uid','${U[i]}',false); set role authenticated;`);
  try { return Object.values((await db.query(q, p)).rows[0] as object)[0]; } finally { await db.exec('reset role'); }
}
const turn = (on: boolean) => db.exec(`update private.match_quota set enabled = ${on}`);
const rights = (i: number) => as(i, 'select match_rights()');
const left = async (i: number) => (await rights(i)).left as number;
const quick = (i: number) => as(i, 'select quick_match(4,3)');

beforeEach(async () => {
  await db.exec(`truncate match_rooms, match_results, match_passes, match_extras, weekly_scores, rate_limits, profiles cascade; delete from auth.users;`);
  for (const [i, u] of U.entries()) {
    await db.query('insert into auth.users(id) values ($1)', [u]);
    await as(i, `select save_profile('Oyuncu ${i}','ottoman')`);
  }
  await turn(true);
});

/** İki yabancı buluşur ve maç başlar; istenirse maç bu kadar dakika önce başlamış sayılır. */
async function random(a: number, b: number, minutes = 0) {
  const r = await quick(a);
  expect(r.error).toBeUndefined();
  expect((await quick(b)).id).toBe(r.id);
  await as(a, `select start_room($1,'short',0)`, [r.id]);
  await db.query(`update match_rooms set started_at = now() - make_interval(mins => $2) where id = $1`, [r.id, minutes]);
  return r.id as string;
}
const finish = async (id: string, players: number[]) => { for (const p of players) await as(p, 'select finish_room($1,0)', [id]); };

it('kapalı gelir: kimse sayılmaz, kimse engellenmez', async () => {
  await turn(false);
  for (let i = 0; i < 5; i++) await finish(await random(0, 1, 6), [0, 1]);
  expect((await quick(0)).error).toBeUndefined();
  expect((await db.query('select * from match_passes')).rows).toEqual([]);
  expect((await rights(0)).enabled).toBe(false);
  expect((await as(0, 'select extra_match()')).extra).toBe(QUOTA.extra);
});

it('günde 3 maç, istekle en çok 3 maç daha; sonra ertesi gün', async () => {
  expect(await rights(0)).toMatchObject({ enabled: true, left: QUOTA.free, extra: QUOTA.extra });
  expect((await as(0, 'select extra_match()')).extra).toBe(QUOTA.extra); // hakkı varken ek hak harcanmaz
  for (let i = 0; i < QUOTA.free; i++) await finish(await random(0, 1, 6), [0, 1]);
  expect((await quick(0)).error).toBe('no_rights');
  expect((await as(0, `select create_room('short',4,3)`)).error).toBe('no_rights');
  for (let i = 0; i < QUOTA.extra; i++) {
    for (const p of [0, 1]) expect(await as(p, 'select extra_match()')).toMatchObject({ left: 1, extra: QUOTA.extra - 1 - i });
    await db.exec('truncate rate_limits');
    await finish(await random(0, 1, 6), [0, 1]);
  }
  expect(await as(0, 'select extra_match()')).toMatchObject({ left: 0, extra: 0 });
  expect((await quick(0)).error).toBe('no_rights');
  await db.exec(`update match_passes set day = day - 1; update match_extras set day = day - 1`);
  expect(await rights(0)).toMatchObject({ left: QUOTA.free, extra: QUOTA.extra });
});

it('lobide beklemek hak harcamaz, başlayan maç harcar', async () => {
  const r = await quick(0);
  expect(await left(0)).toBe(3);
  await as(0, 'select leave_room($1)', [r.id]);
  await random(0, 1);
  expect([await left(0), await left(1)]).toEqual([2, 2]);
});

it('davetle gelen arkadaş hak harcamaz, hakkı bitmişken de gelebilir', async () => {
  for (let i = 0; i < 3; i++) await finish(await random(1, 2, 6), [1, 2]);
  const r = await as(0, `select create_room('short',4,3)`);
  expect((await as(1, 'select join_room($1,4,3)', [r.code])).players).toHaveLength(2);
  await as(0, `select start_room($1,'short',0)`, [r.id]);
  expect([await left(0), await left(1)]).toEqual([2, 0]);
  expect(await db.query('select 1 from match_passes where room_id = $1', [r.id]).then((x) => x.rows.length)).toBe(1);
});

it('rakip erken bırakırsa hak geri gelir; bırakanınki gelmez', async () => {
  const id = await random(0, 1, 1);
  await as(1, 'select leave_room($1)', [id]);
  expect([await left(0), await left(1)]).toEqual([3, 2]);
  await as(0, 'select leave_room($1)', [id]); // kalan da çıkınca değişmez
  expect([await left(0), await left(1)]).toEqual([3, 2]);
});

it('rakip maçın ortasında bırakırsa hak geri gelmez', async () => {
  const id = await random(0, 1, 6);
  await as(1, 'select leave_room($1)', [id]);
  await finish(id, [0]);
  expect(await left(0)).toBe(2);
});

it('üç kişilik maçta biri erken kaçınca maç sürer, hak düşmüş kalır; ikisi de kaçarsa geri gelir', async () => {
  const r = await quick(0);
  for (const p of [1, 2]) await quick(p);
  await as(0, `select start_room($1,'short',0)`, [r.id]);
  await as(1, 'select leave_room($1)', [r.id]);
  expect(await left(0)).toBe(2);
  await as(2, 'select leave_room($1)', [r.id]);
  expect([await left(0), await left(1), await left(2)]).toEqual([3, 2, 2]);
});

it('erken kopan (bağlantısı giden) rakip oda kapanırken anlaşılır', async () => {
  const id = await random(0, 1, 10);
  await db.query(`update room_players set last_seen = now() - interval '9 minutes' where room_id = $1 and seat = 1`, [id]);
  await as(0, 'select finish_room($1,0)', [id]);
  expect([await left(0), await left(1)]).toEqual([3, 2]);
  const b = await random(2, 3, 10); // kalan da sonucu bildirmeden çıktı: temizlik odayı siler
  await db.query(`update room_players set last_seen = now() - interval '9 minutes' where room_id = $1 and seat = 1`, [b]);
  await as(2, 'select leave_room($1)', [b]);
  await db.exec(`update match_rooms set last_active = now() - interval '6 minutes'; select private.cleanup()`);
  expect([await left(2), await left(3)]).toEqual([3, 2]);
});

it('oda kanallarını dinleme izni yerinde kalır', async () => {
  for (const f of ['can_read', 'can_write']) {
    const r = await db.query<{ ok: boolean }>(`select has_function_privilege('authenticated', p.oid, 'execute') ok from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = $1`, [f]);
    expect(r.rows, f).toEqual([{ ok: true }]);
  }
});

it('telefon sayacı ve anahtarı doğrudan değiştiremez', async () => {
  for (const q of ['delete from match_passes', 'update match_extras set used = 0', 'update private.match_quota set enabled = false', `select private.rights_left('${U[0]}')`]) {
    await expect(as(0, q), q).rejects.toThrow(/permission denied/);
  }
});
