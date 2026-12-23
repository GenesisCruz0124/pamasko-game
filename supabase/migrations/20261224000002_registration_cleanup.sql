select cron.schedule('pamasko-events-cleanup', '23 18 * * *', $$delete from public.events where expires_at < now()$$);
