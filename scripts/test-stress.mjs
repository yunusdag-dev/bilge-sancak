/**
 * Sunucu yük testi: yüzlerce oyuncu aynı anda oda arar, girer, çıkar, maç bitirir.
 * YALNIZCA bu bilgisayarda, kendi kurduğu geçici PostgreSQL'de çalışır; canlı sunucuya bağlanamaz (adres almaz).
 *
 *   npm i --no-save embedded-postgres pg     (bir kez; projeye eklenmez)
 *   node scripts/test-stress.mjs [oyuncu=240] [saniye=12]
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLAYERS = Number(process.argv[2] ?? 240);
const SECONDS = Number(process.argv[3] ?? 12);
const CONNECTIONS = 40;
const LIMIT = 190; // private.has_space ile aynı
const PORT = 54391;

const from = createRequire(join(process.env.STRES_MODUL ?? process.cwd(), 'x.js'));
const load = async (name) => {
  try { return await import(pathToFileURL(from.resolve(name))); } catch { console.error(`Eksik: npm i --no-save embedded-postgres pg`); process.exit(2); }
};
const EmbeddedPostgres = (await load('embedded-postgres')).default;
const pg = (await load('pg')).default;

const dir = mkdtempSync(join(tmpdir(), 'bilge-stres-'));
const server = new EmbeddedPostgres({ databaseDir: dir, port: PORT, user: 'postgres', password: 'yerel', persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: () => {} });
const sql = (f) => readFileSync(f, 'utf8');
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (name, bad, detail = '') => { console.log(`${bad ? 'HATA ' : 'tamam'} ${name}${detail ? ` (${detail})` : ''}`); if (bad) problems.push(name); };

let pool;
try {
  await server.initialise();
  await server.start();
  pool = new pg.Pool({ host: '127.0.0.1', port: PORT, user: 'postgres', password: 'yerel', database: 'postgres', max: CONNECTIONS });
  pool.on('error', () => {});
  await run();
} finally {
  await pool?.end();
  await server.stop();
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* geçici klasör sonra silinir */ }
}
console.log(problems.length ? `\nSONUÇ: ${problems.length} sorun` : '\nSONUÇ: sorun yok');
process.exitCode = problems.length ? 1 : 0;

async function run() {
  const db = (q, p) => pool.query(q, p).then((r) => r.rows);
  await db(sql('scripts/sahte-supabase.sql'));
  await db(sql('docs/sunucu/sema.sql').replace('create extension if not exists pg_cron;', ''));
  for (const f of ['0002-oda-ve-siralama', '0003-arkadaslar', '0004-saglamlastirma', '0005-kilit-sirasi', '0006-uyelik']) await db(sql(`docs/sunucu/${f}.sql`));

  const users = Array.from({ length: PLAYERS }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
  await db('insert into auth.users(id) select unnest($1::uuid[])', [users]);

  const took = {};
  const errors = {};
  /** Bir oyuncunun tek isteği: gerçek sunucudaki gibi kendi işlemi ve yetkisiyle. */
  const call = async (user, fn, ...args) => {
    const at = performance.now();
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('t.uid', $1, true)`, [user]);
      await c.query('set local role authenticated');
      const { rows } = await c.query(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(',')}) as v`, args);
      await c.query('commit');
      return rows[0].v;
    } catch (e) {
      await c.query('rollback').catch(() => {});
      const key = `${fn}: ${e.code === '40P01' ? 'KİLİTLENME' : e.message}`;
      errors[key] = (errors[key] ?? 0) + 1;
      return { error: e.code === '40P01' ? 'deadlock' : e.message };
    } finally {
      c.release();
      (took[fn] ??= []).push(performance.now() - at);
    }
  };
  await Promise.all(users.map((u, i) => call(u, 'save_profile', `Oyuncu ${i}`, pick(['ottoman', 'mamluk', 'safavid', 'habsburg', 'france', 'russia']))));

  // ---- 1. Kalabalık lobi ----
  console.log(`\n1) ${PLAYERS} oyuncu, ${CONNECTIONS} bağlantı, ${SECONDS} sn: ara, kur, katıl, yokla, başlat, çık`);
  const codes = [];
  const until = Date.now() + SECONDS * 1000;
  let over = 0;
  const watch = (async () => {
    while (Date.now() < until) {
      const [{ n }] = await db(`select count(distinct rp.user_id)::int n from room_players rp join match_rooms r on r.id = rp.room_id where r.status <> 'done' and rp.last_seen > now() - interval '3 minutes'`);
      over = Math.max(over, n);
      // Zamanı ileri sar: yoklamalar "25 saniye geçti" yolundan da geçsin, istek sayaçları dolmasın
      await db(`update room_players set last_seen = last_seen - interval '26 seconds' where last_seen > now() - interval '5 seconds' and random() < 0.3`).catch(() => {});
      await db('truncate rate_limits').catch(() => {});
      // Sunucunun dakikalık temizliği de aynı anda çalışsın
      await db('select private.cleanup()').catch((e) => { errors[`cleanup: ${e.code === '40P01' ? 'KİLİTLENME' : e.message}`] = 1; });
      await sleep(150);
    }
  })();
  await Promise.all(users.map(async (u) => {
    let room = null;
    while (Date.now() < until) {
      const r = Math.random();
      if (!room || r < 0.06) {
        const v = r < 0.5 ? await call(u, 'quick_match', 9, 3) : r < 0.75 && codes.length ? await call(u, 'join_room', pick(codes), 9, 3) : await call(u, 'create_room', 'short', 9, 3, Math.random() < 0.5);
        room = v?.id ?? null;
        if (v?.code) { codes.push(v.code); if (codes.length > 60) codes.shift(); }
      } else if (r < 0.16) { await call(u, 'leave_room', room); room = null; }
      else if (r < 0.22) await call(u, 'start_room', room, 'short', 0);
      else if (r < 0.4) await call(u, 'touch_room', room);
      else room = (await call(u, 'room_view', room))?.id ?? null;
      await sleep(Math.random() * 60);
    }
  }));
  await watch;
  const expected = /cannot_start|rate_limited/;
  const odd = Object.entries(errors).filter(([k]) => !expected.test(k));
  check('beklenmeyen sunucu hatası yok', odd.length, odd.map(([k, n]) => `${k} ×${n}`).join('; '));
  check('kişi sınırı aşılmadı', over > LIMIT, `en çok ${over}/${LIMIT}`);
  const [seats] = await db(`select count(*) filter (where n > 6)::int full_, count(*) filter (where n = 0)::int empty from (select r.id, count(rp.user_id) n from match_rooms r left join room_players rp on rp.room_id = r.id group by r.id) q`);
  check('hiçbir odada 6 kişiden fazlası yok', seats.full_);
  check('boş oda kalmadı', seats.empty);
  const [{ n: twice }] = await db(`select count(*)::int n from (select rp.user_id from room_players rp join match_rooms r on r.id = rp.room_id where (r.status = 'lobby') or (r.status = 'playing' and rp.last_seen > 'epoch') group by 1 having count(*) > 1) q`);
  check('kimse aynı anda iki odada değil', twice);
  const [{ n: orphan }] = await db(`select count(*)::int n from match_rooms r where status = 'lobby' and not exists (select 1 from room_players p where p.room_id = r.id and p.user_id = r.host_id)`);
  check('her bekleme odasının ev sahibi içeride', orphan);
  const [{ n: gaps }] = await db(`select count(*)::int n from (select r.id from match_rooms r join room_players p on p.room_id = r.id where r.status = 'playing' group by r.id having max(p.seat) + 1 <> count(*)) q`);
  check('başlayan maçlarda koltuklar ardışık', gaps);

  // ---- 2. Aynı anda biten maçlar ----
  const pairs = Math.min(60, Math.floor(PLAYERS / 3));
  console.log(`\n2) ${pairs} maç (3 kişilik) aynı anda bitiyor, sonuçlar yineleniyor, yoklama sürüyor`);
  await db('truncate match_rooms, match_results, weekly_scores, rate_limits cascade; update profiles set points = 0, wins = 0, losses = 0');
  for (const k of Object.keys(errors)) delete errors[k];
  const rooms = await Promise.all(Array.from({ length: pairs }, async (_, i) => {
    const team = users.slice(i * 3, i * 3 + 3);
    const room = await call(team[0], 'create_room', 'short', 9, 3, false);
    for (const u of team.slice(1)) await call(u, 'join_room', room.code, 9, 3);
    // Üçü de aynı anda başlatmaya ve yoklamaya çalışır
    await db(`update room_players set last_seen = now() - interval '40 seconds' where room_id = $1`, [room.id]);
    const got = await Promise.all([call(team[0], 'start_room', room.id, 'short', 0), ...team.flatMap((u) => [call(u, 'room_view', room.id), call(u, 'room_view', room.id)])]);
    return { id: room.id, team, started: got[0]?.status === 'playing' };
  }));
  check('yoklama sürerken her maç ilk denemede başladı', rooms.some((r) => !r.started), `${rooms.filter((r) => r.started).length}/${pairs}`);
  await db(`update match_rooms set started_at = now() - interval '15 minutes', last_active = now() - interval '2 minutes'`);
  await Promise.all(rooms.flatMap((r) => r.team.flatMap((u) => [
    call(u, 'touch_room', r.id), call(u, 'finish_room', r.id, 0), call(u, 'finish_room', r.id, 0), call(u, 'match_points', r.id),
  ])));
  const [m] = await db(`select count(*)::int rows, count(distinct room_id)::int rooms, count(*) filter (where won)::int wins from match_results`);
  check('her maç tam bir kez puanlandı', m.rows !== pairs * 3 || m.rooms !== pairs || m.wins !== pairs, `${m.rooms} maç, ${m.rows} satır, ${m.wins} galibiyet`);
  const [{ n: off }] = await db(`select count(*)::int n from profiles p left join (select user_id, sum(points) s from match_results group by 1) r on r.user_id = p.id left join (select user_id, sum(points) s from weekly_scores group by 1) w on w.user_id = p.id where p.points <> coalesce(r.s, 0) or p.points <> coalesce(w.s, 0)`);
  check('profil, maç ve hafta puanları tutarlı', off);
  const odd2 = Object.entries(errors);
  check('maç bitişinde hata yok', odd2.length, odd2.map(([k, n]) => `${k} ×${n}`).join('; '));

  // ---- 3. Sınırlar aynı anda gelen isteklerle delinemiyor ----
  console.log('\n3) Tek oyuncudan aynı anda 60 oda isteği; karşılıklı arkadaşlık');
  await db('truncate rate_limits');
  for (const k of Object.keys(errors)) delete errors[k];
  const flood = await Promise.all(Array.from({ length: 60 }, () => call(users[0], 'create_room', 'short', 9, 3, false)));
  check('istek sınırı tutuyor', flood.filter((v) => v?.id).length !== 10, `${flood.filter((v) => v?.id).length}/60 kabul`);
  await Promise.all(users.slice(0, 40).map((u, i) => call(u, 'set_handle', `oyuncu_${i}`)));
  await Promise.all(Array.from({ length: 20 }, (_, i) => [2 * i, 2 * i + 1]).flatMap(([a, b]) => [call(users[a], 'friend_add', `oyuncu_${b}`), call(users[b], 'friend_add', `oyuncu_${a}`)]));
  const [f] = await db('select count(*)::int n, count(*) filter (where accepted)::int ok from friendships');
  check('aynı anda karşılıklı istek tek arkadaşlık olur', f.n !== 20 || f.ok !== 20, `${f.n} kayıt, ${f.ok} arkadaş`);
  const odd3 = Object.entries(errors).filter(([k]) => !/rate_limited/.test(k));
  check('beklenmeyen hata yok', odd3.length, odd3.map(([k, n]) => `${k} ×${n}`).join('; '));

  console.log('\nSüreler (ms, bağlantı bekleme dahil):');
  for (const [fn, xs] of Object.entries(took).sort((a, b) => b[1].length - a[1].length)) {
    xs.sort((a, b) => a - b);
    const at = (q) => xs[Math.min(xs.length - 1, Math.floor(xs.length * q))].toFixed(0);
    console.log(`  ${fn.padEnd(14)} ${String(xs.length).padStart(6)} istek  orta ${at(0.5).padStart(4)}  %95 ${at(0.95).padStart(4)}  en uzun ${at(1).padStart(5)}`);
  }
}
