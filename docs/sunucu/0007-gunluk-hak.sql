-- 0007: çevrimiçi maça günlük hak. KAPALI gelir: uygulandığında hiçbir oyuncu için bir şey değişmez.
-- 0005 (ya da 0006) kurulu veritabanına bir kez uygulanır. Hiçbir satır silinmez; eski uygulama sürümleri çalışmaya devam eder.
-- AÇMAK:    update private.match_quota set enabled = true;   (önce herkeste 0.9.26 ya da yenisi olmalı ve uygulamada QUOTA.enabled açılmalı)
-- KAPATMAK: update private.match_quota set enabled = false;
begin;

create table private.match_quota (
  only_row boolean primary key default true check (only_row),
  enabled  boolean  not null default false,
  free     smallint not null default 3,   -- günde ücretsiz maç
  extra    smallint not null default 3,   -- isteyene en çok ek maç
  early    interval not null default '4 minutes'  -- rakip bundan önce kaçarsa hak geri gelir
);
insert into private.match_quota default values;

-- Başlayan her maç için bir satır. Rakip erken kaçarsa satır silinir, yani hak geri gelir.
create table public.match_passes (
  user_id uuid not null references public.profiles on delete cascade,
  room_id uuid not null,
  day     date not null,
  primary key (user_id, room_id)
);
create index match_passes_room on public.match_passes (room_id);
create table public.match_extras (
  user_id uuid primary key references public.profiles on delete cascade,
  day     date     not null,
  used    smallint not null
);
alter table public.match_passes enable row level security;
alter table public.match_extras enable row level security;
revoke all on public.match_passes, public.match_extras from anon, authenticated;
revoke all on private.match_quota from public, anon, authenticated;

alter table public.room_players
  add column invited boolean not null default false,  -- odaya kodla (davetle) geldi: hak harcamaz
  add column gone_at timestamptz;                     -- maçı bıraktığı an

-- ============ YARDIMCILAR ============
-- Gün, haftalık sıralama gibi Türkiye saatiyle değişir.
create function private.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Istanbul')::date $$;

create function private.rights_left(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, q.free
    + coalesce((select used from public.match_extras where user_id = p_user and day = private.today()), 0)
    - (select count(*) from public.match_passes where user_id = p_user and day = private.today()))::int
  from private.match_quota q $$;

create function private.may_play() returns boolean
language sql stable security definer set search_path = '' as $$
  select not enabled or private.rights_left(auth.uid()) > 0 from private.match_quota $$;

-- Maç başlayınca hak düşer. Davetle gelen harcamaz; davetli odayı kuran (ya da devralan) harcar.
create function private.spend_rights() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (select enabled from private.match_quota) then return null; end if;
  delete from public.match_passes p using public.room_players rp
    where rp.room_id = new.id and p.user_id = rp.user_id and p.day < private.today() - 1;
  insert into public.match_passes (user_id, room_id, day)
    select user_id, new.id, private.today() from public.room_players where room_id = new.id and (not invited or user_id = new.host_id)
    order by user_id on conflict do nothing;
  return null;
end $$;
create trigger spend_rights after update of status on public.match_rooms
  for each row when (old.status = 'lobby' and new.status = 'playing') execute function private.spend_rights();

-- Bütün rakipleri maçın başında kaçan oyuncunun hakkını geri verir. Kaçanın kendi hakkı geri gelmez.
create function private.refund_rights(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.match_passes where room_id = p_room) then return; end if;
  with who as (
    select rp.user_id, r.started_at + q.early as until,
      case when rp.claim is not null then null                                            -- maçı bitirdi
        when rp.gone_at is not null then rp.gone_at                                       -- bıraktı
        when rp.last_seen < now() - interval '3 minutes' then rp.last_seen end as gone    -- sessizce koptu
    from public.room_players rp join public.match_rooms r on r.id = rp.room_id, private.match_quota q
    where rp.room_id = p_room and r.started_at is not null)
  delete from public.match_passes p using who me
    where p.room_id = p_room and p.user_id = me.user_id
      and exists (select 1 from who o where o.user_id <> me.user_id)
      and not exists (select 1 from who o where o.user_id <> me.user_id
        and (o.gone is null or o.gone >= o.until or o.gone >= coalesce(me.gone, 'infinity')));
end $$;

create function private.note_gone() returns trigger
language plpgsql security definer set search_path = '' as $$ begin new.gone_at := now(); return new; end $$;
create trigger note_gone before update of last_seen on public.room_players
  for each row when (new.last_seen = 'epoch' and old.last_seen <> 'epoch') execute function private.note_gone();

create function private.after_gone() returns trigger
language plpgsql security definer set search_path = '' as $$ begin perform private.refund_rights(new.room_id); return null; end $$;
create trigger after_gone after update of last_seen on public.room_players
  for each row when (new.last_seen = 'epoch' and old.last_seen <> 'epoch') execute function private.after_gone();

-- Sessizce kopan rakip, maç sonuçlanırken ya da oda silinirken anlaşılır.
create function private.room_over() returns trigger
language plpgsql security definer set search_path = '' as $$ begin perform private.refund_rights(old.id); return coalesce(new, old); end $$;
create trigger room_done after update of status on public.match_rooms
  for each row when (old.status = 'playing' and new.status = 'done') execute function private.room_over();
create trigger room_gone before delete on public.match_rooms
  for each row when (old.status = 'playing') execute function private.room_over();

-- ============ İŞLEVLER ============
create function public.match_rights() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  return (select jsonb_build_object('enabled', q.enabled, 'left', private.rights_left(auth.uid()),
    'extra', q.extra - coalesce((select used from public.match_extras where user_id = auth.uid() and day = private.today()), 0),
    'resetsIn', extract(epoch from ((private.today() + 1)::timestamp at time zone 'Europe/Istanbul') - now())::int) from private.match_quota q);
end $$;

-- Bir ek maç açar; günlük üst sınır burada sayılır.
create function public.extra_match() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q private.match_quota;
begin
  perform private.hit('extra', 20, interval '10 minutes');
  select * into q from private.match_quota;
  if q.enabled and private.rights_left(auth.uid()) = 0 then
    insert into public.match_extras as e values (auth.uid(), private.today(), 1)
    on conflict (user_id) do update set day = excluded.day, used = case when e.day = excluded.day then e.used + 1 else 1 end
      where e.day <> excluded.day or e.used < q.extra;
  end if;
  return public.match_rights();
end $$;

-- Aşağıdaki üç işlev 0004'tekilerin aynısıdır; yalnız hak denetimi ve "davetle geldi" bilgisi eklendi.
create or replace function public.create_room(p_length text, p_proto int, p_questions_v int, p_open boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_length is null or p_length not in ('short', 'normal', 'long') then raise exception 'bad_input'; end if;
  perform private.hit('create', 10, interval '10 minutes');
  perform pg_advisory_xact_lock(720260);
  perform private.leave_others(null);
  if not private.may_play() then return jsonb_build_object('error', 'no_rights'); end if;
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
  update public.room_players set invited = true where room_id = r.id and user_id = auth.uid();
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
  if not private.may_play() then return jsonb_build_object('error', 'no_rights'); end if;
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

-- Tek tek yazılır: can_read ve can_write oyunculara açık KALMALI, oda kanalları onlarla çalışır
revoke execute on function private.today(), private.rights_left(uuid), private.may_play(), private.spend_rights(), private.refund_rights(uuid),
  private.note_gone(), private.after_gone(), private.room_over() from public, anon, authenticated;
revoke execute on function public.match_rights(), public.extra_match() from public, anon;
grant execute on function public.match_rights(), public.extra_match() to authenticated;

commit;
