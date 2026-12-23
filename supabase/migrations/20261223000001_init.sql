-- All access goes through the functions below. The tables themselves are closed to app users.
create table public.games (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  host_name text not null check (char_length(host_name) between 1 and 40),
  message text not null default '' check (char_length(message) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 days'
);
create index games_owner_idx on public.games(owner);
create index games_expires_idx on public.games(expires_at);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  seq int not null,
  nickname text not null check (char_length(nickname) between 1 and 30),
  relation text check (relation in ('Inaanak','Anak','Pamangkin','Kapatid','Pinsan','Relative','Kawork','Friend','Kapitbahay','Other')),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  gift_no int check (gift_no between 1 and 9),
  verify_code text unique,
  opened_at timestamptz,
  given_at timestamptz
);
create index players_game_idx on public.players(game_id);

create table public.prizes (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  amount int not null check (amount between 1 and 100000),
  player_id uuid unique references public.players(id) on delete cascade
);
create index prizes_game_idx on public.prizes(game_id);

create table public.signup_log (ip_hash text not null, at timestamptz not null default now());
create index signup_log_idx on public.signup_log(ip_hash, at);

alter table public.games enable row level security;
alter table public.players enable row level security;
alter table public.prizes enable row level security;
alter table public.signup_log enable row level security;
revoke all on public.games, public.players, public.prizes, public.signup_log from anon, authenticated;
grant select, insert on public.signup_log to service_role;

create function public.create_game(p_host text, p_message text, p_players jsonb, p_prizes jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_game uuid; v_players int; v_prizes bigint;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if jsonb_typeof(p_players) is distinct from 'array' or jsonb_typeof(p_prizes) is distinct from 'array'
    then raise exception 'Invalid game details.'; end if;
  v_players := jsonb_array_length(p_players);
  if v_players not between 1 and 50 then raise exception 'Add 1 to 50 people.'; end if;
  if jsonb_array_length(p_prizes) > 50 or exists (
    select 1 from jsonb_array_elements(p_prizes) x
    where coalesce((x->>'qty')::int, 0) not between 1 and 50)
    then raise exception 'Check the prize quantities.'; end if;
  select coalesce(sum((x->>'qty')::int), 0) into v_prizes from jsonb_array_elements(p_prizes) x;
  if v_prizes <> v_players then raise exception 'The number of prizes must match the number of people.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));
  if (select count(*) from public.games where owner = v_uid and expires_at > now()) >= 20
    then raise exception 'You can have up to 20 games. Delete an old one first.'; end if;

  insert into public.games(owner, host_name, message)
    values (v_uid, trim(p_host), trim(coalesce(p_message, ''))) returning id into v_game;
  insert into public.players(game_id, seq, nickname, relation)
    select v_game, o::int, trim(x->>'nickname'), nullif(x->>'relation', '')
    from jsonb_array_elements(p_players) with ordinality t(x, o);
  insert into public.prizes(game_id, amount)
    select v_game, (x->>'amount')::int
    from jsonb_array_elements(p_prizes) x, generate_series(1, (x->>'qty')::int);
  return v_game;
end $$;

create function public.my_games() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'host_name', g.host_name, 'created_at', g.created_at, 'expires_at', g.expires_at,
    'people', (select count(*) from public.players p where p.game_id = g.id),
    'opened', (select count(*) from public.players p where p.game_id = g.id and p.opened_at is not null),
    'total', (select sum(z.amount) from public.prizes z where z.game_id = g.id)
  ) order by g.created_at desc), '[]')
  from public.games g where g.owner = auth.uid() and g.expires_at > now();
$$;

create function public.game_detail(p_game uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', g.id, 'host_name', g.host_name, 'message', g.message, 'expires_at', g.expires_at,
    'total', (select sum(z.amount) from public.prizes z where z.game_id = g.id),
    'players', (select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nickname', p.nickname, 'relation', p.relation, 'token', p.token,
        'opened_at', p.opened_at, 'given_at', p.given_at, 'verify_code', p.verify_code, 'amount', z.amount
      ) order by p.seq) from public.players p left join public.prizes z on z.player_id = p.id where p.game_id = g.id))
  from public.games g where g.id = p_game and g.owner = auth.uid() and g.expires_at > now();
$$;

create function public.set_given(p_player uuid, p_given boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.players p set given_at = case when p_given then now() end
  from public.games g
  where p.id = p_player and g.id = p.game_id and g.owner = auth.uid() and p.opened_at is not null;
  if not found then raise exception 'Gift not found.'; end if;
end $$;

create function public.delete_game(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.games where id = p_game and owner = auth.uid();
  if not found then raise exception 'Game not found.'; end if;
end $$;

create function public.get_invite(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'host_name', g.host_name, 'message', g.message, 'nickname', p.nickname, 'relation', p.relation,
    'gift_no', p.gift_no, 'opened_at', p.opened_at, 'verify_code', p.verify_code, 'amount', z.amount)
  from public.players p join public.games g on g.id = p.game_id
  left join public.prizes z on z.player_id = p.id
  where p.token = p_token and g.expires_at > now();
$$;

-- The prize is chosen here, once. A second call returns the first result.
create function public.open_gift(p_token text, p_gift int, p_relation text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_p public.players; v_prize uuid;
begin
  -- Lock the game first so simultaneous openings take turns.
  perform 1 from public.games g join public.players p on p.game_id = g.id
    where p.token = p_token and g.expires_at > now() for update of g;
  if not found then raise exception 'This gift link is not valid or has expired.'; end if;
  select * into v_p from public.players where token = p_token for update;
  if v_p.opened_at is null then
    if p_gift is null or p_gift not between 1 and 9 then raise exception 'Pick a gift from 1 to 9.'; end if;
    if coalesce(v_p.relation, nullif(p_relation, '')) is null then raise exception 'Choose your relationship first.'; end if;
    select id into v_prize from public.prizes
      where game_id = v_p.game_id and player_id is null order by gen_random_uuid() limit 1;
    if v_prize is null then raise exception 'No prizes left.'; end if;
    update public.prizes set player_id = v_p.id where id = v_prize;
    update public.players set opened_at = now(), gift_no = p_gift,
      relation = coalesce(relation, p_relation),
      verify_code = upper(left(replace(gen_random_uuid()::text, '-', ''), 12))
      where id = v_p.id;
  end if;
  return public.get_invite(p_token);
end $$;

create function public.verify_gift(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('host_name', g.host_name, 'nickname', p.nickname, 'relation', p.relation,
    'amount', z.amount, 'gift_no', p.gift_no, 'opened_at', p.opened_at, 'verify_code', p.verify_code)
  from public.players p join public.games g on g.id = p.game_id join public.prizes z on z.player_id = p.id
  where p.verify_code = upper(regexp_replace(p_code, '[^0-9A-Fa-f]', '', 'g')) and g.expires_at > now();
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_game(text,text,jsonb,jsonb), public.my_games(), public.game_detail(uuid),
  public.set_given(uuid,boolean), public.delete_game(uuid) to authenticated;
grant execute on function public.get_invite(text), public.open_gift(text,int,text), public.verify_gift(text) to anon, authenticated;
