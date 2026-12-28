-- Yalnızca deneme: Supabase'in hazır verdiği parçaların taklidi. Şema testi ve yük testi bunun üstüne kurulur.
create role anon; create role authenticated; create schema auth; create schema realtime; create schema cron;
create table auth.users(id uuid primary key, is_anonymous bool default false, created_at timestamptz default now(), last_sign_in_at timestamptz);
create table auth.audit_log_entries(created_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('t.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous', coalesce(current_setting('t.guest',true),'') = 'on')$$;
grant usage on schema auth, realtime, public to authenticated, anon;
create table realtime.messages(topic text, extension text); alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$select current_setting('t.topic',true)$$;
create table cron.job_run_details(end_time timestamptz); create function cron.schedule(text,text,text) returns int language sql as 'select 1';
