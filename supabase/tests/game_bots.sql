-- =============================================================================
-- BOTS, BY HAND (round 43, 2026-12-07).
--
-- The owner: "a '+' and a '-' which will add fictional players- bots, into the
-- game with + and remove them by random with - ... there should only be bots
-- up until 3 spots are remaining ... clickable accounts with beginner stats
-- ... leave no trace on the platform".
--
-- Who may set them, the three-spot clamp, a real booking pushing a bot out, a
-- house guest doing the same, the whistle sweeping them all, what the public
-- roster and the profile say — and what the admin's own numbers never count.
--
-- Run:  node supabase/tests/run.mjs game_bots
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

create function pg_temp.bots(p_game uuid)
returns integer language sql security definer as $$
  select count(*)::integer from public.game_bots where game_id = p_game
$$;

create function pg_temp.roster(p_game uuid)
returns integer language sql security definer as $$
  select count(*)::integer from public.game_roster_public where game_id = p_game
$$;

-- --- fixtures ----------------------------------------------------------------

insert into auth.users (id, email) values
  ('43020000-0000-0000-0000-000000000001', 'r43b-admin@test.invalid'),
  ('43020000-0000-0000-0000-000000000002', 'r43b-player@test.invalid'),
  ('43020000-0000-0000-0000-000000000003', 'r43b-other@test.invalid');
insert into public.players (id, nickname, email, auth_user_id, is_admin, country) values
  ('4e430200-0000-0000-0000-000000000001', 'R43BAdmin', 'r43b-admin@test.invalid', '43020000-0000-0000-0000-000000000001', true, 'CZ'),
  ('4e430200-0000-0000-0000-000000000002', 'R43BPlayer', 'r43b-player@test.invalid', '43020000-0000-0000-0000-000000000002', false, 'CZ'),
  ('4e430200-0000-0000-0000-000000000003', 'R43BOther', 'r43b-other@test.invalid', '43020000-0000-0000-0000-000000000003', false, null);

-- A ten-seat game: room for seven bots before the last three spots.
insert into public.games (id, venue, starts_at, capacity, price_czk, status, duration_minutes) values
  ('94430200-0000-0000-0000-0000000000a1', 'R43B Hall', now() + interval '3 days', 10, 180, 'published', 90),
  ('94430200-0000-0000-0000-0000000000a2', 'R43B Hall', now() + interval '3 days', 10, 180, 'published', 90);

-- =============================================================================
-- WHO MAY SAY
-- =============================================================================

select pg_temp.act_as_anon();
select pg_temp.ok_probe(
  $q$select public.set_game_bots('94430200-0000-0000-0000-0000000000a1'::uuid, 2)$q$,
  'denied', 'a signed-out visitor cannot set bots');
select pg_temp.ok_probe(
  $q$select * from public.game_bots$q$,
  'denied', 'nor read the bots table');
reset role;

select pg_temp.act_as('43020000-0000-0000-0000-000000000002');
select pg_temp.ok_probe(
  $q$select public.set_game_bots('94430200-0000-0000-0000-0000000000a1'::uuid, 2)$q$,
  'raise:INSUFFICIENT_PERMISSION', 'a player cannot set bots');
select pg_temp.ok_probe(
  $q$select * from public.game_bots$q$,
  'denied', 'nor read the bots table');
select pg_temp.ok_probe(
  $q$select public.trim_game_bots('94430200-0000-0000-0000-0000000000a1'::uuid)$q$,
  'denied', 'the trim is not callable through the API');
reset role;

select pg_temp.act_as('43020000-0000-0000-0000-000000000001');
select pg_temp.ok_probe(
  $q$select public.set_game_bots('00000000-0000-0000-0000-000000000000'::uuid, 2)$q$,
  'raise:GAME_NOT_FOUND', 'an admin, on a game that does not exist');
select pg_temp.ok_probe(
  $q$select public.set_game_bots('94430200-0000-0000-0000-0000000000a1'::uuid, -1)$q$,
  'raise:INVALID_BOT_COUNT', 'a negative count is refused');
select pg_temp.ok_probe(
  $q$select public.set_game_bots('94430200-0000-0000-0000-0000000000a1'::uuid, 21)$q$,
  'raise:INVALID_BOT_COUNT', 'as is more than twenty');
reset role;

-- =============================================================================
-- ADDING: CLAMPED TO LEAVE THE LAST THREE SPOTS
-- =============================================================================

select pg_temp.act_as('43020000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_bots('94430200-0000-0000-0000-0000000000a1', 4) = 4,
  'an admin places four bots on an empty ten-seat game');
select pg_temp.ok(
  public.set_game_bots('94430200-0000-0000-0000-0000000000a1', 20) = 7,
  'asking for twenty on a ten-seat game gives seven: the last three spots are never bots');
reset role;
select pg_temp.ok(pg_temp.bots('94430200-0000-0000-0000-0000000000a1') = 7, 'seven rows');

-- Each bot is its own person: unique, in the players'' nickname format, with
-- beginner facts.
select pg_temp.ok(
  (select count(distinct lower(nickname)) from public.game_bots
    where game_id = '94430200-0000-0000-0000-0000000000a1') = 7,
  'seven distinct nicknames');
select pg_temp.ok(
  not exists (select 1 from public.game_bots b
               where b.game_id = '94430200-0000-0000-0000-0000000000a1'
                 and b.nickname !~ '^[A-Za-z0-9 _-]{1,20}$'),
  'every nickname is in the players'' own format');
select pg_temp.ok(
  not exists (select 1 from public.game_bots b join public.players p on lower(p.nickname) = lower(b.nickname)),
  'no bot shares a nickname with a player');
select pg_temp.ok(
  not exists (select 1 from public.game_bots b
               where b.game_id = '94430200-0000-0000-0000-0000000000a1'
                 and not (b.games_played between 1 and 3 and b.hours between 1.5 and 4.5
                          and b.hours = b.games_played * 1.5
                          and b.country ~ '^[A-Z]{2}$'
                          and cardinality(b.positions) between 1 and 2)),
  'every bot has one to three games, the matching hours, a country and a position or two');

-- No trace where accounts are counted.
select pg_temp.ok(
  (select count(*) from public.players where nickname like 'R43B%') = 3,
  'no players row was created');
select pg_temp.ok(
  (select count(*) from public.bookings where game_id = '94430200-0000-0000-0000-0000000000a1') = 0,
  'no booking either');

-- The event.
select pg_temp.ok(
  (select count(*) from public.events
    where game_id = '94430200-0000-0000-0000-0000000000a1' and event_type = 'game_bots_changed'
      and metadata ->> 'reason' = 'admin') = 2,
  'two game_bots_changed events, one per change');

-- =============================================================================
-- WHAT THE PUBLIC SEES, AND WHAT THE DATABASE COUNTS
-- =============================================================================

select pg_temp.act_as_anon();
select pg_temp.ok(
  pg_temp.roster('94430200-0000-0000-0000-0000000000a1') = 7,
  'a signed-out visitor sees seven on the roster');
select pg_temp.ok_probe(
  $q$select 1 from public.game_roster_public
      where game_id = '94430200-0000-0000-0000-0000000000a1'::uuid
        and is_guest = false and nickname is not null and photo_path is null
        and games_played between 1 and 3 and guest_of is null and guest_index is null$q$,
  'rows:7', 'each as a named, non-guest seat with no photo and a games-played count');
reset role;

select pg_temp.act_as_service();
select pg_temp.ok(
  public.game_seats_taken('94430200-0000-0000-0000-0000000000a1') = 0,
  'game_seats_taken counts REAL seats: zero');
select pg_temp.ok(
  (select seats_taken from public.game_seats_taken_many(array['94430200-0000-0000-0000-0000000000a1'::uuid])) = 0,
  'and so does the admin''s batch counter');
reset role;
select pg_temp.ok(
  (select status from public.games where id = '94430200-0000-0000-0000-0000000000a1') = 'published',
  'the game is not full');

-- The profile answers to a bot''s nickname. The bot's facts are copied out
-- first: a signed-out visitor cannot read the table, only ask the profile.
create temp table _one on commit drop as
  select nickname, games_played, hours, country, players_met
    from public.game_bots where game_id = '94430200-0000-0000-0000-0000000000a1'
   order by nickname limit 1;
grant select on _one to anon;
select pg_temp.act_as_anon();
select pg_temp.ok(
  (select (public.public_player_profile(b.nickname)).skill_level = 'beginner'
      and (public.public_player_profile(b.nickname)).games_played = b.games_played
      and (public.public_player_profile(b.nickname)).hours = b.hours
      and (public.public_player_profile(b.nickname)).country = b.country
      and (public.public_player_profile(b.nickname)).players_met = b.players_met
      and (public.public_player_profile(b.nickname)).photo_path is null
      and (public.public_player_profile(b.nickname)).nickname = b.nickname
     from _one b),
  'a signed-out visitor opens a bot''s profile: beginner, its games, hours, country and players met');
select pg_temp.ok(
  (public.public_player_profile('R43BPlayer')).nickname = 'R43BPlayer',
  'a real player''s profile still answers first');
reset role;

-- =============================================================================
-- A REAL BOOKING PUSHES A BOT OUT, AT ONCE
-- =============================================================================

-- Seven bots on ten seats: three free. A party of one plus one guest takes
-- two — so two bots go, leaving five bots, two real seats and three free.
select pg_temp.act_as('43020000-0000-0000-0000-000000000002');
select public.create_booking('94430200-0000-0000-0000-0000000000a1', 'qr', null, null, 1, false);
reset role;
select pg_temp.ok(
  pg_temp.bots('94430200-0000-0000-0000-0000000000a1') = 5,
  'a booking of two seats removes two bots');
select pg_temp.ok(
  pg_temp.roster('94430200-0000-0000-0000-0000000000a1') = 7,
  'the roster still shows seven: two real seats and five bots');
select pg_temp.ok(
  exists (select 1 from public.events
           where game_id = '94430200-0000-0000-0000-0000000000a1' and event_type = 'game_bots_changed'
             and metadata ->> 'reason' = 'trim' and (metadata ->> 'from')::integer = 7
             and (metadata ->> 'to')::integer = 5),
  'the trim is logged, 7 to 5');

-- A house guest does the same.
select pg_temp.act_as('43020000-0000-0000-0000-000000000001');
select public.set_game_guests('94430200-0000-0000-0000-0000000000a1', 1);
reset role;
select pg_temp.ok(
  pg_temp.bots('94430200-0000-0000-0000-0000000000a1') = 4,
  'a house guest removes one more bot');

-- Lowering the capacity does too.
select pg_temp.act_as('43020000-0000-0000-0000-000000000001');
select public.set_game_capacity('94430200-0000-0000-0000-0000000000a1', 8);
reset role;
select pg_temp.ok(
  pg_temp.bots('94430200-0000-0000-0000-0000000000a1') = 2,
  'eight seats, three real, three free: two bots remain');

-- A cancellation frees seats and brings nothing back: bots are placed by hand.
select pg_temp.act_as('43020000-0000-0000-0000-000000000002');
select public.cancel_booking((select id from public.bookings
  where game_id = '94430200-0000-0000-0000-0000000000a1' and player_id = '4e430200-0000-0000-0000-000000000002'));
reset role;
select pg_temp.ok(
  pg_temp.bots('94430200-0000-0000-0000-0000000000a1') = 2,
  'a cancelled booking does not re-add bots');

-- =============================================================================
-- REMOVING, AT RANDOM; THE OTHER GAME UNTOUCHED
-- =============================================================================

select pg_temp.act_as('43020000-0000-0000-0000-000000000001');
select pg_temp.ok(
  public.set_game_bots('94430200-0000-0000-0000-0000000000a2', 3) = 3,
  'three bots on the second game');
select pg_temp.ok(
  public.set_game_bots('94430200-0000-0000-0000-0000000000a1', 1) = 1,
  'the first game is set down to one');
select pg_temp.ok(
  public.set_game_bots('94430200-0000-0000-0000-0000000000a1', 0) = 0,
  'and then to none');
reset role;
select pg_temp.ok(
  pg_temp.bots('94430200-0000-0000-0000-0000000000a1') = 0
  and pg_temp.bots('94430200-0000-0000-0000-0000000000a2') = 3,
  'removal is per game');

-- =============================================================================
-- THE WHISTLE: NO TRACE
-- =============================================================================

-- Remember one name before the whistle, to ask for it after.
create temp table _gone on commit drop as
  select nickname from public.game_bots where game_id = '94430200-0000-0000-0000-0000000000a2' limit 1;
grant select on _gone to anon;

update public.games set starts_at = now() - interval '2 hours'
 where id = '94430200-0000-0000-0000-0000000000a2';
select pg_temp.act_as_service();
select public.advance_played_games(0);
reset role;
select pg_temp.ok(
  (select status from public.games where id = '94430200-0000-0000-0000-0000000000a2') in ('played', 'settled'),
  'the sweep marks the game played (and, with nothing owed, settles it in the same run)');
select pg_temp.ok(
  pg_temp.bots('94430200-0000-0000-0000-0000000000a2') = 0,
  'and every bot is gone with it');
select pg_temp.act_as_anon();
select pg_temp.ok(
  pg_temp.roster('94430200-0000-0000-0000-0000000000a2') = 0,
  'the played game''s roster shows nobody who was never there');
select pg_temp.ok(
  (select count(*) from _gone) = 1
  and public.public_player_profile((select nickname from _gone)) is null,
  'and no profile answers to a name that left');
reset role;

select pg_temp.act_as('43020000-0000-0000-0000-000000000001');
select pg_temp.ok_probe(
  $q$select public.set_game_bots('94430200-0000-0000-0000-0000000000a2'::uuid, 1)$q$,
  'raise:GAME_NOT_BOOKABLE', 'a played game takes no bot');
reset role;

-- =============================================================================
-- POLICY AND THE FLAG
-- =============================================================================

select pg_temp.ok(public.bot_min_free_seats() = 3, 'the last three spots — policy.bots.minFreeSeats');
select pg_temp.ok(
  (public.app_capabilities() ->> 'gameBots')::boolean,
  'app_capabilities reports gameBots');
select pg_temp.ok(
  exists (select 1 from pg_constraint c
           where c.conrelid = 'public.events'::regclass and c.conname = 'events_event_type_catalog'
             and pg_get_constraintdef(c.oid) like '%game_bots_changed%'),
  'the event catalog carries game_bots_changed');

select seq, label, case when passed then 'PASS' else 'FAIL' end as result, detail
from _results order by seq;

select count(*) as total,
       count(*) filter (where passed) as passed,
       count(*) filter (where not passed) as failed,
       case when count(*) filter (where not passed) = 0
            then 'ALL PASS' else 'HAS FAILURES' end as summary
from _results;

rollback;
