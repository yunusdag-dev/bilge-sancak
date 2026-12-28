-- 0004: koltuk sayımı, sonuç onayı, ad bildirimi ve istek sınırları.
-- 0003 kurulu veritabanına bir kez uygulanır. Hiçbir satır silinmez; eski uygulama sürümleri çalışmaya devam eder.
begin;

-- Oyuncular farklı kazanan bildirdiyse bunun görüldüğü an; bir dakika içinde düzelmezse maç kazanansız kapanır.
alter table public.match_rooms add column dispute_at timestamptz;

-- ============ YARDIMCILAR ============
-- Yoklama ve ayar çağrılarının ortak sayacı. Olağan kullanım 10 dakikada 200'ü geçmez.
-- Her işlevin İLK işi budur: önce oda satırı kilitlenirse aynı oyuncunun iki isteği birbirini bekleyebilir.
create function private.tick() returns void
language sql security definer set search_path = '' as $$ select private.hit('call', 900, interval '10 minutes') $$;

-- Ücretsiz katman 200 bağlantı verir; 190'da yeni oyuncu alınmaz. Paket değişince yalnızca bu sayı değişir.
-- Koltuk değil KİŞİ sayılır: bir telefon tek bağlantıdır ve 3 dakikadır sessiz olan bağlı değildir.
create or replace function private.has_space() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(distinct rp.user_id) < 190 from public.room_players rp join public.match_rooms r on r.id = rp.room_id
  where r.status <> 'done' and rp.last_seen > now() - interval '3 minutes' and rp.user_id is distinct from auth.uid() $$;

-- Puan için en kısa maç süresi (dakika). Uygulamadaki karşılığı: gameBalance.ts, RANKED.minMinutes.
create function private.min_minutes(p_length text) returns int
language sql immutable set search_path = '' as $$ select case p_length when 'short' then 4 when 'long' then 12 else 8 end $$;

-- Odanın görünümü; "buradayım" bilgisini de tazeler. Sayaçsız iç hâlidir, dışarıya room_view açıktır.
create function private.show_room(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  -- last_seen 'epoch': oyuncu bu maçı bıraktı; geri dönemez
  update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid() and last_seen < now() - interval '25 seconds' and last_seen > 'epoch';
  if found then update public.match_rooms set last_active = now() where id = p_room and status = 'lobby'; end if;
  return (select jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'length', r.length, 'bots', r.bots, 'seed', r.seed::text,
    'proto', r.proto, 'qv', r.questions_v, 'open', r.open, 'joinedAgo', extract(epoch from now() - r.joined_at)::int,
    'players', (select jsonb_agg(jsonb_build_object('seat', rp.seat, 'name', case when p.name_hidden then 'Oyuncu' else p.display_name end,
      'banner', p.banner_id, 'host', rp.user_id = r.host_id, 'me', rp.user_id = auth.uid()) order by rp.seat)
      from public.room_players rp join public.profiles p on p.id = rp.user_id where rp.room_id = r.id))
  from public.match_rooms r
  where r.id = p_room and exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = auth.uid()));
end $$;

/* Maçın sonucunu yazar. Maçı bırakıp giden (3 dakikadır sessiz) beklenmez.
   Kazanan: herkes aynı kişiyi bildirirse o; üç ve daha çok kişilik maçta yarıdan fazlanın bildirdiği.
   Anlaşma yoksa bir dakika sonra maç kazanansız kapanır: herkes yalnızca katılım puanı alır, galibiyet ve mağlubiyet yazılmaz.
   Puan sınırları: min_minutes'ten kısa maç, aynı rakiple günde 3 maçtan sonrası ve günde 20 maçtan sonrası puan getirmez. */
create or replace function private.settle(p_room uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  r public.match_rooms; m record; w smallint; total int; votes int; waiting int; best int; pts int;
  today timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
begin
  select * into r from public.match_rooms where id = p_room and status = 'playing' for update;
  if not found then return false; end if;
  select count(*), count(distinct claim), count(*) filter (where claim is null and last_seen > now() - interval '3 minutes')
    into total, votes, waiting from public.room_players where room_id = p_room;
  if votes = 0 or waiting > 0 then return false; end if;
  select claim, count(*) into w, best from public.room_players where room_id = p_room and claim is not null group by claim order by count(*) desc, claim limit 1;
  if votes > 1 and not (total > 2 and best * 2 > total) then
    if r.dispute_at is null then update public.match_rooms set dispute_at = now() where id = p_room; end if;
    if r.dispute_at is null or r.dispute_at > now() - interval '1 minute' then return false; end if;
    w := null;
  end if;

  for m in select user_id, coalesce(seat = w, false) as won, claim is null as gone from public.room_players where room_id = p_room order by seat loop
    pts := private.points(r.length, total, m.won);
    if total < 2 or (m.gone and not m.won) or coalesce(r.started_at, r.created_at) > now() - make_interval(mins => private.min_minutes(r.length))
      or (select count(*) from public.match_results x where x.user_id = m.user_id and x.points > 0 and x.ended_at >= today) >= 20
      or exists (select 1 from public.match_results mine
           join public.match_results theirs on theirs.room_id = mine.room_id and theirs.user_id <> mine.user_id
           join public.room_players o on o.room_id = p_room and o.user_id = theirs.user_id
           where mine.user_id = m.user_id and mine.points > 0 and mine.ended_at >= today and mine.room_id <> p_room
           group by theirs.user_id having count(*) >= 3)
      then pts := 0; end if;
    insert into public.match_results (room_id, user_id, won, players, points) values (p_room, m.user_id, m.won, total, pts);
    update public.profiles set wins = wins + m.won::int, losses = losses + (w is not null and not m.won)::int, points = points + pts where id = m.user_id;
    if pts > 0 then
      insert into public.weekly_scores as s (week, user_id, points, wins, matches) values (private.week(), m.user_id, pts, m.won::int, 1)
      on conflict (week, user_id) do update set points = s.points + excluded.points, wins = s.wins + excluded.wins, matches = s.matches + 1, reached_at = now();
    end if;
  end loop;
  update public.match_rooms set status = 'done', last_active = now() where id = p_room;
  return true;
end $$;

-- ============ ODA İŞLEVLERİ ============
create or replace function public.room_view(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.tick();
  return private.show_room(p_room);
end $$;

-- Hatalar yanıtla döner: fırlatılan hata deneme sayacını da geri alır.
create or replace function public.create_room(p_length text, p_proto int, p_questions_v int, p_open boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_length is null or p_length not in ('short', 'normal', 'long') then raise exception 'bad_input'; end if;
  perform private.hit('create', 10, interval '10 minutes');
  perform pg_advisory_xact_lock(720260);  -- oda değiştirenler sırayla: iki ev sahibi aynı anda birbirinin odasına girerse kilitlenmesin
  perform private.leave_others(null);
  if not private.has_space() then return jsonb_build_object('error', 'server_full'); end if;
  return private.show_room(private.new_room(p_length, p_proto, p_questions_v, coalesce(p_open, false), 0));
end $$;

create or replace function public.join_room(p_code text, p_proto int, p_questions_v int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.match_rooms;
begin
  perform private.hit('join', 20, interval '10 minutes');
  perform pg_advisory_xact_lock(720260);
  select * into r from public.match_rooms where code = upper(p_code)
    and last_active > now() - case when status = 'lobby' then interval '15 minutes' else interval '5 minutes' end for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if exists (select 1 from public.room_players where room_id = r.id and user_id = auth.uid()) then
    -- Kopan oyuncu geri döner; maçı bırakıp başka odaya geçen dönemez
    if r.status <> 'lobby' and exists (select 1 from public.room_players where room_id = r.id and user_id = auth.uid() and last_seen = 'epoch')
      then return jsonb_build_object('error', 'not_found'); end if;
    update public.room_players set last_seen = now() where room_id = r.id and user_id = auth.uid();
    perform private.leave_others(r.id);
    return private.show_room(r.id);
  end if;
  if r.status <> 'lobby' then return jsonb_build_object('error', 'started'); end if;
  if r.proto is distinct from p_proto then return jsonb_build_object('error', 'version'); end if;
  if not private.has_space() then return jsonb_build_object('error', 'server_full'); end if;
  if not private.take_seat(r.id, p_questions_v) then return jsonb_build_object('error', 'full'); end if;
  perform private.leave_others(r.id);
  return private.show_room(r.id);
end $$;

create or replace function public.quick_match(p_proto int, p_questions_v int) returns jsonb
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
  return private.show_room(rid);
end $$;

create or replace function public.start_room(p_room uuid, p_length text default 'normal', p_bots int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.match_rooms; x record; i smallint := 0;
begin
  perform private.tick();
  if p_length is null or p_length not in ('short', 'normal', 'long') then raise exception 'cannot_start'; end if;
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
  update public.match_rooms set status = 'playing', last_active = now(), started_at = now(), length = p_length,
    bots = greatest(0, least(coalesce(p_bots, 0), 6 - i)), seed = floor(random() * 9007199254740991)::bigint where id = p_room;
  update public.room_players set last_seen = now() where room_id = p_room;
  return private.show_room(p_room);
end $$;

-- Bırakılan maç ('epoch') canlandırılmaz; sonucunu bildiren oyuncu odayı ayrıca açık tutmaz.
create or replace function public.touch_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid() and claim is null and last_seen > 'epoch';
  if found then update public.match_rooms set last_active = now() where id = p_room and last_active < now() - interval '60 seconds'; end if;
end $$;

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  perform private.exit_lobby(p_room, auth.uid());
  update public.room_players rp set last_seen = 'epoch' from public.match_rooms r
    where r.id = p_room and rp.room_id = p_room and rp.user_id = auth.uid() and r.status = 'playing' and rp.claim is null;
end $$;

-- Maçı bırakan sonuç bildiremez: bir oyuncu aynı anda tek maçtan puan alabilir.
create or replace function public.finish_room(p_room uuid, p_winner int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  perform 1 from public.match_rooms where id = p_room and status = 'playing' for update;
  if not found or p_winner is null or p_winner not between 0 and 5 then return false; end if;
  if not exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid()) then raise exception 'not_member'; end if;
  update public.room_players set claim = p_winner, last_seen = now()
    where room_id = p_room and user_id = auth.uid() and (claim is not null or last_seen > 'epoch');
  if not found then return false; end if;
  update public.match_rooms set last_active = now() where id = p_room;
  return private.settle(p_room);
end $$;

create or replace function public.match_points(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.tick();
  return (select jsonb_build_object('points', m.points, 'week', coalesce(s.points, 0),
    'rank', case when s.points > 0 then (select count(*) + 1 from public.weekly_scores o where o.week = s.week
      and (o.points > s.points or (o.points = s.points and o.reached_at < s.reached_at))) end)
  from public.match_results m left join public.weekly_scores s on s.user_id = m.user_id and s.week = private.week()
  where m.room_id = p_room and m.user_id = auth.uid());
end $$;

-- ============ PROFİL, SIRALAMA, YEDEK ============
create or replace function public.save_profile(p_name text, p_banner text) returns void
language plpgsql security definer set search_path = '' as $$
declare n text := private.clean_name(left(p_name, 100));
begin
  perform private.tick();
  if exists (select 1 from public.profiles where id = auth.uid() and name_hidden and display_name <> n) then
    delete from public.name_reports where target = auth.uid();
    update public.profiles set name_hidden = false where id = auth.uid();
  end if;
  insert into public.profiles (id, display_name, banner_id) values (auth.uid(), n, p_banner)
  on conflict (id) do update set display_name = excluded.display_name, banner_id = excluded.banner_id;
end $$;

create or replace function public.set_listed(p_listed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  insert into public.profiles (id, listed) values (auth.uid(), p_listed) on conflict (id) do update set listed = excluded.listed;
end $$;

-- Üç oyuncu bildirirse ad gizlenir, sahibi yeni ad seçince açılır. Her bildirim kaydedilir;
-- gizleme için yalnızca gerçek bir rakiple puanlı maç bitirmiş olanlar sayılır.
create or replace function public.report_name(p_tag uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  perform private.hit('report', 10, interval '1 hour');
  select id into t from public.profiles where tag = p_tag and id <> auth.uid();
  if t is null or not exists (select 1 from public.profiles where id = auth.uid()) then return; end if;
  insert into public.name_reports values (t, auth.uid()) on conflict do nothing;
  if (select count(*) from public.name_reports n join public.profiles p on p.id = n.reporter where n.target = t and p.points > 0) >= 3
    then update public.profiles set name_hidden = true where id = t; end if;
end $$;

create or replace function public.my_rewards() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.tick();
  return (select coalesce(jsonb_agg(jsonb_build_object('week', week, 'rank', rank, 'points', points) order by week), '[]'::jsonb)
    from public.weekly_rewards where user_id = auth.uid() and claimed_at is null);
end $$;

create or replace function public.claim_reward(p_week date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  update public.weekly_rewards set claimed_at = now() where week = p_week and user_id = auth.uid() and claimed_at is null;
end $$;

create or replace function public.backup_save(p_payload text, p_save_v int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_payload is null or octet_length(p_payload) > 8192 then raise exception 'too_big'; end if;
  perform private.hit('backup', 6, interval '1 hour');
  insert into public.cloud_saves values (auth.uid(), p_payload, p_save_v, now())
  on conflict (user_id) do update set payload = excluded.payload, save_v = excluded.save_v, updated_at = now();
end $$;

-- ============ ARKADAŞLAR ============
create or replace function public.friends_view() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me public.profiles;
begin
  perform private.tick();
  update public.profiles set seen_at = now() where id = auth.uid() and handle is not null and (seen_at is null or seen_at < now() - interval '8 seconds');
  select * into me from public.profiles where id = auth.uid();
  if me.handle is null then return jsonb_build_object('handle', null, 'visible', true, 'friends', '[]'::jsonb, 'incoming', '[]'::jsonb, 'outgoing', '[]'::jsonb, 'invites', '[]'::jsonb); end if;
  return jsonb_build_object('handle', me.handle, 'visible', me.show_online,
    'friends', coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'banner', p.banner_id, 'status', private.presence(p.id)) order by p.handle)
      from public.friendships f join public.profiles p on p.id = case when f.from_id = me.id then f.to_id else f.from_id end
      where f.accepted and me.id in (f.from_id, f.to_id)), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'banner', p.banner_id) order by f.created_at desc)
      from public.friendships f join public.profiles p on p.id = f.from_id where f.to_id = me.id and not f.accepted), '[]'::jsonb),
    'outgoing', coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'banner', p.banner_id) order by f.created_at desc)
      from public.friendships f join public.profiles p on p.id = f.to_id where f.from_id = me.id and not f.accepted), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('code', r.code, 'handle', p.handle, 'banner', p.banner_id) order by i.created_at desc)
      from public.room_invites i join public.match_rooms r on r.id = i.room_id join public.profiles p on p.id = i.from_id
      where i.to_id = me.id and r.status = 'lobby' and i.created_at > now() - interval '10 minutes'
        and exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = i.from_id)
        and not exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = me.id)), '[]'::jsonb));
end $$;

create or replace function public.friend_remove(p_handle text, p_block boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid := private.by_handle(p_handle);
begin
  perform private.tick();
  if other is null or other = me then return; end if;
  delete from public.friendships where (from_id = me and to_id = other) or (from_id = other and to_id = me);
  delete from public.room_invites where (from_id = me and to_id = other) or (from_id = other and to_id = me);
  if p_block then
    perform private.hit('block', 30, interval '1 hour');
    insert into public.friend_blocks values (me, other) on conflict do nothing;
  end if;
end $$;

create or replace function public.drop_invite(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  delete from public.room_invites i using public.match_rooms r where r.id = i.room_id and r.code = upper(p_code) and i.to_id = auth.uid();
end $$;

create or replace function public.set_online_visible(p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  update public.profiles set show_online = p_visible where id = auth.uid();
end $$;

-- ============ YETKİLER ============
-- create or replace eski yetkileri korur; yeni iç işlevler telefona kapatılır.
revoke execute on function private.tick(), private.min_minutes(text), private.show_room(uuid) from public, anon, authenticated;

commit;
