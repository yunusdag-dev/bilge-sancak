-- 0006: çevrimiçi oyun üyelik ister (Google ile giriş) ve kullanılmayan üyelikler silinir.
-- 0005 kurulu veritabanına bir kez uygulanır. Hiçbir satır silinmez.
-- SIRA ÖNEMLİ: Google girişi panelde kurulup yeni sürüm oyunculara ulaşmadan UYGULANMAZ; eski sürümler çevrimiçi oynayamaz olur.
begin;

-- Sınırlı her işlev buradan geçer; misafir oturumu ilk adımda geri çevrilir.
-- Bilerek dışarıda: delete_account (misafir de verisini silebilmeli).
create or replace function private.hit(p_action text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception 'sign_in'; end if;
  insert into public.rate_limits as r values (auth.uid(), p_action, date_bin(p_window, now(), 'epoch'), 1)
  on conflict (user_id, action, window_at) do update set hits = r.hits + 1 returning r.hits into n;
  if n > p_max then raise exception 'rate_limited'; end if;
end $$;

-- Üyelik e-posta içerir; bir yıl hiç kullanılmayan hesap saklanmaz. Misafir kayıtları için süre 30 gün kalır.
create or replace function private.cleanup_daily() returns void
language sql security definer set search_path = '' as $$
  delete from public.match_results where ended_at < now() - interval '90 days';
  delete from public.weekly_scores where week < private.week() - 56;
  delete from public.weekly_rewards where week < private.week() - 91;
  delete from public.friendships where not accepted and created_at < now() - interval '90 days';
  delete from auth.users u where coalesce(u.last_sign_in_at, u.created_at) < now() - case when u.is_anonymous then interval '30 days' else interval '1 year' end
    and not exists (select 1 from public.match_results m where m.user_id = u.id and m.ended_at > now() - interval '30 days')
    and not exists (select 1 from public.profiles p where p.id = u.id and p.seen_at > now() - case when u.is_anonymous then interval '30 days' else interval '1 year' end)
    and not exists (select 1 from public.room_players x where x.user_id = u.id);
  delete from auth.audit_log_entries where created_at < now() - interval '30 days'; -- IP adresi içerir (KVKK: saklama süresi)
  delete from cron.job_run_details where end_time < now() - interval '2 days'; $$;

commit;
