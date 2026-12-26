create extension if not exists pg_cron;                -- otomatik temizlik görevleri için

-- Oyuncu profili. E-posta ve şifre burada TUTULMAZ; onlar yalnızca auth.users içindedir.
create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text not null default 'Oyuncu' check (char_length(display_name) between 1 and 16),
  banner_id    text not null default 'ottoman' check (char_length(banner_id) <= 20),
  wins         int  not null default 0,
  losses       int  not null default 0
);

-- Davet odası. Harita ve hamleler burada YOKTUR; oda yalnızca "kim, hangi kodla, nerede" bilgisidir.
create table public.match_rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host_id     uuid not null references public.profiles on delete cascade,
  status      text not null default 'lobby' check (status in ('lobby','playing','done')),
  length      text not null default 'normal' check (length in ('short','normal','long')),
  seed        bigint,                          -- maç başlayınca sunucu üretir
  bots        smallint not null default 0 check (bots between 0 and 5),
  proto       smallint not null,               -- oyun kuralı sürümü (herkeste aynı olmalı)
  questions_v int not null,                    -- odadaki en eski soru paketi sürümü
  created_at  timestamptz not null default now(),
  last_active timestamptz not null default now()
);
create index match_rooms_active on public.match_rooms (last_active);
create unique index match_rooms_host on public.match_rooms (host_id);  -- kişi başı 1 açık oda

create table public.room_players (
  room_id   uuid not null references public.match_rooms on delete cascade,
  seat      smallint not null check (seat between 0 and 5),
  user_id   uuid not null references public.profiles on delete cascade,
  claim     smallint,                          -- bu oyuncunun bildirdiği kazanan koltuk
  primary key (room_id, seat),
  unique (room_id, user_id)
);
create index room_players_user on public.room_players (user_id);

-- Yalnızca biten arkadaş maçları. Kişi başı son 90 gün.
create table public.match_results (
  room_id   uuid not null,
  user_id   uuid not null references public.profiles on delete cascade,
  won       boolean not null,
  players   smallint not null,
  ended_at  timestamptz not null default now(),
  primary key (user_id, room_id)
);
create index match_results_ended on public.match_results (ended_at);

-- Kişi başına TEK satır bulut yedeği; en fazla 8 KB.
create table public.cloud_saves (
  user_id    uuid primary key references public.profiles on delete cascade,
  payload    text not null check (octet_length(payload) <= 8192),
  save_v     smallint not null,
  updated_at timestamptz not null default now()
);

-- Kötüye kullanım sayacı (kod deneme, oda açma).
create table public.rate_limits (
  user_id uuid not null, action text not null, window_at timestamptz not null, hits int not null default 1,
  primary key (user_id, action, window_at)
);

-- ============ YETKİLER: istemci tablolara doğrudan yazamaz, yalnızca aşağıdaki işlevleri çağırır ============
alter table public.profiles      enable row level security;
alter table public.match_rooms   enable row level security;
alter table public.room_players  enable row level security;
alter table public.match_results enable row level security;
alter table public.cloud_saves   enable row level security;
alter table public.rate_limits   enable row level security;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.match_results, public.cloud_saves to authenticated;
create policy own_profile on public.profiles      for select to authenticated using (id = (select auth.uid()));
create policy own_results on public.match_results for select to authenticated using (user_id = (select auth.uid()));
create policy own_save    on public.cloud_saves   for select to authenticated using (user_id = (select auth.uid()));

create schema private;                         -- dışarıya açık olmayan yardımcılar
create function private.hit(p_action text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  insert into public.rate_limits as r values (auth.uid(), p_action, date_bin(p_window, now(), 'epoch'), 1)
  on conflict (user_id, action, window_at) do update set hits = r.hits + 1 returning r.hits into n;
  if n > p_max then raise exception 'rate_limited'; end if;
end $$;

-- Ücretsiz katman 200 bağlantı verir; 190'da yeni oyuncu alınmaz. Paket değişince yalnızca bu sayı değişir.
create function private.has_space() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 190 from public.room_players rp join public.match_rooms r on r.id = rp.room_id where r.status <> 'done' $$;

-- Bu kullanıcı bu kanalı dinleyebilir / bu kanala yazabilir mi?  Kanal adı:  r:<oda uuid>:<koltuk>
create function private.can_read(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_players
    where user_id = auth.uid() and room_id::text = split_part(p_topic, ':', 2)) $$;
create function private.can_write(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_players
    where user_id = auth.uid() and room_id::text = split_part(p_topic, ':', 2) and seat::text = split_part(p_topic, ':', 3)) $$;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.can_read(text), private.can_write(text) to authenticated;
create policy room_read  on realtime.messages for select to authenticated using ((select private.can_read((select realtime.topic()))));
create policy room_write on realtime.messages for insert to authenticated with check ((select private.can_write((select realtime.topic()))));

-- ============ İŞLEVLER ============
create function public.room_view(p_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'length', r.length, 'bots', r.bots, 'seed', r.seed::text,
    'proto', r.proto, 'qv', r.questions_v, 'players', (select jsonb_agg(jsonb_build_object('seat', rp.seat, 'name', p.display_name,
      'banner', p.banner_id, 'host', rp.user_id = r.host_id, 'me', rp.user_id = auth.uid()) order by rp.seat)
      from public.room_players rp join public.profiles p on p.id = rp.user_id where rp.room_id = r.id))
  from public.match_rooms r
  where r.id = p_room and exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = auth.uid()) $$;

create function public.save_profile(p_name text, p_banner text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  insert into public.profiles (id, display_name, banner_id) values (auth.uid(), left(coalesce(nullif(btrim(p_name), ''), 'Oyuncu'), 16), p_banner)
  on conflict (id) do update set display_name = excluded.display_name, banner_id = excluded.banner_id;
end $$;

create function public.create_room(p_length text, p_proto int, p_questions_v int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; rid uuid; b bytea;
begin
  perform private.hit('create', 10, interval '10 minutes');
  delete from public.match_rooms where host_id = auth.uid();
  if not private.has_space() then raise exception 'server_full'; end if;
  for i in 1..5 loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    select string_agg(substr(abc, (get_byte(b, k) & 31) + 1, 1), '' order by k) into c from unnest(array[0,1,2,3,4,5]) k;
    insert into public.match_rooms (code, host_id, length, proto, questions_v)
      values (c, auth.uid(), p_length, p_proto, p_questions_v) on conflict (code) do nothing returning id into rid;
    exit when rid is not null;
  end loop;
  if rid is null then raise exception 'try_again'; end if;
  insert into public.room_players (room_id, seat, user_id) values (rid, 0, auth.uid());
  return public.room_view(rid);
end $$;

create function public.join_room(p_code text, p_proto int, p_questions_v int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.match_rooms; s smallint;
begin
  perform private.hit('join', 20, interval '10 minutes');
  select * into r from public.match_rooms where code = upper(p_code) and last_active > now() - interval '5 minutes' for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;  -- hata fırlatılmaz: deneme sayacı geri alınmasın
  if exists (select 1 from public.room_players where room_id = r.id and user_id = auth.uid()) then
    return public.room_view(r.id);                                            -- kopan oyuncu geri döndü
  end if;
  if r.status <> 'lobby' then return jsonb_build_object('error', 'started'); end if;
  if r.proto <> p_proto then return jsonb_build_object('error', 'version'); end if;
  if not private.has_space() then return jsonb_build_object('error', 'server_full'); end if;
  select min(g)::smallint into s from generate_series(0, 5) g where not exists (select 1 from public.room_players where room_id = r.id and seat = g);
  if s is null then return jsonb_build_object('error', 'full'); end if;
  insert into public.room_players (room_id, seat, user_id) values (r.id, s, auth.uid());
  update public.match_rooms set last_active = now(), questions_v = least(questions_v, p_questions_v) where id = r.id;
  return public.room_view(r.id);
end $$;

create function public.start_room(p_room uuid, p_length text default 'normal', p_bots int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.match_rooms set status = 'playing', last_active = now(), length = p_length, bots = p_bots, seed = floor(random() * 9007199254740991)::bigint
  where id = p_room and host_id = auth.uid() and status = 'lobby'
    and (select count(*) from public.room_players where room_id = p_room) >= 2;
  if not found then raise exception 'cannot_start'; end if;
  return public.room_view(p_room);
end $$;

-- Maç sürerken 2 dakikada bir tek çağrı: "oda yaşıyor".
create function public.touch_room(p_room uuid) returns void
language sql security definer set search_path = '' as $$
  update public.match_rooms r set last_active = now()
  where r.id = p_room and r.last_active < now() - interval '60 seconds'
    and exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = auth.uid()) $$;

create function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.match_rooms where id = p_room and host_id = auth.uid() and status <> 'playing';
  delete from public.room_players rp using public.match_rooms r
    where rp.room_id = p_room and r.id = p_room and rp.user_id = auth.uid() and r.status = 'lobby';
end $$;

-- Odadaki HERKES aynı kazananı bildirince sonuç yazılır; tek kişinin sözü yetmez.
create function public.finish_room(p_room uuid, p_winner int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare total int; agreed int;
begin
  perform 1 from public.match_rooms where id = p_room and status = 'playing' for update;
  if not found then return false; end if;
  update public.room_players set claim = p_winner where room_id = p_room and user_id = auth.uid();
  if not found then raise exception 'not_member'; end if;
  select count(*), count(*) filter (where claim = p_winner) into total, agreed from public.room_players where room_id = p_room;
  if agreed < total then return false; end if;
  insert into public.match_results (room_id, user_id, won, players)
    select p_room, user_id, seat = p_winner, total from public.room_players where room_id = p_room;
  update public.profiles p set wins = wins + (rp.seat = p_winner)::int, losses = losses + (rp.seat <> p_winner)::int
    from public.room_players rp where rp.room_id = p_room and rp.user_id = p.id;
  update public.match_rooms set status = 'done' where id = p_room;
  return true;
end $$;

create function public.backup_save(p_payload text, p_save_v int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.hit('backup', 6, interval '1 hour');
  insert into public.cloud_saves values (auth.uid(), p_payload, p_save_v, now())
  on conflict (user_id) do update set payload = excluded.payload, save_v = excluded.save_v, updated_at = now();
end $$;

-- Google Play şartı: hesap uygulama içinden silinebilmeli. Bağlı her satır birlikte silinir.
create function public.delete_account() returns void
language sql security definer set search_path = '' as $$ delete from auth.users where id = auth.uid() $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

-- ============ OTOMATİK TEMİZLİK ============
create function private.cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.match_rooms where last_active < now() - interval '5 minutes'
    or (status = 'done' and last_active < now() - interval '1 minute') or created_at < now() - interval '4 hours';
  delete from public.rate_limits where window_at < now() - interval '2 hours'; $$;
create function private.cleanup_daily() returns void
language sql security definer set search_path = '' as $$
  delete from public.match_results where ended_at < now() - interval '90 days';
  delete from auth.users u where u.is_anonymous and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.match_results m where m.user_id = u.id and m.ended_at > now() - interval '30 days')
    and not exists (select 1 from public.room_players x where x.user_id = u.id);
  delete from auth.audit_log_entries where created_at < now() - interval '30 days'; -- IP adresi içerir (KVKK: saklama süresi)
  delete from cron.job_run_details where end_time < now() - interval '2 days'; $$;
revoke execute on function private.cleanup(), private.cleanup_daily() from public, authenticated;
select cron.schedule('oda-temizligi', '* * * * *', 'select private.cleanup()');
select cron.schedule('gunluk-temizlik', '17 3 * * *', 'select private.cleanup_daily()');
