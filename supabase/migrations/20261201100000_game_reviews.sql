-- =============================================================================
-- ROUND 42 — HOW WAS THE GAME? (2026-12-01).
--
-- The owner: "a popup thing on top of the site that they can easily select
-- stars (1-10) and after they select the stars they optionally can write
-- feedback ... simple for the user to swipe this popup away or click x to
-- close it for the ones that don't want to rate." — and, the same day, before
-- this file reached production: "change the stars from 1-10 to 1-5".
--
-- 1. `game_reviews` — one row per player per game: a rating 1–5 and an
--    optional comment, or a row with neither when the player closed the prompt
--    without rating, so they are not asked again. NOBODY reads it but the
--    admin, through the service role: no anon or authenticated grant at all.
-- 2. `pending_game_review(window_days)` — the one game to ask the caller
--    about: their MOST RECENT finished game, if it ended inside the window and
--    they have not answered for it. Only the latest, so a player back from two
--    games is asked once rather than twice in a row.
-- 3. `submit_game_review(game, rating, comment)` / `dismiss_game_review(game)`
--    — the only writers. Both require the caller to have held a place in the
--    game when it finished — the same test the profile's games played and
--    hours use; nothing records who physically turned up.
-- 4. `app_capabilities()` — the 38 flags live on 2026-12-01, every one probed,
--    plus `gameReviews`.
--
-- Additive, idempotent, NOT deploy-first, order-free. The deploy is safe
-- without it: the prompt and the admin's reviews section render only once
-- `app_capabilities()` says `gameReviews`.
--
--   node scripts/apply-migration.mjs \
--     supabase/migrations/20261201100000_game_reviews.sql --production
-- =============================================================================

create table if not exists public.game_reviews (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  -- Null when the player closed the prompt without rating.
  rating     smallint check (rating between 1 and 5),
  comment    text check (comment is null or char_length(comment) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint game_reviews_one_per_player unique (game_id, player_id),
  constraint game_reviews_comment_needs_rating check (comment is null or rating is not null)
);

comment on table public.game_reviews is
  'How a player rated a game they held a place in, 1-5 with an optional comment '
  '(2026-12-01). A row with no rating means the prompt was closed unanswered. '
  'Read by the admin only, through the service role.';

alter table public.game_reviews enable row level security;
revoke all on public.game_reviews from public, anon, authenticated;
grant select on public.game_reviews to service_role;

create index if not exists game_reviews_game_idx on public.game_reviews (game_id);

-- -----------------------------------------------------------------------------
-- Who may answer for a game: the caller held a place in it, and it has ended.
-- A null length is sixty minutes, as `lib/games/duration.ts` reads it.
-- -----------------------------------------------------------------------------

create or replace function public.game_review_allowed(p_player_id uuid, p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.bookings b
      join public.games g on g.id = b.game_id
     where b.game_id = p_game_id
       and b.player_id = p_player_id
       and b.status in ('reserved', 'confirmed')
       and g.status not in ('draft', 'cancelled')
       and g.starts_at + make_interval(mins => coalesce(g.duration_minutes, 60)) <= now()
  )
$$;

revoke execute on function public.game_review_allowed(uuid, uuid) from public, anon, authenticated;

create or replace function public.pending_game_review(p_window_days integer)
returns table (game_id uuid, venue text, starts_at timestamptz, duration_minutes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_player uuid := public.current_player_id();
begin
  if v_player is null then
    return;
  end if;

  return query
  with latest as (
    select g.id, g.venue, g.starts_at, g.duration_minutes,
           g.starts_at + make_interval(mins => coalesce(g.duration_minutes, 60)) as ends_at
      from public.bookings b
      join public.games g on g.id = b.game_id
     where b.player_id = v_player
       and b.status in ('reserved', 'confirmed')
       and g.status not in ('draft', 'cancelled')
       and g.starts_at + make_interval(mins => coalesce(g.duration_minutes, 60)) <= now()
     order by g.starts_at desc
     limit 1
  )
  select l.id, l.venue, l.starts_at, l.duration_minutes
    from latest l
   where l.ends_at > now() - make_interval(days => greatest(p_window_days, 0))
     and not exists (
       select 1 from public.game_reviews r where r.game_id = l.id and r.player_id = v_player
     );
end $$;

revoke execute on function public.pending_game_review(integer) from public, anon;
grant execute on function public.pending_game_review(integer) to authenticated;

comment on function public.pending_game_review(integer) is
  'The caller''s most recent finished game, if it ended within the window and they have '
  'not rated or closed the prompt for it (2026-12-01). Empty otherwise.';

create or replace function public.submit_game_review(
  p_game_id uuid,
  p_rating integer,
  p_comment text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player  uuid := public.current_player_id();
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  if v_player is null then
    raise exception 'INSUFFICIENT_PERMISSION';
  end if;
  if p_rating is null or p_rating not between 1 and 5
     or (v_comment is not null and char_length(v_comment) > 500) then
    raise exception 'REVIEW_INVALID';
  end if;
  if not public.game_review_allowed(v_player, p_game_id) then
    raise exception 'REVIEW_NOT_ALLOWED';
  end if;

  insert into public.game_reviews (game_id, player_id, rating, comment)
  values (p_game_id, v_player, p_rating, v_comment)
  on conflict (game_id, player_id) do update
     set rating = excluded.rating,
         comment = excluded.comment,
         updated_at = now();
  return true;
end $$;

revoke execute on function public.submit_game_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_game_review(uuid, integer, text) to authenticated;

comment on function public.submit_game_review(uuid, integer, text) is
  'Rates a game the caller held a place in, 1-5, with an optional comment of up to 500 '
  'characters (2026-12-01). A second answer replaces the first.';

create or replace function public.dismiss_game_review(p_game_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player uuid := public.current_player_id();
begin
  if v_player is null then
    raise exception 'INSUFFICIENT_PERMISSION';
  end if;
  if not public.game_review_allowed(v_player, p_game_id) then
    raise exception 'REVIEW_NOT_ALLOWED';
  end if;

  -- Never over a rating: closing a prompt that was answered changes nothing.
  insert into public.game_reviews (game_id, player_id)
  values (p_game_id, v_player)
  on conflict (game_id, player_id) do nothing;
  return true;
end $$;

revoke execute on function public.dismiss_game_review(uuid) from public, anon;
grant execute on function public.dismiss_game_review(uuid) to authenticated;

comment on function public.dismiss_game_review(uuid) is
  'Records that the caller closed the review prompt for a game without rating it, so they '
  'are not asked again (2026-12-01). Leaves an existing rating alone.';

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
    -- Created by THIS file.
    'gameReviews',             true
  )
$$;

-- -----------------------------------------------------------------------------
-- VERIFICATION — SHAPE ONLY.
-- -----------------------------------------------------------------------------

do $$
declare v_caps jsonb := public.app_capabilities();
begin
  if to_regclass('public.game_reviews') is null then
    raise exception 'game reviews: public.game_reviews is missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.game_reviews'::regclass) then
    raise exception 'game reviews: row level security is off';
  end if;
  if has_table_privilege('anon', 'public.game_reviews', 'select')
     or has_table_privilege('authenticated', 'public.game_reviews', 'select') then
    raise exception 'game reviews: a player can read the reviews table';
  end if;
  if not has_table_privilege('service_role', 'public.game_reviews', 'select') then
    raise exception 'game reviews: the admin''s service role cannot read the reviews';
  end if;
  if has_function_privilege('anon', 'public.submit_game_review(uuid, integer, text)', 'execute')
     or has_function_privilege('anon', 'public.dismiss_game_review(uuid)', 'execute')
     or has_function_privilege('anon', 'public.pending_game_review(integer)', 'execute') then
    raise exception 'game reviews: a signed-out visitor can call a review function';
  end if;
  if has_function_privilege('authenticated', 'public.game_review_allowed(uuid, uuid)', 'execute') then
    raise exception 'game reviews: game_review_allowed is callable through the API';
  end if;
  if (select count(*) from jsonb_object_keys(v_caps)) <> 39
     or not (v_caps ->> 'gameReviews')::boolean then
    raise exception 'round 42: app_capabilities is not 39 flags with gameReviews: %', v_caps;
  end if;
end $$;
