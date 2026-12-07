/**
 * Versioned policy windows.
 *
 * These are configuration *values*, never branches: a v2 policy is a bump to
 * this file plus a new `policy_version` stamp, not a code change. Nothing in
 * the app may hardcode one of these windows inline — email copy, cron sweeps
 * and UI affordances all read from here.
 *
 * The stamp written onto `events.policy_version` must match `POLICY_VERSION`.
 */
export const POLICY_VERSION = "v3" as const;

export const policy = {
  version: POLICY_VERSION,

  /**
   * POLICY v3 (migration `20260823110000`) MOVES THE REFUND CUTOFF TO EIGHT
   * HOURS and makes it readable — see `refundCutoffHoursBeforeStart` below and
   * `lib/policy/refundCutoff.ts`. Cancelling itself is untouched.
   *
   * POLICY v2 (migration 40, applied 2026-08-19) SPLIT ONE WINDOW INTO TWO,
   * and the split is the whole point of the version bump.
   *
   * Under v1 these were the same question: cancelling was permitted until
   * kickoff and always credited, so one number answered both. v2 keeps
   * cancellation open to kickoff but stops the refund ten hours before it — so
   * "may I cancel?" and "do I get my money back?" now have different answers,
   * and a single constant cannot express that.
   *
   * `cancel_booking` is the enforcement authority for both. The UI mirrors it.
   */
  cancellation: {
    /**
     * Hours before `starts_at` after which CANCELLING ITSELF is refused.
     *
     * STILL ZERO, and deliberately so. A player who cannot come should always
     * be able to free the spot; a rule that punishes them for saying so
     * produces no-shows instead of cancellations, which is worse for everyone
     * still hoping to play. The RPC's window gate is unchanged: `published` or
     * `full`, and `now() < starts_at`.
     *
     * Read by `canOfferCancel`, which decides whether the affordance is shown.
     * SETTING THIS TO 10 WOULD HIDE THE CANCEL BUTTON inside the last ten
     * hours — the opposite of the ruling, and the reason the refund cutoff
     * below is a second value rather than a new meaning for this one.
     */
    cutoffHoursBeforeStart: 0,
    /**
     * Hours before `starts_at` after which a cancellation earns NO credit.
     *
     * At or beyond this lead the refund is exactly what v1 gave: full value for
     * money actually applied, pass credit returning to its own batch with that
     * batch's expiry. Inside it, the spot is released and nothing is credited;
     * `cancel_booking` records `forfeited_czk` on the `booking_cancelled`
     * event so a later complaint can be answered from the log.
     *
     * This is the number the player-facing copy describes — see
     * `cancellationReassurance`, which reads THIS rather than the window above.
     *
     * RESTATED IN SQL as `v_cutoff_hours` inside `cancel_booking`, because SQL
     * cannot read this file. The two MUST change together; the database is the
     * authority and this is the mirror.
     */
    /*
     * ~~10, and the authority is `v_cutoff_hours` inside `cancel_booking`;
     * the two MUST change together.~~ POLICY v3 MOVES IT TO 8 — and changes
     * what this line IS (round 16, item 6).
     *
     * IT IS NO LONGER WHAT THE UI RENDERS. Every surface now reads
     * `cancellation_refund_cutoff_hours()` through
     * `lib/policy/refundCutoff.ts`, which is the constant `cancel_booking`
     * enforces, read out. This is the FALLBACK for a database that predates
     * v3 and does not have that function.
     *
     * SO IT STAYS AT 10, DELIBERATELY, AND THAT IS NOT AN OVERSIGHT. A
     * pre-v3 database enforces ten hours; on such a database 10 is the true
     * answer and 8 would be the lie. The number here describes the world
     * where the function is missing, and in that world it is right.
     *
     * When the last pre-v3 database is gone this constant can go with it.
     */
    refundCutoffHoursBeforeStart: 10,
    /** Cancelling returns value as wallet credit — money never leaves the system. */
    refundAs: "credit",
  },

  /**
   * CREDITS (round 40) — Obchodní podmínky 5.4 and 11.3.
   *
   * Mirrors of `credit_validity_days()` and `cancelled_game_extension_days()`;
   * the database is the authority and applies them. These are what the
   * sentences above Pay and on the pass tiles SAY, so the two must move
   * together — `supabase/tests/credits_sixty_days.sql` pins the SQL side.
   */
  credits: {
    validityDays: 60,
    cancelledGameExtensionDays: 7,
    /**
     * How far ahead the "your Credits expire" email goes out — Obchodní
     * podmínky 5.4 says seven days (round 41; it was three). The nightly sweep
     * stamps each batch when it warns, so nobody is told twice.
     */
    expiryWarningDays: 7,
  },

  /**
   * Scarcity nudge: an unpaid reservation on a game starting within this window
   * gets one "pay online or lose the spot" notice. `nudge_sent_at` is the
   * idempotency guard — the sweep never nudges the same booking twice.
   */
  nudge: {
    hoursBeforeStart: 12,
  },

  /**
   * An unpaid reservation holds until game day by default: `expires_at` stays
   * null until the booking has been nudged, at which point it becomes
   * `nudged_at + graceHoursAfterNudge`.
   */
  expiry: {
    graceHoursAfterNudge: 12,
  },

  /**
   * HOW FAR AHEAD PLAYERS SEE GAMES: today plus the next seven, eight Prague
   * calendar days (2026-11-02, the owner — "this way we can pre-populate the
   * web-app with games and they'll only show up to the users in that
   * timeframe"). A game further out is published and bookable by its link,
   * and appears in the lists — the games page, its `All` view, the home
   * page — on the morning its day comes into range. Admin lists everything.
   *
   * It overrules the ruling of 2026-08-10 that `All` was unbounded. It equals
   * `DAY_TAB_DAYS` in `lib/games/days.ts` and is not that constant: the strip
   * is eight cells because eight fit at 390px, and this is how far the
   * schedule is shown.
   */
  schedule: {
    visibleDays: 8,
  },

  /**
   * BOTS NEVER TAKE THE LAST SPOTS (round 43, the owner: "there should only
   * be bots up until 3 spots are remaining"). `bot_min_free_seats()` in SQL is
   * the authority — `set_game_bots` clamps to it and the trim triggers enforce
   * it after every real seat is taken; this copy only lets the admin page
   * disable "add" instead of letting the RPC clamp it to nothing.
   *
   * A weekly game's copies are created up to `recurring_horizon_days()`,
   * which restates `schedule.visibleDays` above: next week's game exists from
   * the moment it could be seen, and no earlier.
   */
  bots: {
    minFreeSeats: 3,
  },

  /*
   * ~~Pre-game reminder to everyone holding a confirmed spot.~~ GONE
   * (2026-12-01, the owner: "no day-before reminder is necessary"). The
   * route, the template and its copy went with it; `bookings.reminder_sent_at`
   * and `mark_reminder_sent` stay in the database, unused.
   */

  /**
   * How long a game is considered in progress after `starts_at`.
   *
   * `games` stores no end time, so "is this game happening right now" has to
   * come from somewhere. It is a policy value rather than a magic number in a
   * component, and it is display-only: nothing transitions on it. When games
   * gain an `ends_at` column this constant is deleted, not reinterpreted.
   *
   * M5 DECISION (superseded) — the constant stayed for launch and no per-game
   * column was added, on the reasoning that nothing but display reads an end
   * time and every game this product ran was in fact 90 minutes. The second
   * half of that stopped being true, which was always the stated signal to
   * revisit: "when a game of a genuinely different length is scheduled".
   *
   * PHASE 2 RULING (2026-07-28, hrajsport.cz spec v1.1.1) — `games` gains a
   * nullable `duration_minutes`, a free numeric input bounded 30–180 with the
   * admin form defaulting to 60. **60 is the standard match length; 90 is now
   * the occasional per-game choice**, which is the exact inversion of the M5
   * assumption, so this constant moves 90 -> 60 with it.
   *
   * Changing it was safe to do ahead of the column because the games table was
   * empty at the time — the pre-launch reset cleared it — so no existing row's
   * rendering changed. It would NOT have been safe afterwards: with rows in
   * place, editing the fallback silently rewrites how every past game reads.
   *
   * This stays display-only — nothing transitions on it, so it is not a policy
   * window and `POLICY_VERSION` does not move. Once `duration_minutes` ships,
   * every time-range display (card, detail, `.ics`, schema.org `endDate`) reads
   * the per-game value and falls back here only when it is null. This is the
   * one fallback: `lib/calendar/ics.ts` derives its default from this value
   * rather than carrying its own, so the two cannot drift apart again.
   */
  game: {
    /**
     * THE NULL-ROW FALLBACK, and only that. Twelve games on production carry no
     * length and were priced as hour games; moving this number would silently
     * rewrite how each of them reads, and every player's hours on the pitch.
     */
    durationMinutes: 60,
    /**
     * WHAT A NEW GAME IS (owner, round 40): ninety minutes at one Credit. The
     * admin form pre-fills it when creating, so new games store their length
     * rather than leaning on the fallback above.
     */
    standardMinutes: 90,
    /**
     * A GAME IS PLAYED AT THE FINAL WHISTLE (the owner, 2026-11-09: "a game
     * from 18:00-19:30 would dissapear from view at 19:30 and get marked as
     * played automatically"). Minutes after kick-off + length before the sweep
     * every five minutes marks it — none. The daily sweep keeps its own two
     * hours, for the report of what could not settle.
     */
    playedAfterEndMinutes: 0,
  },

  /**
   * BRINGING PEOPLE (round 11, part B).
   *
   * `maxPartyGuests` is the number of EXTRA seats one booking may hold, so a
   * party is at most `1 + maxPartyGuests` people. ~~Three: `+1/+2/+3`.~~
   * THIRTEEN (round 33, item 3), so a booking can hold a whole side.
   *
   * `partyPills` IS A SEPARATE NUMBER AND NOT A SECOND CEILING. It is how many
   * of the options are drawn as one-tap pills before the rest become a
   * dropdown; the owner's shape is `+1/+2/+3` as pills and `+4`…`+13` behind a
   * fourth control. Thirteen pills would wrap to three rows on a 390px screen
   * and turn a two-second decision into a wall.
   *
   * DISPLAY ONLY, AND THIS IS THE SECOND WINDOW THAT SAYS SO. Like
   * `cancellation`, the authority is in SQL — and as of round 33 it is ONE
   * value there rather than two: `public.max_party_guests()`, which
   * `create_booking_internal` and `can_add_guests` both read. If the two
   * disagree the database is right and the UI is lying, which is why the
   * booking-time picker will not offer past three until
   * `app_capabilities().partyUpToThirteen` says the migration has landed.
   *
   * NOT A `POLICY_VERSION` BUMP. Nothing transitions on it and no event is
   * stamped with it: it bounds a control's options, and a booking made at a
   * party of three does not become invalid if the ceiling later moves again.
   */
  booking: {
    maxPartyGuests: 13,
    partyPills: 3,
    /**
     * How long an unpaid ONLINE booking holds its seats (round 12).
     *
     * DISPLAY ONLY, and the third window that lives in two places. The
     * authority is `online_payment_window()` in SQL, which
     * `booking_holds_seat()` reads and every seat count goes through. This
     * value exists so the awaiting-payment panel can say "30 minutes" without
     * a literal in a component.
     *
     * NOT A `POLICY_VERSION` BUMP: nothing transitions on it. A stale pending
     * does not change status, is not swept, and simply stops being counted —
     * which is what lets this ship without a cron job.
     */
    onlinePaymentMinutes: 30,
  },

  /**
   * "How was the game?" (2026-12-01, the owner: "after a game users that
   * joined the game can rate it from 1-10 and write a short feedback").
   *
   * `windowDays` is how long after the final whistle the prompt may still
   * appear — passed to `pending_game_review`, so it lives here alone. The
   * scale and the comment's length are ALSO in the `game_reviews` CHECKs and
   * in `submit_game_review`, which refuse anything else; these say the same
   * to the control.
   *
   * NOT A `POLICY_VERSION` BUMP: nothing transitions on it.
   */
  reviews: {
    windowDays: 7,
    // Five stars (the owner, 2026-12-01: "change the stars from 1-10 to 1-5").
    scale: 5,
    commentMaxLength: 500,
  },
} as const;

export type Policy = typeof policy;
