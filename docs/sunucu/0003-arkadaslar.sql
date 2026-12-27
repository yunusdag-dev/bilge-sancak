-- 0003: kullanıcı adı, arkadaşlık, odaya davet ve çevrimiçi bilgisi.
-- 0002 kurulu veritabanına bir kez uygulanır. Hiçbir satır silinmez; eski uygulama sürümleri çalışmaya devam eder.
-- Çevrimiçi bilgisi Realtime Presence ile DEĞİL, profildeki son görülme anıyla tutulur: mesaj kotasından yemez.
begin;

-- ============ TABLOLAR ============
alter table public.profiles
  add column handle      text check (handle ~ '^[a-z][a-z0-9_]{2,15}$'),  -- kullanıcı adı; seçmeyen oyuncuda null
  add column seen_at     timestamptz,                                     -- uygulama en son ne zaman açıktı (yalnızca kullanıcı adı olanlarda)
  add column show_online boolean not null default true;                   -- arkadaşları çevrimiçi olduğunu görsün mü?
create unique index profiles_handle on public.profiles (handle) where handle is not null;

-- İki kişi arasında tek satır: isteyen -> istenen. Kabul edilince accepted olur.
create table public.friendships (
  from_id    uuid not null references public.profiles on delete cascade,
  to_id      uuid not null references public.profiles on delete cascade,
  accepted   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create unique index friendships_pair on public.friendships (least(from_id, to_id), greatest(from_id, to_id));
create index friendships_to on public.friendships (to_id);

create table public.friend_blocks (
  blocker uuid not null references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  primary key (blocker, blocked)
);
create index friend_blocks_blocked on public.friend_blocks (blocked);

-- Oda silinince davet de silinir.
create table public.room_invites (
  room_id    uuid not null references public.match_rooms on delete cascade,
  to_id      uuid not null references public.profiles on delete cascade,
  from_id    uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, to_id)
);
create index room_invites_to on public.room_invites (to_id);
create index room_invites_from on public.room_invites (from_id);

alter table public.friendships   enable row level security;
alter table public.friend_blocks enable row level security;
alter table public.room_invites  enable row level security;
revoke all on public.friendships, public.friend_blocks, public.room_invites from anon, authenticated;

-- ============ YARDIMCILAR ============
create function private.by_handle(p_handle text) returns uuid
language sql stable security definer set search_path = '' as $$ select id from public.profiles where handle = lower(btrim(p_handle)) $$;

create function private.are_friends(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships where accepted and ((from_id = p_a and to_id = p_b) or (from_id = p_b and to_id = p_a))) $$;

-- 'game': çok oyunculu maçta, 'online': uygulaması açık, 'off': kapalı ya da gizlemiş.
create function private.presence(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when not p.show_online then 'off'
    when exists (select 1 from public.room_players rp join public.match_rooms r on r.id = rp.room_id
      where rp.user_id = p.id and r.status = 'playing' and rp.last_seen > now() - interval '3 minutes') then 'game'
    when p.seen_at > now() - interval '75 seconds' then 'online' else 'off' end
  from public.profiles p where p.id = p_user $$;

-- ============ İŞLEVLER ============
-- Kullanıcı adı alır ya da değiştirir. Hatalar yanıtla döner: deneme sayacı geri alınmasın.
create function public.set_handle(p_handle text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h text := lower(btrim(coalesce(p_handle, '')));
begin
  perform private.hit('handle', 10, interval '1 hour');
  if h !~ '^[a-z][a-z0-9_]{2,15}$' or private.clean_name(h) = 'Oyuncu' or private.clean_name(replace(h, '_', ' ')) = 'Oyuncu'
    or replace(h, '_', '') ~ '^(admin|yonetici|moderator|destek|support|sistem|system|resmi|official|google|yolgezer|bilgesancak|mindcrest)'
    then return jsonb_build_object('error', 'bad_handle'); end if;
  begin
    insert into public.profiles (id, display_name, handle, seen_at) values (auth.uid(), h, h, now())
    on conflict (id) do update set handle = excluded.handle, seen_at = now();
  exception when unique_violation then return jsonb_build_object('error', 'taken');
  end;
  return jsonb_build_object('handle', h);
end $$;

-- Arkadaşlar ekranının ve davet bildiriminin tek çağrısı. Aynı zamanda "uygulamam açık" demektir.
-- Hesap numarası dönmez; kişiler yalnızca kullanıcı adıyla gösterilir.
create function public.friends_view() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me public.profiles;
begin
  if auth.uid() is null then raise exception 'auth'; end if;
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

-- İstek gönderir. Karşı taraf zaten istemişse arkadaşlık hemen kurulur: "kabul et" de aynı çağrıdır.
create function public.friend_add(p_handle text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid := private.by_handle(p_handle);
begin
  perform private.hit('friend', 20, interval '10 minutes');
  if not exists (select 1 from public.profiles where id = me and handle is not null) then return jsonb_build_object('error', 'bad_handle'); end if;
  if other = me then return jsonb_build_object('error', 'self'); end if;
  -- Engelleyen kişi "bulunamadı" görünür; engellendiği söylenmez
  if other is null or exists (select 1 from public.friend_blocks where blocker = other and blocked = me) then return jsonb_build_object('error', 'no_user'); end if;
  if private.are_friends(me, other) then return jsonb_build_object('status', 'friends'); end if;
  if (select count(*) from public.friendships where me in (from_id, to_id) and (accepted or from_id = me)) >= 100
    or (select count(*) from public.friendships where other in (from_id, to_id)) >= 200 then return jsonb_build_object('error', 'friend_limit'); end if;
  delete from public.friend_blocks where blocker = me and blocked = other;
  update public.friendships set accepted = true where from_id = other and to_id = me;
  if found then return jsonb_build_object('status', 'friends'); end if;
  begin
    insert into public.friendships (from_id, to_id) values (me, other);
  exception when unique_violation then -- aynı anda karşılıklı istek ya da yinelenen istek
    update public.friendships set accepted = true where from_id = other and to_id = me;
    if found then return jsonb_build_object('status', 'friends'); end if;
  end;
  return jsonb_build_object('status', 'sent');
end $$;

-- Arkadaşlıktan çıkarır, isteği geri çeker ya da reddeder; istenirse engeller.
create function public.friend_remove(p_handle text, p_block boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid := private.by_handle(p_handle);
begin
  if me is null then raise exception 'auth'; end if;
  if other is null or other = me then return; end if;
  delete from public.friendships where (from_id = me and to_id = other) or (from_id = other and to_id = me);
  delete from public.room_invites where (from_id = me and to_id = other) or (from_id = other and to_id = me);
  if p_block then
    perform private.hit('block', 30, interval '1 hour');
    insert into public.friend_blocks values (me, other) on conflict do nothing;
  end if;
end $$;

-- Bekleme odasındaki oyuncu yalnızca arkadaşını çağırabilir.
create function public.invite_friend(p_room uuid, p_handle text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare other uuid := private.by_handle(p_handle);
begin
  perform private.hit('invite', 30, interval '10 minutes');
  if other is null or not private.are_friends(auth.uid(), other) then return jsonb_build_object('error', 'no_user'); end if;
  if not exists (select 1 from public.match_rooms r join public.room_players x on x.room_id = r.id
    where r.id = p_room and r.status = 'lobby' and x.user_id = auth.uid()) then return jsonb_build_object('error', 'not_found'); end if;
  insert into public.room_invites (room_id, to_id, from_id) values (p_room, other, auth.uid())
  on conflict (room_id, to_id) do update set from_id = excluded.from_id, created_at = now();
  return jsonb_build_object('status', 'sent');
end $$;

create function public.drop_invite(p_code text) returns void
language sql security definer set search_path = '' as $$
  delete from public.room_invites i using public.match_rooms r where r.id = i.room_id and r.code = upper(p_code) and i.to_id = auth.uid() $$;

create function public.set_online_visible(p_visible boolean) returns void
language sql security definer set search_path = '' as $$ update public.profiles set show_online = p_visible where id = auth.uid() $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function private.by_handle(text), private.are_friends(uuid, uuid), private.presence(uuid) from public, anon, authenticated;

-- ============ OTOMATİK TEMİZLİK ============
-- Kullanıcı adı olan misafir, uygulamayı son 30 günde açtıysa silinmez (maç oynamamış olsa da). 90 günlük bekleyen istekler silinir.
create or replace function private.cleanup_daily() returns void
language sql security definer set search_path = '' as $$
  delete from public.match_results where ended_at < now() - interval '90 days';
  delete from public.weekly_scores where week < private.week() - 56;
  delete from public.weekly_rewards where week < private.week() - 91;
  delete from public.friendships where not accepted and created_at < now() - interval '90 days';
  delete from auth.users u where u.is_anonymous and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.match_results m where m.user_id = u.id and m.ended_at > now() - interval '30 days')
    and not exists (select 1 from public.profiles p where p.id = u.id and p.seen_at > now() - interval '30 days')
    and not exists (select 1 from public.room_players x where x.user_id = u.id);
  delete from auth.audit_log_entries where created_at < now() - interval '30 days'; -- IP adresi içerir (KVKK: saklama süresi)
  delete from cron.job_run_details where end_time < now() - interval '2 days'; $$;

commit;
