-- 0005: satırlar her yerde aynı sırayla kilitlenir: önce oda, sonra oyuncu.
-- Ters sırada, "Başlat" ile aynı ana denk gelen bir yoklama birbirini kilitliyor ve maç başlamıyordu.
-- 0004 kurulu veritabanına bir kez uygulanır. Hiçbir satır değişmez; eski uygulama sürümleri çalışmaya devam eder.
begin;

create or replace function private.show_room(p_room uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  -- last_seen 'epoch': oyuncu bu maçı bıraktı; geri dönemez
  if exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid() and last_seen < now() - interval '25 seconds' and last_seen > 'epoch') then
    perform 1 from public.match_rooms where id = p_room for update;
    update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid() and last_seen > 'epoch';
    if found then update public.match_rooms set last_active = now() where id = p_room and status = 'lobby'; end if;
  end if;
  return (select jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'length', r.length, 'bots', r.bots, 'seed', r.seed::text,
    'proto', r.proto, 'qv', r.questions_v, 'open', r.open, 'joinedAgo', extract(epoch from now() - r.joined_at)::int,
    'players', (select jsonb_agg(jsonb_build_object('seat', rp.seat, 'name', case when p.name_hidden then 'Oyuncu' else p.display_name end,
      'banner', p.banner_id, 'host', rp.user_id = r.host_id, 'me', rp.user_id = auth.uid()) order by rp.seat)
      from public.room_players rp join public.profiles p on p.id = rp.user_id where rp.room_id = r.id))
  from public.match_rooms r
  where r.id = p_room and exists (select 1 from public.room_players x where x.room_id = r.id and x.user_id = auth.uid()));
end $$;

-- Bırakılan maç ('epoch') canlandırılmaz; sonucunu bildiren oyuncu odayı ayrıca açık tutmaz.
create or replace function public.touch_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick();
  if not exists (select 1 from public.room_players where room_id = p_room and user_id = auth.uid() and claim is null and last_seen > 'epoch') then return; end if;
  update public.match_rooms set last_active = now() where id = p_room and last_active < now() - interval '60 seconds';
  update public.room_players set last_seen = now() where room_id = p_room and user_id = auth.uid() and claim is null and last_seen > 'epoch';
end $$;

commit;
