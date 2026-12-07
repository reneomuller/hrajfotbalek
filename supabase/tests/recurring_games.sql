-- =============================================================================
-- A WEEKLY GAME (round 43, 2026-12-07).
--
-- The owner: "check a box 'recurring game' ... This will then make the game
-- recurring, visible ahead by the pre-defined calendar view of the users."
--
-- Who may say, what a copy carries, how far ahead it reaches, that weeks gone
-- are skipped, that unticking anywhere stops the series — and that nothing
-- is scheduled past the players' eight-day view.
--
-- Run:  node supabase/tests/run.mjs recurring_games
-- =============================================================================
begin;

create temp table _results (
  seq serial primary key, label text, passed boolean, detail text
) on commit drop;

create function pg_temp.ok(cond boolean, label text, detail text default '')
returns void language plpgsql security definer as $$
begin
  insert into _results (label, passed, detail) values (label, coalesce(cond, false), detail);
end $$;

create function pg_temp.act_as(p_uid uuid)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.act_as_anon()
returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
end $$;

create function pg_temp.act_as_service()
returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims',
    json_build_object('role', 'service_role')::text, true);
end $$;

create function pg_temp.probe(sql text)
returns text language plpgsql as $$
declare n integer;
begin
  execute 'with _p as (' || sql || ') select count(_p::text) from _p' into n;
  return 'rows:' || n;
exception
  when insufficient_privilege then return 'denied';
  when others then
    if sqlstate = 'P0001' then return 'raise:' || sqlerrm; end if;
    return 'error:' || sqlstate;
end $$;

create function pg_temp.ok_probe(sql text, expected text, label text)
returns void language plpgsql as $$
declare r text;
begin
  r := pg_temp.probe(sql);
  perform pg_temp.ok(r = expected, label, r);
end $$;

create function pg_temp.series_count(p_series uuid)
returns integer language sql as $$
  select count(*)::integer from public.games where series_id = p_series
$$;

-- --- fixtures ----------------------------------------------------------------

insert into auth.users (id, email) values
  ('43010000-0000-0000-0000-000000000001', 'r43r-admin@test.invalid'),
  ('43010000-0000-0000-0000-000000000002', 'r43r-player@test.invalid');
insert into public.players (id, nickname, email, auth_user_id, is_admin) values
  ('4e430100-0000-0000-0000-000000000001', 'R43RAdmin', 'r43r-admin@test.invalid', '43010000-0000-0000-0000-000000000001', true),
  ('4e430100-0000-0000-0000-000000000002', 'R43RPlayer', 'r43r-player@test.invalid', '43010000-0000-0000-0000-000000000002', false);
insert into public.venues (id, name) values
  ('7e430100-0000-0000-0000-0000000000a1', 'R43R Ground');

-- The template: twelve hours from now (so next week's copy is 7.5 days out —
-- in the eight-day view — and the one after is not), 90 minutes, indoor, 6v6,
-- with notes and an organizer — every field a copy is expected to carry.
insert into public.games (id, venue, venue_id, starts_at, capacity, price_czk, status,
                          duration_minutes, format, surface, notes, indoor, language,
                          allowed_skill_levels, subs_per_team, pitch_name, guest_count) values
  ('94430100-0000-0000-0000-0000000000a1', 'R43R Ground', '7e430100-0000-0000-0000-0000000000a1',
   now() + interval '12 hours',
   12, 180, 'published', 90, '6v6', 'turf', 'bring both colours', true, 'en-cs',
   array['beginner', 'intermediate']::public.skill_level[], 2, 'Pitch 2', 2);
insert into public.game_organizer_contacts (game_id, organizer_name, organizer_phone, organizer_telegram, organizer_player_id) values
  ('94430100-0000-0000-0000-0000000000a1', 'R43RAdmin', '+420777000111', 'r43radmin', '4e430100-0000-0000-0000-000000000001');

-- A one-off, far ahead, that must never gain a series.
insert into public.games (id, venue, venue_id, starts_at, capacity, price_czk, status, duration_minutes) values
  ('94430100-0000-0000-0000-0000000000b1', 'R43R Ground', '7e430100-0000-0000-0000-0000000000a1',
   now() + interval '20 days', 12, 180, 'published', 90);

-- =============================================================================
-- WHO MAY SAY
-- =============================================================================

select pg_temp.act_as_anon();
select pg_temp.ok_probe(
  $q$select public.set_game_recurring('94430100-0000-0000-0000-0000000000a1'::uuid, true)$q$,
  'denied', 'a signed-out visitor cannot make a game weekly');
select pg_temp.ok_probe(
  $q$select public.extend_recurring_games()$q$,
  'denied', 'nor run the extension');
reset role;

select pg_temp.act_as('43010000-0000-0000-0000-000000000002');
select pg_temp.ok_probe(
  $q$select public.set_game_recurring('94430100-0000-0000-0000-0000000000a1'::uuid, true)$q$,
  'raise:INSUFFICIENT_PERMISSION', 'a player cannot');
select pg_temp.ok_probe(
  $q$select public.extend_recurring_series('94430100-0000-0000-0000-0000000000a1'::uuid)$q$,
  'denied', 'the internal extender is not callable through the API');
reset role;

select pg_temp.act_as('43010000-0000-0000-0000-000000000001');
select pg_temp.ok_probe(
  $q$select public.set_game_recurring('00000000-0000-0000-0000-000000000000'::uuid, true)$q$,
  'raise:GAME_NOT_FOUND', 'an admin, on a game that does not exist');
reset role;

-- =============================================================================
-- TICKING IT: THE COPY IN VIEW APPEARS AT ONCE, AND ONLY THAT ONE
-- =============================================================================

select pg_temp.act_as('43010000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_recurring('94430100-0000-0000-0000-0000000000a1', true) = 1,
  'ticking Weekly on a game twelve hours out creates exactly one copy: next week is within eight days, the week after is not');
reset role;

select pg_temp.ok(
  (select series_id = id and recurring from public.games where id = '94430100-0000-0000-0000-0000000000a1'),
  'the first game is its own series');
select pg_temp.ok(
  pg_temp.series_count('94430100-0000-0000-0000-0000000000a1') = 2,
  'the series holds two games');

-- The copy, field by field.
select pg_temp.ok(
  exists (
    select 1
      from public.games c
      join public.games t on t.id = '94430100-0000-0000-0000-0000000000a1'
     where c.series_id = t.id and c.id <> t.id
       and c.recurring
       and c.status = 'published'
       and c.starts_at = public.next_weekly_kickoff(t.starts_at)
       and (c.starts_at at time zone 'Europe/Prague')::time = (t.starts_at at time zone 'Europe/Prague')::time
       and c.venue_id = t.venue_id and c.venue = t.venue
       and c.capacity = t.capacity and c.price_czk = t.price_czk
       and c.duration_minutes = t.duration_minutes
       and c.format = t.format and c.surface = t.surface and c.notes = t.notes
       and c.indoor = t.indoor and c.language = t.language
       and c.allowed_skill_levels = t.allowed_skill_levels and c.subs_per_team = t.subs_per_team
       and c.pitch_name = t.pitch_name
       and c.guest_count = 0
       and c.game_number > t.game_number),
  'the copy is a week later at the same Prague time, published, and carries every field but the house guests');

select pg_temp.ok(
  exists (
    select 1
      from public.game_organizer_contacts c
      join public.games g on g.id = c.game_id
     where g.series_id = '94430100-0000-0000-0000-0000000000a1' and g.id <> g.series_id
       and c.organizer_name = 'R43RAdmin' and c.organizer_phone = '+420777000111'
       and c.organizer_telegram = 'r43radmin'
       and c.organizer_player_id = '4e430100-0000-0000-0000-000000000001'),
  'the organizer — name, phone, handle and the linked player — comes with the copy');

select pg_temp.ok(
  (select count(*) from public.events e
     join public.games g on g.id = e.game_id
    where g.series_id = '94430100-0000-0000-0000-0000000000a1' and g.id <> g.series_id
      and e.event_type = 'game_published'
      and e.metadata ->> 'rail' = 'recurring'
      and e.metadata ->> 'copied_from' = '94430100-0000-0000-0000-0000000000a1') = 1,
  'the copy is published with a game_published event on the recurring rail');

-- A copy is readable like any published game.
select pg_temp.act_as_anon();
select pg_temp.ok_probe(
  $q$select id from public.games where series_id = '94430100-0000-0000-0000-0000000000a1'::uuid$q$,
  'rows:2', 'a signed-out visitor reads both games of the series');
reset role;

-- =============================================================================
-- IDEMPOTENT: RUNNING THE EXTENDER AGAIN CREATES NOTHING NEW
-- =============================================================================

select pg_temp.act_as_service();
select pg_temp.ok(
  public.extend_recurring_games() = 0,
  'the cron, run again at once, creates nothing: the next week is already there and the one after is out of view');
reset role;
select pg_temp.ok(
  pg_temp.series_count('94430100-0000-0000-0000-0000000000a1') = 2,
  'still two games');

-- =============================================================================
-- THE HORIZON MOVES, THE SERIES FOLLOWS — AND WEEKS GONE ARE SKIPPED
-- =============================================================================

-- Pull the whole series eight days into the past: the latest game is now a
-- day ago. The next occurrence is six days ahead — in view — and the one
-- after it is not; and NO game is created for the weeks that have passed.
update public.games
   set starts_at = starts_at - interval '8 days'
 where series_id = '94430100-0000-0000-0000-0000000000a1';

select pg_temp.act_as_service();
select pg_temp.ok(
  public.extend_recurring_games() = 1,
  'once the latest game is in the past, exactly one future copy is created');
reset role;
select pg_temp.ok(
  (select count(*) from public.games
    where series_id = '94430100-0000-0000-0000-0000000000a1' and starts_at > now()) = 1
  and (select count(*) from public.games
    where series_id = '94430100-0000-0000-0000-0000000000a1' and starts_at < now()) = 2,
  'the new copy is in the future and the two past games stay as they were');

-- A series abandoned for a month resumes next week, never back-fills.
update public.games
   set starts_at = starts_at - interval '35 days'
 where series_id = '94430100-0000-0000-0000-0000000000a1';
select pg_temp.act_as_service();
select pg_temp.ok(
  public.extend_recurring_games() = 1,
  'a series whose last game was five weeks ago gets ONE copy, in the coming week');
reset role;
select pg_temp.ok(
  (select count(*) from public.games
    where series_id = '94430100-0000-0000-0000-0000000000a1'
      and starts_at between now() and now() + make_interval(days => public.recurring_horizon_days())) = 1
  and not exists (select 1 from public.games
    where series_id = '94430100-0000-0000-0000-0000000000a1'
      and starts_at between now() - interval '28 days' and now()),
  'the copy lands within the horizon and no game was created for the weeks that passed');

-- =============================================================================
-- A CANCELLED WEEK DOES NOT END THE SERIES
-- =============================================================================

update public.games set status = 'cancelled'
 where series_id = '94430100-0000-0000-0000-0000000000a1' and starts_at > now();
update public.games set starts_at = starts_at - interval '8 days'
 where series_id = '94430100-0000-0000-0000-0000000000a1';
select pg_temp.act_as_service();
select pg_temp.ok(
  public.extend_recurring_games() = 1,
  'the week after a cancelled game is still created');
reset role;
select pg_temp.ok(
  (select status from public.games
    where series_id = '94430100-0000-0000-0000-0000000000a1' and starts_at > now()) = 'published',
  'and it is published, not cancelled like its template');

-- =============================================================================
-- UNTICKING, ON ANY GAME OF THE SERIES, STOPS IT
-- =============================================================================

select pg_temp.act_as('43010000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_recurring(
    (select id from public.games where series_id = '94430100-0000-0000-0000-0000000000a1'
      order by starts_at limit 1), false) = 0,
  'unticking Weekly on the OLDEST game answers zero copies');
reset role;
select pg_temp.ok(
  not exists (select 1 from public.games where series_id = '94430100-0000-0000-0000-0000000000a1' and recurring),
  'every game of the series now reads not recurring');
select pg_temp.ok(
  (select count(*) from public.games where series_id = '94430100-0000-0000-0000-0000000000a1') > 0,
  'the games already created stay');

update public.games set starts_at = starts_at - interval '8 days'
 where series_id = '94430100-0000-0000-0000-0000000000a1';
select pg_temp.act_as_service();
select pg_temp.ok(
  public.extend_recurring_games() = 0,
  'and the cron creates nothing more for it');
reset role;

-- Re-ticking on a COPY continues the same series rather than starting another.
select pg_temp.act_as('43010000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_recurring(
    (select id from public.games where series_id = '94430100-0000-0000-0000-0000000000a1'
      order by starts_at desc limit 1), true) = 1,
  'ticking Weekly again on the latest copy resumes the series with one new copy');
reset role;
select pg_temp.ok(
  (select count(distinct series_id) from public.games
    where series_id = '94430100-0000-0000-0000-0000000000a1'
       or id in (select id from public.games where recurring and venue_id = '7e430100-0000-0000-0000-0000000000a1')) = 1,
  'under the same series id');

-- =============================================================================
-- A ONE-OFF SAVED UNTICKED NEVER GAINS A SERIES
-- =============================================================================

select pg_temp.act_as('43010000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_recurring('94430100-0000-0000-0000-0000000000b1', false) = 0,
  'Weekly off on a one-off is a no-op');
reset role;
select pg_temp.ok(
  (select series_id is null and not recurring from public.games where id = '94430100-0000-0000-0000-0000000000b1'),
  'and it has no series id');

-- A game far beyond the horizon, ticked: nothing is created yet.
select pg_temp.act_as('43010000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_recurring('94430100-0000-0000-0000-0000000000b1', true) = 0,
  'ticking Weekly on a game twenty days out creates nothing until it comes into view');
reset role;
select pg_temp.ok(
  (select series_id = id and recurring from public.games where id = '94430100-0000-0000-0000-0000000000b1'),
  'but it is a series now, waiting');

-- =============================================================================
-- POLICY AND THE FLAG
-- =============================================================================

select pg_temp.ok(public.recurring_horizon_days() = 8,
  'the horizon is eight days — policy.schedule.visibleDays');
select pg_temp.ok(
  (public.next_weekly_kickoff('2026-03-25 19:00:00 Europe/Prague'::timestamptz) at time zone 'Europe/Prague')::time = '19:00',
  'a week later across the spring clock change is still 19:00 Prague');
select pg_temp.ok(
  (public.app_capabilities() ->> 'recurringGames')::boolean,
  'app_capabilities reports recurringGames');

select seq, label, case when passed then 'PASS' else 'FAIL' end as result, detail
from _results order by seq;

select count(*) as total,
       count(*) filter (where passed) as passed,
       count(*) filter (where not passed) as failed,
       case when count(*) filter (where not passed) = 0
            then 'ALL PASS' else 'HAS FAILURES' end as summary
from _results;

rollback;
