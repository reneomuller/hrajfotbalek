-- =============================================================================
-- ROUND 43 — A WEEKLY GAME (2026-12-07).
--
-- The owner: "before posting a game, i would like the organizer to be able to
-- check a box 'recurring game' - the box stays ticked by default once it's
-- ticked the first time. This will then make the game recurring, visible
-- ahead by the pre-defined calendar view of the users."
--
-- 1. `games.series_id` / `games.recurring` — every game in a series carries
--    the series' id (the first game's own id) and the one flag. The flag is a
--    SERIES property stored on each row: `set_game_recurring` writes it on
--    every game of the series, so unticking it on any game stops the series.
-- 2. `extend_recurring_series(series)` — the only thing that creates a copy.
--    It takes the LATEST game of the series as the template and inserts the
--    next weekly occurrence (same Prague wall-clock time across a DST change)
--    for as long as that occurrence starts before now + `recurring_horizon_days()`
--    — eight days, which is `policy.schedule.visibleDays`, the players' view.
--    So the next week's game exists from the moment it could be seen, and
--    never earlier: nothing is scheduled months out. Weeks already gone are
--    skipped, never back-filled.
-- 3. `extend_recurring_games()` — every series, for the five-minute cron.
-- 4. `set_game_recurring(game, on)` — admin only. Turning it on extends at
--    once, so the organizer sees the copy appear; turning it off leaves the
--    games already created in place (they are ordinary games now).
--
-- A copy is PUBLISHED on insert, with a `game_published` event whose metadata
-- says `rail: recurring`. `publish_game`'s "games are never auto-published"
-- comment described the draft step round 7 removed from the admin flow; the
-- explicit admin act here is the tick on the series.
--
-- Additive, idempotent, NOT deploy-first, order-free against
-- `20261207110000_game_bots.sql` (each probes the other's flag). The deploy is
-- safe without it: the form shows the box only once `app_capabilities()` says
-- `recurringGames`, and the cron skips the call.
--
--   node scripts/apply-migration.mjs \
--     supabase/migrations/20261207100000_recurring_games.sql --production
-- =============================================================================

alter table public.games add column if not exists series_id uuid;
alter table public.games add column if not exists recurring boolean not null default false;

create index if not exists games_series_id_idx
  on public.games (series_id, starts_at desc) where series_id is not null;

comment on column public.games.series_id is
  'Round 43 — the weekly series this game belongs to: the first game''s own id. Null for a one-off.';
comment on column public.games.recurring is
  'Round 43 — the series continues: the cron creates next week''s copy when it comes into the players'' view. Stored on every game of the series.';

-- -----------------------------------------------------------------------------
-- Policy as functions, like `credit_validity_days()`.
-- -----------------------------------------------------------------------------

create or replace function public.recurring_horizon_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 8 $$;

comment on function public.recurring_horizon_days() is
  'Round 43 — how far ahead a weekly copy is created: `policy.schedule.visibleDays`, restated. SQL is the authority.';

-- The same Prague wall-clock time a week later, across a DST change.
create or replace function public.next_weekly_kickoff(p_starts_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select ((p_starts_at at time zone 'Europe/Prague') + interval '7 days') at time zone 'Europe/Prague'
$$;

-- -----------------------------------------------------------------------------
-- extend_recurring_series(series) — internal: the one writer of copies.
-- -----------------------------------------------------------------------------

create or replace function public.extend_recurring_series(p_series_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_template public.games%rowtype;
  v_next     timestamptz;
  v_id       uuid;
  v_created  integer := 0;
  v_horizon  constant interval := make_interval(days => public.recurring_horizon_days());
begin
  perform pg_advisory_xact_lock(hashtextextended('recurring:' || p_series_id::text, 0));

  loop
    -- The latest game of the series, whatever its status: a cancelled week is
    -- still the shape of the one after it.
    select * into v_template
      from public.games g
     where g.series_id = p_series_id
     order by g.starts_at desc
     limit 1;
    exit when not found or not v_template.recurring;

    v_next := public.next_weekly_kickoff(v_template.starts_at);
    -- Weeks already gone are skipped: a series nobody extended for a month
    -- resumes next week, it does not create games in the past.
    while v_next <= now() loop
      v_next := public.next_weekly_kickoff(v_next);
    end loop;
    exit when v_next >= now() + v_horizon;

    insert into public.games (
      venue, venue_id, starts_at, capacity, price_czk, status, city, brand,
      format, surface, notes, duration_minutes, allowed_skill_levels, subs_per_team,
      meeting_point, pitch_name, guest_count, language, indoor, series_id, recurring
    )
    select
      g.venue, g.venue_id, v_next, g.capacity, g.price_czk, 'published', g.city, g.brand,
      g.format, g.surface, g.notes, g.duration_minutes, g.allowed_skill_levels, g.subs_per_team,
      g.meeting_point, g.pitch_name, 0, g.language, g.indoor, p_series_id, true
      from public.games g
     where g.id = v_template.id
    returning id into v_id;

    -- The organizer comes with the game — name, phone, handle and the linked
    -- player — so the copy's card and contact block read like the original's.
    insert into public.game_organizer_contacts
      (game_id, organizer_name, organizer_phone, organizer_telegram, organizer_player_id)
    select v_id, c.organizer_name, c.organizer_phone, c.organizer_telegram, c.organizer_player_id
      from public.game_organizer_contacts c
     where c.game_id = v_template.id;

    insert into public.events (event_type, game_id, metadata, city, brand)
    values ('game_published', v_id,
            jsonb_build_object('capacity', v_template.capacity, 'price_czk', v_template.price_czk,
                               'rail', 'recurring', 'series_id', p_series_id,
                               'copied_from', v_template.id),
            v_template.city, v_template.brand);

    v_created := v_created + 1;
  end loop;

  return v_created;
end $$;

revoke execute on function public.extend_recurring_series(uuid) from public, anon, authenticated;

comment on function public.extend_recurring_series(uuid) is
  'Round 43 — internal. Creates the weekly copies of one series up to the horizon; called by set_game_recurring and extend_recurring_games.';

-- -----------------------------------------------------------------------------
-- extend_recurring_games() — every series; the five-minute cron calls it.
-- -----------------------------------------------------------------------------

create or replace function public.extend_recurring_games()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_series uuid;
  v_total  integer := 0;
begin
  if not (public.is_admin_caller() or public.is_service_role()) then
    raise exception 'INSUFFICIENT_PERMISSION' using detail = 'admin only';
  end if;

  for v_series in
    select distinct g.series_id from public.games g
     where g.recurring and g.series_id is not null
  loop
    v_total := v_total + public.extend_recurring_series(v_series);
  end loop;

  return v_total;
end $$;

revoke execute on function public.extend_recurring_games() from public, anon;
grant execute on function public.extend_recurring_games() to authenticated, service_role;

comment on function public.extend_recurring_games() is
  'Round 43 — admin or service role. Creates next week''s copy of every recurring series once it is within the players'' view. Returns how many were created.';

-- -----------------------------------------------------------------------------
-- set_game_recurring(game, on) — the admin's tick.
-- -----------------------------------------------------------------------------

create or replace function public.set_game_recurring(p_game_id uuid, p_recurring boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game   public.games%rowtype;
  v_series uuid;
begin
  if not (public.is_admin_caller() or public.is_service_role()) then
    raise exception 'INSUFFICIENT_PERMISSION' using detail = 'admin only';
  end if;
  if p_recurring is null then
    raise exception 'INVALID_RECURRING';
  end if;

  select * into v_game from public.games g where g.id = p_game_id;
  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  -- Off, on a game that was never in a series: nothing to write. A one-off
  -- edited and saved unticked must not acquire a series id.
  if not p_recurring and v_game.series_id is null then
    return 0;
  end if;

  v_series := coalesce(v_game.series_id, p_game_id);

  update public.games
     set recurring = p_recurring,
         series_id = v_series
   where id = p_game_id or series_id = v_series;

  if not p_recurring then
    return 0;
  end if;

  return public.extend_recurring_series(v_series);
end $$;

revoke execute on function public.set_game_recurring(uuid, boolean) from public, anon;
grant execute on function public.set_game_recurring(uuid, boolean) to authenticated, service_role;

comment on function public.set_game_recurring(uuid, boolean) is
  'Round 43 — admin only. Makes a game weekly (and creates the copies already in view), or stops its series. Returns how many copies were created.';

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
    -- Round 43's other file, `20261207110000_game_bots.sql`.
    'gameBots',          to_jsonb(exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'game_bots')),
    -- Created by THIS file.
    'recurringGames',    true
  )
$$;

-- -----------------------------------------------------------------------------
-- VERIFICATION — SHAPE ONLY.
-- -----------------------------------------------------------------------------

do $$
declare v_caps jsonb := public.app_capabilities();
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'games' and column_name = 'series_id')
     or not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'games' and column_name = 'recurring') then
    raise exception 'recurring: games.series_id / games.recurring is missing';
  end if;
  if public.recurring_horizon_days() <> 8 then
    raise exception 'recurring: the horizon is not eight days';
  end if;
  if has_function_privilege('anon', 'public.set_game_recurring(uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public.extend_recurring_games()', 'execute') then
    raise exception 'recurring: a signed-out visitor can call a recurring function';
  end if;
  if has_function_privilege('authenticated', 'public.extend_recurring_series(uuid)', 'execute')
     or has_function_privilege('anon', 'public.extend_recurring_series(uuid)', 'execute') then
    raise exception 'recurring: extend_recurring_series is callable through the API';
  end if;
  if (select count(*) from jsonb_object_keys(v_caps)) < 41
     or not (v_caps ->> 'recurringGames')::boolean
     or not (v_caps ->> 'gameReviews')::boolean then
    raise exception 'round 43: app_capabilities is not 41 flags with recurringGames: %', v_caps;
  end if;
end $$;
