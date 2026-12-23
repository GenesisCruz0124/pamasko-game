-- One shared link where people register themselves. The host then picks who plays, per relationship.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  host_name text not null check (char_length(host_name) between 1 and 40),
  message text not null default '' check (char_length(message) <= 200),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 days'
);
create index events_owner_idx on public.events(owner);
create index events_expires_idx on public.events(expires_at);

-- The token becomes the player's gift token once the host picks them, so one link works throughout.
create table public.registrants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 30),
  relation text not null check (relation in ('Inaanak','Anak','Pamangkin','Kapatid','Pinsan','Relative','Kawork','Friend','Kapitbahay','Other')),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  player_id uuid unique references public.players(id) on delete set null,
  created_at timestamptz not null default now()
);
create index registrants_event_idx on public.registrants(event_id);

alter table public.games add column event_id uuid references public.events(id) on delete set null, add column label text;
create index games_event_idx on public.games(event_id);

alter table public.events enable row level security;
alter table public.registrants enable row level security;
revoke all on public.events, public.registrants from anon, authenticated;

-- Host functions

create function public.create_event(p_host text, p_message text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));
  if (select count(*) from public.events where owner = v_uid and expires_at > now()) >= 10
    then raise exception 'You can have up to 10 registration links. Delete an old one first.'; end if;
  insert into public.events(owner, host_name, message)
    values (v_uid, trim(p_host), trim(coalesce(p_message, ''))) returning id into v_id;
  return v_id;
end $$;

create function public.my_events() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'host_name', e.host_name, 'is_open', e.is_open,
    'registered', (select count(*) from public.registrants r where r.event_id = e.id),
    'playing', (select count(*) from public.registrants r where r.event_id = e.id and r.player_id is not null)
  ) order by e.created_at desc), '[]')
  from public.events e where e.owner = auth.uid() and e.expires_at > now();
$$;

create function public.event_detail(p_event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'host_name', e.host_name, 'token', e.token, 'is_open', e.is_open, 'expires_at', e.expires_at,
    'people', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id, 'nickname', r.nickname, 'relation', r.relation, 'created_at', r.created_at, 'game_id', p.game_id
      ) order by r.created_at, r.id), '[]')
      from public.registrants r left join public.players p on p.id = r.player_id where r.event_id = e.id))
  from public.events e where e.id = p_event and e.owner = auth.uid() and e.expires_at > now();
$$;

create function public.set_event_open(p_event uuid, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.events set is_open = p_open where id = p_event and owner = auth.uid();
  if not found then raise exception 'Registration link not found.'; end if;
end $$;

create function public.delete_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.events where id = p_event and owner = auth.uid();
  if not found then raise exception 'Registration link not found.'; end if;
end $$;

create function public.set_registrant_relation(p_registrant uuid, p_relation text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.registrants r set relation = p_relation from public.events e
  where r.id = p_registrant and e.id = r.event_id and e.owner = auth.uid() and r.player_id is null;
  if not found then raise exception 'This person is already in a game or was removed.'; end if;
end $$;

create function public.remove_registrant(p_registrant uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.registrants r using public.events e
  where r.id = p_registrant and e.id = r.event_id and e.owner = auth.uid() and r.player_id is null;
  if not found then raise exception 'This person is already in a game or was removed.'; end if;
end $$;

-- Turns the picked people of one relationship into a game. create_game checks the prizes and limits.
create function public.open_registered_game(p_event uuid, p_relation text, p_ids uuid[], p_prizes jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_e public.events; v_game uuid; v_people jsonb; v_ids uuid[];
begin
  -- Lock the event so a double tap can't put someone in two games.
  select * into v_e from public.events where id = p_event and owner = auth.uid() and expires_at > now() for update;
  if not found then raise exception 'Registration link not found.'; end if;
  perform 1 from public.registrants where event_id = v_e.id and id = any(p_ids) for update;
  select array_agg(r.id order by r.created_at, r.id),
      jsonb_agg(jsonb_build_object('nickname', r.nickname, 'relation', r.relation) order by r.created_at, r.id)
    into v_ids, v_people
    from public.registrants r
    where r.event_id = v_e.id and r.id = any(p_ids) and r.relation = p_relation and r.player_id is null;
  if v_ids is null then raise exception 'Pick at least one person.'; end if;
  if cardinality(v_ids) <> (select count(distinct x) from unnest(p_ids) x)
    then raise exception 'The list changed. Check who is picked and try again.'; end if;
  v_game := public.create_game(v_e.host_name, v_e.message, v_people, p_prizes);
  update public.games set event_id = v_e.id, label = p_relation where id = v_game;
  update public.players p set token = r.token from public.registrants r
    where p.game_id = v_game and r.id = v_ids[p.seq];
  update public.registrants r set player_id = p.id from public.players p
    where p.game_id = v_game and r.id = v_ids[p.seq];
  return v_game;
end $$;

-- Public functions

create function public.get_event(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('host_name', e.host_name, 'message', e.message, 'is_open', e.is_open)
  from public.events e where e.token = p_token and e.expires_at > now();
$$;

create function public.register(p_token text, p_nickname text, p_relation text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_e public.events; v_name text := trim(coalesce(p_nickname, '')); v_token text;
begin
  -- Lock the event so the limit holds when many people register at once.
  select * into v_e from public.events where token = p_token and expires_at > now() for update;
  if not found then raise exception 'This registration link is not valid or has expired.'; end if;
  if not v_e.is_open then raise exception 'Registration is closed.'; end if;
  if char_length(v_name) not between 1 and 30 then raise exception 'Enter a name of 1 to 30 characters.'; end if;
  if coalesce(p_relation, '') not in ('Inaanak','Anak','Pamangkin','Kapatid','Pinsan','Relative','Kawork','Friend','Kapitbahay','Other')
    then raise exception 'Choose your relationship first.'; end if;
  if (select count(*) from public.registrants where event_id = v_e.id) >= 300
    then raise exception 'Registration is full.'; end if;
  insert into public.registrants(event_id, nickname, relation)
    values (v_e.id, v_name, p_relation) returning token into v_token;
  return v_token;
end $$;

create function public.get_registration(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('host_name', e.host_name, 'nickname', r.nickname, 'relation', r.relation, 'event_token', e.token)
  from public.registrants r join public.events e on e.id = r.event_id
  where r.token = p_token and e.expires_at > now();
$$;

-- Same functions as before, now also returning the category and registration link of a game.

create or replace function public.my_games() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'host_name', g.host_name, 'label', g.label, 'created_at', g.created_at, 'expires_at', g.expires_at,
    'people', (select count(*) from public.players p where p.game_id = g.id),
    'opened', (select count(*) from public.players p where p.game_id = g.id and p.opened_at is not null),
    'total', (select sum(z.amount) from public.prizes z where z.game_id = g.id)
  ) order by g.created_at desc), '[]')
  from public.games g where g.owner = auth.uid() and g.expires_at > now();
$$;

create or replace function public.game_detail(p_game uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', g.id, 'host_name', g.host_name, 'label', g.label, 'event_id', g.event_id, 'message', g.message, 'expires_at', g.expires_at,
    'total', (select sum(z.amount) from public.prizes z where z.game_id = g.id),
    'players', (select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nickname', p.nickname, 'relation', p.relation, 'token', p.token,
        'opened_at', p.opened_at, 'given_at', p.given_at, 'verify_code', p.verify_code, 'amount', z.amount
      ) order by p.seq) from public.players p left join public.prizes z on z.player_id = p.id where p.game_id = g.id))
  from public.games g where g.id = p_game and g.owner = auth.uid() and g.expires_at > now();
$$;

revoke execute on function public.create_event(text,text), public.my_events(), public.event_detail(uuid),
  public.set_event_open(uuid,boolean), public.delete_event(uuid), public.set_registrant_relation(uuid,text),
  public.remove_registrant(uuid), public.open_registered_game(uuid,text,uuid[],jsonb),
  public.get_event(text), public.register(text,text,text), public.get_registration(text) from public, anon, authenticated;
grant execute on function public.create_event(text,text), public.my_events(), public.event_detail(uuid),
  public.set_event_open(uuid,boolean), public.delete_event(uuid), public.set_registrant_relation(uuid,text),
  public.remove_registrant(uuid), public.open_registered_game(uuid,text,uuid[],jsonb) to authenticated;
grant execute on function public.get_event(text), public.register(text,text,text), public.get_registration(text) to anon, authenticated;
