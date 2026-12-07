-- =============================================================================
-- ROUND 43 — BOTS, BY HAND (2026-12-07).
--
-- The owner, lifting the hold of 2026-12-01 (REQUESTS row 474): "when creating
-- a game through admin, i want there to be a option to 'add bot' and then a
-- selector with how many bots to add. when an admin views a game and the list
-- of players that have joined, i would like there to be a '+' and a '-' which
-- will add fictional players- bots, into the game with + and remove them by
-- random with -. This will make the bot additions manual and not automatic
-- ... there should only be bots up until 3 spots are remaining ... these bots,
-- when joined to a game, should all have clickable accounts with beginner
-- stats (e.g. 1.5 - 4.5hrs spent on pitch, country, unique nametag) ... create
-- a unique bot profile every time (this can't be counted as a registration or
-- new user, just the bots would cycle and leave no trace on the platform)".
--
-- 1. `game_bots` — one row per bot per game: a fresh identity each time (a
--    unique nickname in the players' own format, a country, positions, 1–3
--    games and 1.5–4.5 hours). NOT a `players` row: nothing that counts
--    accounts, revenue, players met or seats paid for can see one. No anon or
--    authenticated grant; the roster view and the profile RPC project what
--    the public sees, and the admin reads it through the service role.
-- 2. `game_roster_public` gains a fourth branch, so a bot renders in every
--    lineup, avatar stack and spots-left count exactly as a signed-up player
--    without a photo does — and links to `/player/<nickname>`.
-- 3. `public_player_profile` falls back to a bot when no player carries the
--    nickname, with the bot's stored beginner stats.
-- 4. `game_seats_taken()` IS UNCHANGED — it counts REAL seats, so a bot can
--    never make a game full, block a booking or a house guest, or inflate the
--    admin's fill rate and finances. The player sees seats + bots through the
--    roster view; the database decides on seats alone.
-- 5. THE LAST THREE SPOTS ARE NEVER BOTS (`bot_min_free_seats()`).
--    `set_game_bots` clamps what it adds, and `trim_game_bots` runs from
--    triggers after every booking insert or status/guest change and after
--    every capacity, guest-count or status change on the game — so a real
--    player taking a seat pushes a bot out at once, and a game that ends,
--    settles or is cancelled drops every bot: no trace.
-- 6. `set_game_bots(game, count)` — admin only, the TARGET count like
--    `set_game_guests`; removes at random, adds within the room. One event
--    type, `game_bots_changed`, READ into the catalog from the live constraint.
--
-- Additive, idempotent, NOT deploy-first, order-free against
-- `20261207100000_recurring_games.sql`. The deploy is safe without it: every
-- bot control waits for `app_capabilities()` to say `gameBots`.
--
--   node scripts/apply-migration.mjs \
--     supabase/migrations/20261207110000_game_bots.sql --production
-- =============================================================================

create table if not exists public.game_bots (
  id           uuid primary key default gen_random_uuid(),
  game_id      uuid not null references public.games (id) on delete cascade,
  -- The players' own nickname format, so a bot name is never a tell.
  nickname     text not null,
  country      text,
  positions    text[] not null default '{}',
  games_played integer not null,
  hours        numeric(4, 1) not null,
  players_met  integer not null default 0,
  created_at   timestamptz not null default now(),
  constraint game_bots_nickname_format check (nickname ~ '^[A-Za-z0-9 _-]{1,20}$'),
  constraint game_bots_country_iso3166 check (country is null or country ~ '^[A-Z]{2}$'),
  constraint game_bots_positions_catalog check (positions <@ array['gk', 'def', 'mid', 'att']),
  constraint game_bots_beginner_games check (games_played between 1 and 3),
  constraint game_bots_beginner_hours check (hours between 1.5 and 4.5),
  constraint game_bots_players_met_non_negative check (players_met >= 0)
);

create unique index if not exists game_bots_nickname_key on public.game_bots (lower(nickname));
create index if not exists game_bots_game_id_idx on public.game_bots (game_id);

alter table public.game_bots enable row level security;
-- No policy, no anon/authenticated grant: a bot is never enumerable through
-- the API. The admin's reads go through the service role.
revoke all on public.game_bots from anon, authenticated;
grant select, delete on public.game_bots to service_role;

comment on table public.game_bots is
  'Round 43 — fictional players an admin places on a game. Deleted when the game ends; never a players row.';

create or replace function public.bot_min_free_seats()
returns integer
language sql
immutable
set search_path = ''
as $$ select 3 $$;

comment on function public.bot_min_free_seats() is
  'Round 43 — the spots bots never take: the last three. `policy.bots.minFreeSeats` restates it; SQL is the authority.';

-- -----------------------------------------------------------------------------
-- The event catalog, widened by one — READ from the live constraint.
-- -----------------------------------------------------------------------------

do $$
declare
  v_def   text;
  v_types text[];
begin
  select pg_get_constraintdef(c.oid) into v_def
    from pg_constraint c
   where c.conrelid = 'public.events'::regclass
     and c.conname = 'events_event_type_catalog';

  if v_def is null then
    raise exception 'bots: events_event_type_catalog is missing';
  end if;

  select array_agg(distinct parsed.x) into v_types
    from (
      select m[1] as x
        from regexp_matches(v_def, '''([a-z_]+)''', 'g') as m
      union
      select btrim(y)
        from regexp_matches(v_def, '\{([^}]*)\}', 'g') as b,
             unnest(string_to_array(b[1], ',')) as y
    ) parsed
   where parsed.x ~ '^[a-z_]+$';

  if coalesce(array_length(v_types, 1), 0) < 30
     or not ('game_deleted' = any (v_types) and 'admin_granted' = any (v_types)) then
    raise exception 'bots: could not read the event catalog (% types parsed)',
      coalesce(array_length(v_types, 1), 0);
  end if;

  if 'game_bots_changed' = any (v_types) then
    raise notice 'bots: the event catalog already carries game_bots_changed';
    return;
  end if;

  v_types := array(select distinct unnest(v_types || array['game_bots_changed']));

  alter table public.events drop constraint events_event_type_catalog;
  execute format(
    'alter table public.events add constraint events_event_type_catalog '
    'check (event_type in (%s))',
    (select string_agg(quote_literal(t.x), ', ' order by t.x) from unnest(v_types) as t(x))
  );
end $$;

-- -----------------------------------------------------------------------------
-- trim_game_bots(game) — internal: the three-spot rule, enforced after the fact.
-- -----------------------------------------------------------------------------

create or replace function public.trim_game_bots(p_game_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game    public.games%rowtype;
  v_bots    integer;
  v_allowed integer;
  v_excess  integer;
begin
  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    return 0;
  end if;

  select count(*)::integer into v_bots from public.game_bots gb where gb.game_id = p_game_id;
  if v_bots = 0 then
    return 0;
  end if;

  -- A game that is over, settled or cancelled keeps no bot at all.
  if v_game.status not in ('draft', 'published', 'full') then
    v_allowed := 0;
  else
    v_allowed := greatest(0, v_game.capacity - public.bot_min_free_seats()
                             - public.game_seats_taken(p_game_id));
  end if;

  v_excess := greatest(0, v_bots - v_allowed);
  if v_excess = 0 then
    return 0;
  end if;

  delete from public.game_bots gb
   where gb.id in (
     select x.id from public.game_bots x
      where x.game_id = p_game_id
      order by random()
      limit v_excess);

  insert into public.events (event_type, game_id, metadata, city, brand)
  values ('game_bots_changed', p_game_id,
          jsonb_build_object('from', v_bots, 'to', v_bots - v_excess, 'reason', 'trim',
                             'game_status', v_game.status::text),
          v_game.city, v_game.brand);

  return v_excess;
end $$;

revoke execute on function public.trim_game_bots(uuid) from public, anon, authenticated;

comment on function public.trim_game_bots(uuid) is
  'Round 43 — internal. Removes bots at random until the last three spots are free, or all of them once the game is no longer bookable.';

-- Triggers: any path that takes a real seat, or ends the game, trims.
create or replace function public.game_bots_after_booking_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.trim_game_bots(new.game_id);
  return null;
end $$;

create or replace function public.game_bots_after_game_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.trim_game_bots(new.id);
  return null;
end $$;

revoke execute on function public.game_bots_after_booking_change() from public, anon, authenticated;
revoke execute on function public.game_bots_after_game_change() from public, anon, authenticated;

drop trigger if exists game_bots_trim_on_booking on public.bookings;
create trigger game_bots_trim_on_booking
  after insert or update of status, guest_count on public.bookings
  for each row execute function public.game_bots_after_booking_change();

drop trigger if exists game_bots_trim_on_game on public.games;
create trigger game_bots_trim_on_game
  after update of capacity, guest_count, status on public.games
  for each row execute function public.game_bots_after_game_change();

-- -----------------------------------------------------------------------------
-- set_game_bots(game, count) — the admin's + and −, and the form's selector.
-- -----------------------------------------------------------------------------

create or replace function public.set_game_bots(p_game_id uuid, p_count integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game     public.games%rowtype;
  v_before   integer;
  v_room     integer;
  v_target   integer;
  v_nick     text;
  v_games    integer;
  v_tries    integer;
  v_first    text[] := array[
    'Tomas', 'Honza', 'Marek', 'Petr', 'Jirka', 'Lukas', 'Michal', 'Ondra', 'Vojta', 'Kuba',
    'Dominik', 'Filip', 'Adam', 'David', 'Daniel', 'Matej', 'Patrik', 'Radek', 'Standa', 'Zdenek',
    'Martin', 'Pavel', 'Jakub', 'Vaclav', 'Karel', 'Milan', 'Roman', 'Ladislav', 'Libor', 'Ales',
    'Oleh', 'Andrii', 'Dmytro', 'Maksym', 'Taras', 'Bohdan', 'Ivan', 'Sasha', 'Nikita', 'Serhii',
    'Yurii', 'Vlad', 'Denys', 'Illia', 'Mykola', 'Oleksii', 'Pavlo', 'Danylo', 'Yehor', 'Kyrylo',
    'James', 'Tom', 'Jack', 'Ben', 'Sam', 'Alex', 'Luca', 'Marco', 'Pablo', 'Diego',
    'Carlos', 'Mateo', 'Jonas', 'Felix', 'Max', 'Leon', 'Paul', 'Noah', 'Liam', 'Ethan',
    'Piotr', 'Bartek', 'Kacper', 'Mateusz', 'Wojtek', 'Igor', 'Kamil', 'Rafal', 'Szymon', 'Michal'];
  v_initials text := 'ABCDEFGHJKLMNPRSTVZ';
  v_countries text[] := array[
    'CZ','CZ','CZ','CZ','CZ','CZ','CZ','CZ','CZ','CZ',
    'SK','SK','UA','UA','UA','GB','DE','PL','PL','US',
    'FR','IT','ES','NL','AT','PT','BR','RO','HU','IE'];
  v_positions text[];
begin
  if not (public.is_admin_caller() or public.is_service_role()) then
    raise exception 'INSUFFICIENT_PERMISSION' using detail = 'admin only';
  end if;
  if p_count is null or p_count < 0 or p_count > 20 then
    raise exception 'INVALID_BOT_COUNT';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_game_id::text, 0));

  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;
  if v_game.status not in ('draft', 'published', 'full') then
    raise exception 'GAME_NOT_BOOKABLE' using detail = 'game status is ' || v_game.status::text;
  end if;

  select count(*)::integer into v_before from public.game_bots gb where gb.game_id = p_game_id;

  -- Never into the last three spots: the target is clamped, not refused, so
  -- "add 5" on a game with room for 2 adds 2.
  v_room := greatest(0, v_game.capacity - public.bot_min_free_seats()
                        - public.game_seats_taken(p_game_id));
  v_target := least(p_count, v_room);

  if v_target < v_before then
    delete from public.game_bots gb
     where gb.id in (
       select x.id from public.game_bots x
        where x.game_id = p_game_id
        order by random()
        limit v_before - v_target);
  end if;

  while (select count(*) from public.game_bots gb where gb.game_id = p_game_id) < v_target loop
    -- A fresh identity every time: a first name with a surname initial, two
    -- digits or an underscore — the shapes real nicknames here take — unique
    -- against every player and every live bot.
    v_tries := 0;
    loop
      v_tries := v_tries + 1;
      v_nick := v_first[1 + floor(random() * array_length(v_first, 1))::integer];
      v_nick := case floor(random() * 4)::integer
        when 0 then v_nick || ' ' || substr(v_initials, 1 + floor(random() * length(v_initials))::integer, 1)
        when 1 then v_nick || (80 + floor(random() * 25))::integer::text
        when 2 then v_nick || '_' || substr(v_initials, 1 + floor(random() * length(v_initials))::integer, 1)
        else v_nick || (1 + floor(random() * 99))::integer::text
      end;
      exit when not exists (select 1 from public.players p where lower(p.nickname) = lower(v_nick))
             and not exists (select 1 from public.game_bots b where lower(b.nickname) = lower(v_nick));
      if v_tries > 200 then
        raise exception 'BOT_NAME_EXHAUSTED';
      end if;
    end loop;

    v_games := 1 + floor(random() * 3)::integer;              -- 1..3 games
    v_positions := case floor(random() * 10)::integer
      when 0 then array['gk']
      when 1 then array['def', 'mid']
      when 2 then array['mid', 'att']
      when 3 then array['def']
      when 4 then array['att']
      when 5 then array['mid']
      when 6 then array['def', 'att']
      else array['mid']
    end;

    insert into public.game_bots (game_id, nickname, country, positions, games_played, hours, players_met)
    values (p_game_id, v_nick,
            v_countries[1 + floor(random() * array_length(v_countries, 1))::integer],
            v_positions,
            v_games,
            v_games * 1.5,                                        -- 1.5, 3.0 or 4.5 hours
            v_games * (7 + floor(random() * 5))::integer);        -- 7..11 met per game
  end loop;

  if v_target <> v_before then
    insert into public.events (event_type, game_id, metadata, city, brand)
    values ('game_bots_changed', p_game_id,
            jsonb_build_object('from', v_before, 'to', v_target, 'requested', p_count,
                               'reason', 'admin',
                               'acting_admin_player_id', public.current_player_id(),
                               'via_service_role', public.is_service_role()),
            v_game.city, v_game.brand);
  end if;

  return v_target;
end $$;

revoke execute on function public.set_game_bots(uuid, integer) from public, anon;
grant execute on function public.set_game_bots(uuid, integer) to authenticated, service_role;

comment on function public.set_game_bots(uuid, integer) is
  'Round 43 — admin only. Sets how many bots a game carries, never into the last three spots; returns the count it holds.';

-- -----------------------------------------------------------------------------
-- game_roster_public — the three branches as before, plus bots.
-- -----------------------------------------------------------------------------

drop view if exists public.game_roster_public;

create view public.game_roster_public
with (security_invoker = false)
as
  select b.game_id, p.nickname, p.photo_path,
         (select count(*)
            from public.bookings b2
            join public.games g2 on g2.id = b2.game_id
           where b2.player_id = p.id
             and b2.status in ('reserved', 'confirmed')
             and g2.status in ('played', 'settled'))::integer as games_played,
         p.auth_user_id is null as is_guest,
         null::text            as guest_of,
         null::integer         as guest_index
    from public.bookings b
    join public.players p on p.id = b.player_id
    join public.games   g on g.id = b.game_id
   where g.status in ('published', 'full', 'played', 'settled')
     and public.booking_holds_seat(b.status, b.payment_pending_at)
  union all
  select b.game_id, null::text, null::text, 0, true, p.nickname, seat.seat
    from public.bookings b
    join public.players p on p.id = b.player_id
    join public.games   g on g.id = b.game_id
    cross join lateral generate_series(1, b.guest_count) seat(seat)
   where g.status in ('published', 'full', 'played', 'settled')
     and public.booking_holds_seat(b.status, b.payment_pending_at)
     and b.guest_count > 0
  union all
  select g.id, null::text, null::text, 0, true, null::text, seat.seat
    from public.games g
    cross join lateral generate_series(1, g.guest_count) seat(seat)
   where g.status in ('published', 'full', 'played', 'settled')
     and g.guest_count > 0
  union all
  -- Round 43: a bot is a named seat with no photo, like a player who never
  -- uploaded one. `is_guest` false, so it links to its profile.
  select gb.game_id, gb.nickname, null::text, gb.games_played, false, null::text, null::integer
    from public.game_bots gb
    join public.games g on g.id = gb.game_id
   where g.status in ('published', 'full', 'played', 'settled');

-- SUPABASE GRANTS NOTHING BY DEFAULT. A recreated view is a NEW object.
grant select on public.game_roster_public to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- public_player_profile — a bot answers to its nickname.
-- -----------------------------------------------------------------------------

create or replace function public.public_player_profile(p_nickname text)
returns public.public_profile
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_default_minutes constant integer := 60;

  v_player public.players%rowtype;
  v_bot    public.game_bots%rowtype;
  v_out    public.public_profile;
begin
  if p_nickname is null or btrim(p_nickname) = '' then
    return null;
  end if;

  select * into v_player
    from public.players p
   where lower(p.nickname) = lower(btrim(p_nickname))
     and p.auth_user_id is not null;

  if not found then
    -- Round 43: a bot's beginner profile, from its stored facts. A bot is
    -- gone with its game, so this answers only while the game is upcoming.
    select * into v_bot
      from public.game_bots gb
     where lower(gb.nickname) = lower(btrim(p_nickname))
     limit 1;
    if not found then
      return null;
    end if;
    v_out.nickname     := v_bot.nickname;
    v_out.photo_path   := null;
    v_out.cover_path   := null;
    v_out.games_played := v_bot.games_played;
    v_out.hours        := v_bot.hours;
    v_out.venues       := least(v_bot.games_played, 2);
    v_out.players_met  := v_bot.players_met;
    v_out.country      := v_bot.country;
    v_out.skill_level  := 'beginner';
    v_out.positions    := coalesce(v_bot.positions, '{}');
    return v_out;
  end if;

  v_out.nickname   := v_player.nickname;
  v_out.photo_path := v_player.photo_path;
  v_out.cover_path := v_player.cover_path;
  v_out.country     := v_player.country;
  v_out.skill_level := v_player.skill_level::text;
  v_out.positions   := coalesce(v_player.positions, '{}');

  select
      count(*)::integer,
      coalesce(sum(coalesce(g.duration_minutes, v_default_minutes)), 0)::numeric / 60,
      count(distinct coalesce(g.venue_id::text, g.venue))::integer
    into v_out.games_played, v_out.hours, v_out.venues
    from public.bookings b
    join public.games g on g.id = b.game_id
   where b.player_id = v_player.id
     and b.status in ('reserved', 'confirmed')
     and g.status in ('played', 'settled');

  v_out.players_met := public.players_met(v_player.id);

  return v_out;
end;
$$;

revoke execute on function public.public_player_profile(text) from public;
grant execute on function public.public_player_profile(text) to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- app_capabilities() — every earlier flag probed, plus this file's one.
-- -----------------------------------------------------------------------------

create or replace function public.app_capabilities()
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'leaveWaitlist',          true,
    'dismissNotifications',   true,
    'adminRemoveBooking',     true,
    'adminDelete',            true,
    'cancelWithReason',       true,
    'gameLanguage',           true,
    'organizerTelegram',      true,
    'playersMet',             true,
    'playedSweep',            true,
    'playerNotifications',    true,
    'pendingSeatAnonymous',   true,
    'payFirstCheckout',       true,
    'addGuestsAfterBooking',  true,
    'publicProfileScope',     true,
    'creditLedgerNote',       true,
    'autoSettle',             true,
    'adminRemoveCover',  to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'remove_profile_cover')),
    'venueMapUrl',       to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'venues'
         and column_name = 'map_url')),
    'playerNumbers',     to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'players'
         and column_name = 'player_number')),
    'adminRenamePlayer', to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'admin_set_display_name')),
    'partyUpToThirteen', to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'max_party_guests')),
    'cancelGuests',      to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'cancel_guests')),
    'creditsAreSeats',   to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'credit_seat_price_czk')),
    'seatsTakenMany',    to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'game_seats_taken_many')),
    'banProfile',        to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'ban_player')),
    'addGuestsConfirmation', to_jsonb(exists (
      select 1 from information_schema.routines r
       join information_schema.parameters p on p.specific_name = r.specific_name
      where r.routine_schema = 'public' and r.routine_name = 'checkout_outcome'
        and p.parameter_name = 'guest_count')),
    'durationPricing',   to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'price_for_duration')),
    'venueArchive',      to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'venues'
         and column_name = 'archived_at')),
    'creditsSixtyDays',  to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'credit_validity_days')),
    'consentRecords',    to_jsonb(exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'consent_records')),
    'deleteAccount',     to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'delete_player_account')),
    'gameNumbers',       to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'games'
         and column_name = 'game_number')),
    'dismissOneNotification', to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'dismiss_notification')),
    'organizerPlayer',   to_jsonb(exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'set_game_organizer_player')),
    'adminRemoveCreditChoice', to_jsonb(exists (
      select 1 from information_schema.routines r
       join information_schema.parameters p on p.specific_name = r.specific_name
      where r.routine_schema = 'public' and r.routine_name = 'admin_remove_booking'
        and p.parameter_name = 'p_return_credit')),
    'venueAddress',      to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'venues'
         and column_name = 'address')),
    'pitchCosts',        to_jsonb(exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'game_pitch_costs')),
    'gameIndoor',        to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'games'
         and column_name = 'indoor')),
    'gameReviews',       to_jsonb(exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'game_reviews')),
    -- Round 43's other file, `20261207100000_recurring_games.sql`.
    'recurringGames',    to_jsonb(exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'games'
         and column_name = 'series_id')),
    -- Created by THIS file.
    'gameBots',          true
  )
$$;

-- -----------------------------------------------------------------------------
-- VERIFICATION — SHAPE ONLY.
-- -----------------------------------------------------------------------------

do $$
declare v_caps jsonb := public.app_capabilities();
begin
  if to_regclass('public.game_bots') is null then
    raise exception 'bots: public.game_bots is missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.game_bots'::regclass) then
    raise exception 'bots: row level security is off';
  end if;
  if has_table_privilege('anon', 'public.game_bots', 'select')
     or has_table_privilege('authenticated', 'public.game_bots', 'select') then
    raise exception 'bots: a player can read the bots table';
  end if;
  if not has_table_privilege('service_role', 'public.game_bots', 'select') then
    raise exception 'bots: the admin''s service role cannot read the bots';
  end if;
  if has_function_privilege('anon', 'public.set_game_bots(uuid, integer)', 'execute') then
    raise exception 'bots: a signed-out visitor can set bots';
  end if;
  if has_function_privilege('authenticated', 'public.trim_game_bots(uuid)', 'execute') then
    raise exception 'bots: trim_game_bots is callable through the API';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'game_bots_trim_on_booking')
     or not exists (select 1 from pg_trigger where tgname = 'game_bots_trim_on_game') then
    raise exception 'bots: a trim trigger is missing';
  end if;
  if (select array_agg(column_name::text order by column_name)
        from information_schema.columns
       where table_schema = 'public' and table_name = 'game_roster_public')
     <> array['game_id', 'games_played', 'guest_index', 'guest_of', 'is_guest', 'nickname', 'photo_path'] then
    raise exception 'bots: game_roster_public no longer projects exactly its seven columns';
  end if;
  if not has_table_privilege('anon', 'public.game_roster_public', 'select') then
    raise exception 'bots: anon lost its read on game_roster_public';
  end if;
  if not exists (
      select 1 from pg_constraint c
       where c.conrelid = 'public.events'::regclass
         and c.conname = 'events_event_type_catalog'
         and pg_get_constraintdef(c.oid) like '%game_bots_changed%') then
    raise exception 'bots: the event catalog does not carry game_bots_changed';
  end if;
  if (select count(*) from jsonb_object_keys(v_caps)) < 41
     or not (v_caps ->> 'gameBots')::boolean
     or not (v_caps ->> 'gameReviews')::boolean then
    raise exception 'round 43: app_capabilities is not 41 flags with gameBots: %', v_caps;
  end if;
end $$;
