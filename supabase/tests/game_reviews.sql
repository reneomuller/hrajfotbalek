-- =============================================================================
-- HOW WAS THE GAME? (2026-12-01).
--
-- The owner: "after a game users that joined the game can rate it from 1-10
-- and write a short feedback" — on five stars since the same day ("change the
-- stars from 1-10 to 1-5") — a prompt they can answer or close. A player is
-- asked about their LATEST finished game only, inside the window; one answer
-- each, rating or closing; and nobody but the admin's service role reads them.
--
-- Run:  node supabase/tests/run.mjs game_reviews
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

-- --- fixtures ----------------------------------------------------------------
--   played   — held a place in the game that ended an hour ago
--   stranger — booked nothing
--   leaver   — cancelled their place in that game
--   twice    — played yesterday AND three days ago
--   longago  — last played ten days ago

insert into auth.users (id, email) values
  ('42500000-0000-0000-0000-000000000001', 'rv-played@test.invalid'),
  ('42500000-0000-0000-0000-000000000002', 'rv-stranger@test.invalid'),
  ('42500000-0000-0000-0000-000000000003', 'rv-leaver@test.invalid'),
  ('42500000-0000-0000-0000-000000000004', 'rv-twice@test.invalid'),
  ('42500000-0000-0000-0000-000000000005', 'rv-longago@test.invalid');
insert into public.players (id, nickname, email, auth_user_id) values
  ('4e500000-0000-0000-0000-000000000001', 'RVPlayed', 'rv-played@test.invalid', '42500000-0000-0000-0000-000000000001'),
  ('4e500000-0000-0000-0000-000000000002', 'RVStranger', 'rv-stranger@test.invalid', '42500000-0000-0000-0000-000000000002'),
  ('4e500000-0000-0000-0000-000000000003', 'RVLeaver', 'rv-leaver@test.invalid', '42500000-0000-0000-0000-000000000003'),
  ('4e500000-0000-0000-0000-000000000004', 'RVTwice', 'rv-twice@test.invalid', '42500000-0000-0000-0000-000000000004'),
  ('4e500000-0000-0000-0000-000000000005', 'RVLongago', 'rv-longago@test.invalid', '42500000-0000-0000-0000-000000000005');

insert into public.games (id, venue, starts_at, capacity, price_czk, status, duration_minutes) values
  -- ended an hour ago; the sweep has not reached it yet
  ('94250000-0000-0000-0000-0000000000a1', 'RV Ended', now() - interval '150 minutes', 14, 180, 'published', 90),
  -- still ahead
  ('94250000-0000-0000-0000-0000000000a2', 'RV Ahead', now() + interval '2 days', 14, 180, 'published', 90),
  -- played yesterday, and three days ago
  ('94250000-0000-0000-0000-0000000000a3', 'RV Yesterday', now() - interval '1 day', 14, 180, 'played', 90),
  ('94250000-0000-0000-0000-0000000000a4', 'RV Three days', now() - interval '3 days', 14, 180, 'played', 90),
  -- ten days ago
  ('94250000-0000-0000-0000-0000000000a5', 'RV Long ago', now() - interval '10 days', 14, 180, 'settled', 90);

insert into public.bookings (game_id, player_id, status, payment_method, price_czk) values
  ('94250000-0000-0000-0000-0000000000a1', '4e500000-0000-0000-0000-000000000001', 'confirmed', 'cash', 180),
  ('94250000-0000-0000-0000-0000000000a2', '4e500000-0000-0000-0000-000000000001', 'confirmed', 'cash', 180),
  ('94250000-0000-0000-0000-0000000000a1', '4e500000-0000-0000-0000-000000000003', 'cancelled', 'cash', 180),
  ('94250000-0000-0000-0000-0000000000a3', '4e500000-0000-0000-0000-000000000004', 'confirmed', 'cash', 180),
  ('94250000-0000-0000-0000-0000000000a4', '4e500000-0000-0000-0000-000000000004', 'confirmed', 'cash', 180),
  ('94250000-0000-0000-0000-0000000000a5', '4e500000-0000-0000-0000-000000000005', 'confirmed', 'cash', 180);

-- =============================================================================
-- NOBODY SIGNED OUT, AND NOBODY READS THE TABLE
-- =============================================================================

select pg_temp.act_as_anon();
select pg_temp.ok_probe($q$select * from public.pending_game_review(7)$q$, 'denied',
  'a signed-out visitor is asked nothing');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a1'::uuid, 4)$q$,
  'denied', 'and cannot rate');
select pg_temp.ok_probe(
  $q$select public.dismiss_game_review('94250000-0000-0000-0000-0000000000a1'::uuid)$q$,
  'denied', 'or close a prompt');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000001');
select pg_temp.ok_probe($q$select * from public.game_reviews$q$, 'denied',
  'a player cannot read the reviews table');
select pg_temp.ok_probe(
  $q$select public.game_review_allowed('4e500000-0000-0000-0000-000000000001'::uuid, '94250000-0000-0000-0000-0000000000a1'::uuid)$q$,
  'denied', 'nor call the internal eligibility check');
reset role;

-- =============================================================================
-- WHO IS ASKED
-- =============================================================================

select pg_temp.act_as('42500000-0000-0000-0000-000000000001');
select pg_temp.ok(
  (select game_id from public.pending_game_review(7)) = '94250000-0000-0000-0000-0000000000a1',
  'a player who held a place is asked about the game that just ended, not the one ahead');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000002');
select pg_temp.ok_probe($q$select * from public.pending_game_review(7)$q$, 'rows:0',
  'a player who booked nothing is asked nothing');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000003');
select pg_temp.ok_probe($q$select * from public.pending_game_review(7)$q$, 'rows:0',
  'nor is one who cancelled their place');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000004');
select pg_temp.ok(
  (select game_id from public.pending_game_review(7)) = '94250000-0000-0000-0000-0000000000a3',
  'a player back from two games is asked about the later one');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000005');
select pg_temp.ok_probe($q$select * from public.pending_game_review(7)$q$, 'rows:0',
  'a game that ended ten days ago is outside a seven-day window');
select pg_temp.ok_probe($q$select * from public.pending_game_review(14)$q$, 'rows:1',
  'and inside a fourteen-day one');
reset role;

-- =============================================================================
-- WHO MAY ANSWER, AND WHAT
-- =============================================================================

select pg_temp.act_as('42500000-0000-0000-0000-000000000002');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a1'::uuid, 4)$q$,
  'raise:REVIEW_NOT_ALLOWED', 'a player who was not in the game cannot rate it');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000003');
select pg_temp.ok_probe(
  $q$select public.dismiss_game_review('94250000-0000-0000-0000-0000000000a1'::uuid)$q$,
  'raise:REVIEW_NOT_ALLOWED', 'nor can one who cancelled');
reset role;

select pg_temp.act_as('42500000-0000-0000-0000-000000000001');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a2'::uuid, 4)$q$,
  'raise:REVIEW_NOT_ALLOWED', 'a game still ahead cannot be rated');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a1'::uuid, 0)$q$,
  'raise:REVIEW_INVALID', 'zero is not a rating');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a1'::uuid, 6)$q$,
  'raise:REVIEW_INVALID', 'nor is six — five stars is the top');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a1'::uuid, 4, repeat('x', 501))$q$,
  'raise:REVIEW_INVALID', 'a comment over 500 characters is refused');
select pg_temp.ok_probe(
  $q$select public.submit_game_review('94250000-0000-0000-0000-0000000000a1'::uuid, 4, '  Great game, more like this  ')$q$,
  'rows:1', 'a player rates the game they played, with a comment');
reset role;

select pg_temp.ok(
  (select rating = 4 and comment = 'Great game, more like this'
     from public.game_reviews
    where game_id = '94250000-0000-0000-0000-0000000000a1'
      and player_id = '4e500000-0000-0000-0000-000000000001'),
  'stored as rated, the comment trimmed');

select pg_temp.act_as('42500000-0000-0000-0000-000000000001');
select pg_temp.ok_probe($q$select * from public.pending_game_review(7)$q$, 'rows:0',
  'and is not asked again');
select public.dismiss_game_review('94250000-0000-0000-0000-0000000000a1');
reset role;

select pg_temp.ok(
  (select rating = 4 from public.game_reviews
    where game_id = '94250000-0000-0000-0000-0000000000a1'
      and player_id = '4e500000-0000-0000-0000-000000000001'),
  'closing an answered prompt leaves the rating alone');

select pg_temp.act_as('42500000-0000-0000-0000-000000000001');
select public.submit_game_review('94250000-0000-0000-0000-0000000000a1', 5, '   ');
reset role;

select pg_temp.ok(
  (select rating = 5 and comment is null from public.game_reviews
    where game_id = '94250000-0000-0000-0000-0000000000a1'
      and player_id = '4e500000-0000-0000-0000-000000000001'),
  'a second answer replaces the first, and a blank comment is no comment');

-- =============================================================================
-- CLOSING WITHOUT RATING
-- =============================================================================

select pg_temp.act_as('42500000-0000-0000-0000-000000000004');
select pg_temp.ok_probe(
  $q$select public.dismiss_game_review('94250000-0000-0000-0000-0000000000a3'::uuid)$q$,
  'rows:1', 'a player closes the prompt without rating');
select pg_temp.ok_probe($q$select * from public.pending_game_review(7)$q$, 'rows:0',
  'and is asked nothing more — not even about the earlier game');
reset role;

select pg_temp.ok(
  (select rating is null and comment is null from public.game_reviews
    where game_id = '94250000-0000-0000-0000-0000000000a3'
      and player_id = '4e500000-0000-0000-0000-000000000004'),
  'closed is recorded as no rating');

select pg_temp.ok(
  (public.app_capabilities() ->> 'gameReviews')::boolean,
  'app_capabilities reports gameReviews');

select seq, label, case when passed then 'PASS' else 'FAIL' end as result, detail
from _results order by seq;

select count(*) as total,
       count(*) filter (where passed) as passed,
       count(*) filter (where not passed) as failed,
       case when count(*) filter (where not passed) = 0
            then 'ALL PASS' else 'HAS FAILURES' end as summary
from _results;

rollback;
