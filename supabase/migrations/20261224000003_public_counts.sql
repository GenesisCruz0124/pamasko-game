-- Two totals for the public pages, and nothing else. A registered person who is playing counts once, as a player.
create function public.public_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'hosts', (select count(*) from auth.users),
    'participants', (select count(*) from public.players)
      + (select count(*) from public.registrants where player_id is null));
$$;
revoke execute on function public.public_counts() from public, anon, authenticated;
grant execute on function public.public_counts() to anon, authenticated;
