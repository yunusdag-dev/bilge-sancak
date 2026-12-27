-- 0002: açık odalar, rastgele oda, haftalık ve genel sıralama, ilk üçe ödül.
-- sema.sql kurulu veritabanına bir kez uygulanır. Hiçbir satır silinmez; eski uygulama sürümleri çalışmaya devam eder.
begin;

-- ============ TABLOLAR ============
alter table public.profiles
  add column points      int     not null default 0,          -- bütün zamanların puanı
  add column gold        int     not null default 0,          -- kaç hafta birinci
  add column silver      int     not null default 0,
  add column bronze      int     not null default 0,
  add column listed      boolean,                             -- takma adı sıralamada görünsün mü? null: henüz sorulmadı, gizli sayılır
  add column name_hidden boolean not null default false,      -- bildirilen ad, oyuncu değiştirene dek gizlenir
  add column tag         uuid    not null default gen_random_uuid(); -- listede satırı gösteren numara; hesap numarası dışarı verilmez
create index profiles_points on public.profiles (points desc) where points > 0;

alter table public.match_rooms
  add column open       boolean     not null default false,   -- "Rastgele oda ara" bu odaları bulur
  add column joined_at  timestamptz not null default now(),   -- son oyuncunun katıldığı an
  add column started_at timestamptz;
-- Kişi başı bir açık bekleme odası; biten maçının onayı beklerken yeni oda kurabilsin
drop index public.match_rooms_host;
create unique index match_rooms_host on public.match_rooms (host_id) where status = 'lobby';
create index match_rooms_open on public.match_rooms (created_at) where open and status = 'lobby';

alter table public.room_players add column last_seen timestamptz not null default now();
alter table public.match_results add column points int not null default 0;

-- Hafta: pazartesi 00.00, Türkiye saati.
create table public.weekly_scores (
  week       date not null,
  user_id    uuid not null references public.profiles on delete cascade,
  points     int  not null default 0,
  wins       int  not null default 0,
  matches    int  not null default 0,
  reached_at timestamptz not null default now(),              -- eşitlikte puana önce ulaşan öndedir
  primary key (week, user_id)
);
create index weekly_scores_order on public.weekly_scores (week, points desc, reached_at);

create table public.weekly_rewards (
  week       date not null,
  user_id    uuid not null references public.profiles on delete cascade,
  rank       smallint not null check (rank between 1 and 3),
  points     int  not null,
  claimed_at timestamptz,
  primary key (week, rank)
);
create index weekly_rewards_user on public.weekly_rewards (user_id);
create table public.weekly_closed (week date primary key);    -- ödülü dağıtılmış haftalar

create table public.name_reports (
  target   uuid not null references public.profiles on delete cascade,
  reporter uuid not null references public.profiles on delete cascade,
  primary key (target, reporter)
);
create index name_reports_reporter on public.name_reports (reporter);

alter table public.weekly_scores  enable row level security;
alter table public.weekly_rewards enable row level security;
alter table public.weekly_closed  enable row level security;
alter table public.name_reports   enable row level security;
revoke all on public.weekly_scores, public.weekly_rewards, public.weekly_closed, public.name_reports from anon, authenticated;

-- ============ YARDIMCILAR ============
create function private.week(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$ select date_trunc('week', p_at at time zone 'Europe/Istanbul')::date $$;

-- Kazanan: 20 + geçtiği her insan için 10. Maçı bitirip kaybeden: 10. Uzun maç daha çok verir. Botlar sayılmaz.
-- Uygulamadaki karşılığı: src/config/gameBalance.ts (RANKED). İkisinin aynı olduğu schema.test.ts içinde denetlenir.
create function private.points(p_length text, p_players int, p_won boolean) returns int
language sql immutable set search_path = '' as $$
  select ((case when p_won then 20 + 10 * (p_players - 1) else 10 end) * (case p_length when 'long' then 2 when 'short' then 1 else 1.5 end))::int $$;

-- Herkese görünen ad: boşluklar toplanır; küfür, telefon ya da e-posta içeren ad "Oyuncu" olur.
create function private.clean_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  n text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 16);
  k text := translate(lower(translate(n, 'İIÇĞÖŞÜ', 'iicgosu')), 'çğıöşü01345$', 'cgiosuoieass');
  flat text := regexp_replace(k, '[^a-z]', '', 'g');
begin
  if n = '' or n ~ '[@<>]' or regexp_replace(n, '[^0-9]', '', 'g') ~ '[0-9]{7}'
    or flat ~ '(orospu|siktir|sikeyim|yarrak|amcik|gavat|pezevenk|kahpe|ibne|fuck|bitch|nigger|hitler|whore|porn)'
    or k ~ '(^|[^a-z])(sik|amk|pic|got|sex|dick|cunt)([^a-z]|$)' then return 'Oyuncu'; end if;
  return n;
end $$;

-- Bekleme odasından çıkar; ev sahibi çıkarsa oda en eski oyuncuya geçer, kimse kalmazsa silinir.
create function private.exit_lobby(p_room uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.match_rooms; heir uuid;
begin
  select * into r from public.match_rooms where id = p_room and status = 'lobby' for update;
  if not found then return; end if;
  delete from public.room_players where room_id = p_room and user_id = p_user;
  select user_id into heir from public.room_players where room_id = p_room order by seat limit 1;
  if heir is null then delete from public.match_rooms where id = p_room;
  elsif r.host_id = p_user then update public.match_rooms set host_id = heir where id = p_room; end if;
end $$;

-- Yeni odaya girmeden önce: eski bekleme odalarından çık, yarım bıraktığın maçta "ayrıldı" say.
create function private.leave_others(p_except uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select rp.room_id from public.room_players rp join public.match_rooms r on r.id = rp.room_id
    where rp.user_id = auth.uid() and r.status = 'lobby' and r.id is distinct from p_except loop
    perform private.exit_lobby(x, auth.uid());
  end loop;
  update public.room_players rp set last_seen = 'epoch' from public.match_rooms r
    where r.id = rp.room_id and rp.user_id = auth.uid() and r.status = 'playing' and r.id is distinct from p_except;
end $$;

create function private.new_room(p_length text, p_proto int, p_questions_v int, p_open boolean, p_bots int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; rid uuid; b bytea;
begin
  for i in 1..5 loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    select string_agg(substr(abc, (get_byte(b, k) & 31) + 1, 1), '' order by k) into c from unnest(array[0,1,2,3,4,5]) k;
    insert into public.match_rooms (code, host_id, length, proto, questions_v, open, bots)
      values (c, auth.uid(), p_length, p_proto, p_questions_v, p_open, p_bots) on conflict (code) do nothing returning id into rid;
    exit when rid is not null;
  end loop;
  if rid is null then raise exception 'try_again'; end if;
  insert into public.room_players (room_id, seat, user_id) values (rid, 0, auth.uid());
  return rid;
end $$;

-- Boş ilk koltuğa oturtur; yer yoksa false.
create function private.take_seat(p_room uuid, p_questions_v int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s smallint;
begin
  select min(g)::smallint into s from generate_series(0, 5) g where not exists (select 1 from public.room_players where room_id = p_room and seat = g);
  if s is null then return false; end if;
  insert into public.room_players (room_id, seat, user_id) values (p_room, s, auth.uid());
  update public.match_rooms set last_active = now(), joined_at = now(), questions_v = least(questions_v, p_questions_v) where id = p_room;
  return true;
end $$;

/* Maçın sonucunu yazar. Odadaki herkes aynı kazananı bildirmeli; maçı bırakıp giden (3 dakikadır sessiz) beklenmez.
   Puan sınırları: 2 dakikadan kısa maç, aynı rakiple günde 3 maçtan sonrası ve günde 20 maçtan sonrası puan getirmez. */
create function private.settle(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  r public.match_rooms; m record; w smallint; total int; votes int; waiting int; pts int;
  today timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
begin
  select * into r from public.match_rooms where id = p_room and status = 'playing' for update;
  if not found then return false; end if;
  select count(*), count(distinct claim), min(claim), count(*) filter (where claim is null and last_seen > now() - interval '3 minutes')
    into total, votes, w, waiting from public.room_players where room_id = p_room;
  if votes <> 1 or waiting > 0 then return false; end if;

  for m in select user_id, seat = w as won, claim is null as gone from public.room_players where room_id = p_room order by seat loop
    pts := private.points(r.length, total, m.won);
    if total < 2 or (m.gone and not m.won) or coalesce(r.started_at, r.created_at) > now() - interval '2 minutes'
      or (select count(*) from public.match_results x where x.user_id = m.user_id and x.points > 0 and x.ended_at >= today) >= 20
      or exists (select 1 from public.match_results mine
           join public.match_results theirs on theirs.room_id = mine.room_id and theirs.user_id <> mine.user_id
           join public.room_players o on o.room_id = p_room and o.user_id = theirs.user_id
           where mine.user_id = m.user_id and mine.points > 0 and mine.ended_at >= today and mine.room_id <> p_room
           group by theirs.user_id having count(*) >= 3)
      then pts := 0; end if;
    insert into public.match_results (room_id, user_id, won, players, points) values (p_room, m.user_id, m.won, total, pts);
    update public.profiles set wins = wins + m.won::int, losses = losses + (not m.won)::int, points = points + pts where id = m.user_id;
    if pts > 0 then
      insert into public.weekly_scores as s (week, user_id, points, wins, matches) values (private.week(), m.user_id, pts, m.won::int, 1)
      on conflict (week, user_id) do update set points = s.points + excluded.points, wins = s.wins + excluded.wins, matches = s.matches + 1, reached_at = now();
    end if;
  end loop;
  update public.match_rooms set status = 'done', last_active = now() where id = p_room;
  return true;
end $$;

-- Biten haftaların ilk üçünü bir kez ödüllendirir. Sunucu bir süre kapalı kalsa da kaçan haftayı tamamlar.
create function private.close_weeks() returns void
language plpgsql security definer set search_path = '' as $$
declare w date;
begin
  for w in select distinct week from public.weekly_scores s where week < private.week()
    and not exists (select 1 from public.weekly_closed c where c.week = s.week) order by week loop
    insert into public.weekly_closed values (w) on conflict do nothing;
    if not found then continue; end if;
    insert into public.weekly_rewards (week, user_id, rank, points)
      select w, user_id, n, points from (select user_id, points, row_number() over (order by points desc, reached_at, user_id) n
        from public.weekly_scores where week = w and points > 0) q where n <= 3;
    update public.profiles p set gold = gold + (x.rank = 1)::int, silver = silver + (x.rank = 2)::int, bronze = bronze + (x.rank = 3)::int
      from public.weekly_rewards x where x.week = w and x.user_id = p.id;
  end loop;
end $$;

-- ============ İŞLEVLER ============
-- Yoklama aynı zamanda "buradayım" demektir: bekleme odasında uygulamayı kapatan oyuncu yer tutmaz.
create or replace function public.room_view(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid() and last_seen < now() - interval '25 seconds';
  if found then update public.match_rooms set last_active = now() where id = p_room and status = 'lobby'; end if;
  return (select jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'length', r.length, 'bots', r.bots, 'seed', r.seed::text,
    'proto', r.proto, 'qv', r.questions_v, 'open', r.open, 'joinedAgo', extract(epoch from now() - r.joined_at)::int,
    'players', (select jsonb_agg(jsonb_build_object('seat', rp.seat, 'name', case when p.name_hidden then 'Oyuncu' else p.display_name end,
      'banner', p.banner_id, 'host', rp.user_id = r.host_id, 'me', rp.user_id = auth.uid()) order by rp.seat)
      from public.room_players rp join public.profiles p on p.id = rp.user_id where rp.room_id = r.id))
  from public.match_rooms r
  where r.id = p_room and exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = auth.uid()));
end $$;

create or replace function public.save_profile(p_name text, p_banner text) returns void
language plpgsql security definer set search_path = '' as $$
declare n text := private.clean_name(p_name);
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and name_hidden and display_name <> n) then
    delete from public.name_reports where target = auth.uid();
    update public.profiles set name_hidden = false where id = auth.uid();
  end if;
  insert into public.profiles (id, display_name, banner_id) values (auth.uid(), n, p_banner)
  on conflict (id) do update set display_name = excluded.display_name, banner_id = excluded.banner_id;
end $$;

-- Eski sürümler üç değerle çağırır; dördüncünün varsayılanı davetli odadır.
drop function public.create_room(text, int, int);
create function public.create_room(p_length text, p_proto int, p_questions_v int, p_open boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.hit('create', 10, interval '10 minutes');
  perform private.leave_others(null);
  if not private.has_space() then raise exception 'server_full'; end if;
  return public.room_view(private.new_room(p_length, p_proto, p_questions_v, p_open, 0));
end $$;

create or replace function public.join_room(p_code text, p_proto int, p_questions_v int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.match_rooms;
begin
  perform private.hit('join', 20, interval '10 minutes');
  select * into r from public.match_rooms where code = upper(p_code)
    and last_active > now() - case when status = 'lobby' then interval '15 minutes' else interval '5 minutes' end for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;  -- hata fırlatılmaz: deneme sayacı geri alınmasın
  if exists (select 1 from public.room_players where room_id = r.id and user_id = auth.uid()) then
    update public.room_players set last_seen = now() where room_id = r.id and user_id = auth.uid();
    return public.room_view(r.id);                                            -- kopan oyuncu geri döndü
  end if;
  if r.status <> 'lobby' then return jsonb_build_object('error', 'started'); end if;
  if r.proto <> p_proto then return jsonb_build_object('error', 'version'); end if;
  if not private.has_space() then return jsonb_build_object('error', 'server_full'); end if;
  if not private.take_seat(r.id, p_questions_v) then return jsonb_build_object('error', 'full'); end if;
  perform private.leave_others(r.id);
  return public.room_view(r.id);
end $$;

-- Bekleyen bir açık odaya oturtur; yoksa yenisini açar. Kilit sayesinde aynı anda arayan iki kişi birbirini mutlaka bulur.
create function public.quick_match(p_proto int, p_questions_v int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  perform private.hit('quick', 30, interval '10 minutes');
  perform pg_advisory_xact_lock(720260);
  perform private.leave_others(null);
  if not private.has_space() then return jsonb_build_object('error', 'server_full'); end if;
  select r.id into rid from public.match_rooms r
    where r.open and r.status = 'lobby' and r.proto = p_proto
      and exists (select 1 from public.room_players h where h.room_id = r.id and h.user_id = r.host_id and h.last_seen > now() - interval '75 seconds')
      and (select count(*) from public.room_players c where c.room_id = r.id) < 6
    order by (select count(*) from public.room_players c where c.room_id = r.id) desc, r.created_at limit 1 for update;
  if rid is null then rid := private.new_room('short', p_proto, p_questions_v, true, 1);
  else perform private.take_seat(rid, p_questions_v); end if;
  return public.room_view(rid);
end $$;

-- Açık odada ev sahibi başlatmazsa son katılımdan 30 saniye sonra herhangi bir oyuncu başlatabilir.
create or replace function public.start_room(p_room uuid, p_length text default 'normal', p_bots int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.match_rooms; x record; i smallint := 0;
begin
  select * into r from public.match_rooms where id = p_room and status = 'lobby' for update;
  if not found or not exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid())
    or not (r.host_id = auth.uid() or (r.open and r.joined_at < now() - interval '30 seconds')) then raise exception 'cannot_start'; end if;
  if r.open then
    for x in select user_id from public.room_players where room_id = p_room and user_id <> auth.uid() and last_seen < now() - interval '90 seconds' loop
      perform private.exit_lobby(p_room, x.user_id);
    end loop;
  end if;
  if (select count(*) from public.room_players where room_id = p_room) < 2 then raise exception 'cannot_start'; end if;
  -- Aradan biri çıktıysa koltuklar kapanır: oyun, insanları 0'dan başlayarak ardışık sayar
  for x in select seat from public.room_players where room_id = p_room order by seat loop
    if x.seat <> i then update public.room_players set seat = i where room_id = p_room and seat = x.seat; end if;
    i := i + 1;
  end loop;
  update public.match_rooms set status = 'playing', last_active = now(), started_at = now(), length = p_length, bots = least(p_bots, 6 - i),
    seed = floor(random() * 9007199254740991)::bigint where id = p_room;
  update public.room_players set last_seen = now() where room_id = p_room;
  return public.room_view(p_room);
end $$;

create or replace function public.touch_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid();
  if found then update public.match_rooms set last_active = now() where id = p_room and last_active < now() - interval '60 seconds'; end if;
end $$;

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exit_lobby(p_room, auth.uid());
  update public.room_players rp set last_seen = 'epoch' from public.match_rooms r
    where r.id = p_room and rp.room_id = p_room and rp.user_id = auth.uid() and r.status = 'playing' and rp.claim is null;
end $$;

create or replace function public.finish_room(p_room uuid, p_winner int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.match_rooms where id = p_room and status = 'playing' for update;
  if not found or p_winner not between 0 and 5 then return false; end if;
  update public.room_players set claim = p_winner, last_seen = now() where room_id = p_room and user_id = auth.uid();
  if not found then raise exception 'not_member'; end if;
  update public.match_rooms set last_active = now() where id = p_room;
  return private.settle(p_room);
end $$;

-- Maç sonu ekranı: puanım yazıldı mı? null: diğer oyuncuların onayı bekleniyor.
create function public.match_points(p_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('points', m.points, 'week', coalesce(s.points, 0),
    'rank', case when s.points > 0 then (select count(*) + 1 from public.weekly_scores o where o.week = s.week
      and (o.points > s.points or (o.points = s.points and o.reached_at < s.reached_at))) end)
  from public.match_results m left join public.weekly_scores s on s.user_id = m.user_id and s.week = private.week()
  where m.room_id = p_room and m.user_id = auth.uid() $$;

create function public.leaderboard(p_scope text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w date := private.week(); me public.profiles; board jsonb; mine jsonb; n int;
begin
  perform private.hit('board', 60, interval '10 minutes');
  select * into me from public.profiles where id = auth.uid();
  if p_scope = 'week' then
    select count(*) into n from public.weekly_scores where week = w;
    select jsonb_agg(jsonb_build_object('rank', q.rank, 'points', q.points, 'wins', q.wins, 'u', q.user_id) order by q.rank) into board from (
      select row_number() over (order by points desc, reached_at, user_id) as rank, points, wins, user_id
      from public.weekly_scores where week = w order by 1 limit 50) q;
    select jsonb_build_object('points', s.points, 'wins', s.wins, 'rank', (select count(*) + 1 from public.weekly_scores o where o.week = w
      and (o.points > s.points or (o.points = s.points and (o.reached_at, o.user_id) < (s.reached_at, s.user_id))))) into mine
      from public.weekly_scores s where s.week = w and s.user_id = auth.uid();
  else
    select count(*) into n from public.profiles where points > 0;
    select jsonb_agg(jsonb_build_object('rank', q.rank, 'points', q.points, 'wins', q.wins, 'u', q.id) order by q.rank) into board from (
      select row_number() over (order by points desc, id) as rank, points, wins, id from public.profiles where points > 0 order by 1 limit 50) q;
    if me.points > 0 then
      mine := jsonb_build_object('points', me.points, 'wins', me.wins, 'rank', (select count(*) + 1 from public.profiles o
        where o.points > me.points or (o.points = me.points and o.id < me.id)));
    end if;
  end if;
  return jsonb_build_object(
    'players', n,
    'endsIn', extract(epoch from ((w + 7)::timestamp at time zone 'Europe/Istanbul') - now())::int,
    'me', mine, 'listed', me.listed, 'nameHidden', coalesce(me.name_hidden, false),
    'medals', jsonb_build_array(coalesce(me.gold, 0), coalesce(me.silver, 0), coalesce(me.bronze, 0)),
    'rows', coalesce((select jsonb_agg((x - 'u') || jsonb_build_object(
        'name', case when p.id = auth.uid() or (p.listed and not p.name_hidden) then p.display_name end,
        'banner', p.banner_id, 'me', p.id = auth.uid(), 'tag', p.tag, 'medals', jsonb_build_array(p.gold, p.silver, p.bronze)) order by (x->>'rank')::int)
      from jsonb_array_elements(board) x join public.profiles p on p.id = (x->>'u')::uuid), '[]'::jsonb),
    'lastWeek', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rank, 'points', r.points, 'banner', p.banner_id, 'me', p.id = auth.uid(),
        'name', case when p.id = auth.uid() or (p.listed and not p.name_hidden) then p.display_name end) order by r.rank)
      from public.weekly_rewards r join public.profiles p on p.id = r.user_id where r.week = w - 7), '[]'::jsonb));
end $$;

-- Takma ad sıralamada görünsün mü? Yalnızca oyuncu isterse; vazgeçince hemen gizlenir.
create function public.set_listed(p_listed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  insert into public.profiles (id, listed) values (auth.uid(), p_listed) on conflict (id) do update set listed = excluded.listed;
end $$;

-- Uygunsuz ad bildirimi: üç ayrı oyuncu bildirirse ad gizlenir, sahibi yeni ad seçince açılır.
create function public.report_name(p_tag uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  perform private.hit('report', 10, interval '1 hour');
  select id into t from public.profiles where tag = p_tag and id <> auth.uid();
  if t is null or not exists (select 1 from public.profiles where id = auth.uid()) then return; end if;
  insert into public.name_reports values (t, auth.uid()) on conflict do nothing;
  if (select count(*) from public.name_reports where target = t) >= 3 then update public.profiles set name_hidden = true where id = t; end if;
end $$;

create function public.my_rewards() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('week', week, 'rank', rank, 'points', points) order by week), '[]'::jsonb)
  from public.weekly_rewards where user_id = auth.uid() and claimed_at is null $$;

create function public.claim_reward(p_week date) returns void
language sql security definer set search_path = '' as $$
  update public.weekly_rewards set claimed_at = now() where week = p_week and user_id = auth.uid() and claimed_at is null $$;

-- Yetkiler: herkese açık varsayılan kapatılır, yalnızca oturumlu oyuncu çağırır
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function private.week(timestamptz), private.points(text, int, boolean), private.clean_name(text), private.exit_lobby(uuid, uuid),
  private.leave_others(uuid), private.new_room(text, int, int, boolean, int), private.take_seat(uuid, int), private.settle(uuid), private.close_weeks()
  from public, anon, authenticated;

-- ============ OTOMATİK TEMİZLİK ============
-- Zamanlanmış görev (dakikada bir) aynı işlevi çağırır; yalnızca içeriği genişler.
create or replace function private.cleanup() returns void
language plpgsql security definer set search_path = '' as $$
declare x record;
begin
  for x in select r.id from public.match_rooms r where r.status = 'playing'
    and exists (select 1 from public.room_players p where p.room_id = r.id and p.claim is not null) loop perform private.settle(x.id); end loop;
  for x in select rp.room_id, rp.user_id from public.room_players rp join public.match_rooms r on r.id = rp.room_id
    where r.status = 'lobby' and rp.last_seen < now() - case when r.open then interval '2 minutes' else interval '15 minutes' end loop
    perform private.exit_lobby(x.room_id, x.user_id);
  end loop;
  delete from public.match_rooms where last_active < now() - case status when 'lobby' then interval '15 minutes' when 'playing' then interval '5 minutes' else interval '1 minute' end
    or created_at < now() - interval '4 hours';
  delete from public.rate_limits where window_at < now() - interval '2 hours';
  perform private.close_weeks();
end $$;
create or replace function private.cleanup_daily() returns void
language sql security definer set search_path = '' as $$
  delete from public.match_results where ended_at < now() - interval '90 days';
  delete from public.weekly_scores where week < private.week() - 56;
  delete from public.weekly_rewards where week < private.week() - 91;
  delete from auth.users u where u.is_anonymous and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.match_results m where m.user_id = u.id and m.ended_at > now() - interval '30 days')
    and not exists (select 1 from public.room_players x where x.user_id = u.id);
  delete from auth.audit_log_entries where created_at < now() - interval '30 days'; -- IP adresi içerir (KVKK: saklama süresi)
  delete from cron.job_run_details where end_time < now() - interval '2 days'; $$;

commit;
