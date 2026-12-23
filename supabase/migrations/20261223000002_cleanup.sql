create extension if not exists pg_cron;
select cron.schedule('pamasko-cleanup', '17 18 * * *',
  $$delete from public.games where expires_at < now(); delete from public.signup_log where at < now() - interval '1 day'$$);
