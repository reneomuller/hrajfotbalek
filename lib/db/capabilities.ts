import { cache } from "react";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/clients";
import { STABLE_TAGS, stableRead } from "@/lib/db/stableRead";

/**
 * Which round-16 actions this database can perform (round 16).
 *
 * THE PROBLEM IT SOLVES. The owner applies migrations by hand, and the code
 * that needs them ships hours earlier. Every control backed by a new RPC would
 * spend that gap as a button that 404s — which round 12 already ruled against:
 * "Confirm is never live with a dead path behind it."
 *
 * `app_capabilities()` IS CREATED BY THE MIGRATION IT DESCRIBES, so its
 * absence is the signal. No flag file, no environment variable, nothing to set
 * and nothing to forget: applying the migration turns the features on, and
 * until then every flag is false and the controls do not render. There is no
 * state where a control exists and its function does not.
 *
 * WHY NOT PROBE EACH FUNCTION. There is no way to ask PostgREST whether a
 * function exists except by calling it — and for five state transitions that
 * means calling five things that change state. One `stable` function that
 * returns a shape is the only honest probe, and it is one round trip.
 *
 * FALSE ON ANY FAILURE, INCLUDING A REAL ONE. A database that is up but
 * refusing this call is indistinguishable from one without the migration, and
 * the safe reading of both is "do not offer the control". A hidden button is a
 * missing feature; a shown one is a broken promise.
 */
export interface AppCapabilities {
  leaveWaitlist: boolean;
  dismissNotifications: boolean;
  adminRemoveBooking: boolean;
  adminDelete: boolean;
  cancelWithReason: boolean;
  /** Round 18 item 2 — `games.language` and `set_game_language` exist. */
  gameLanguage: boolean;
  /** Round 23 item 1 — `players_met` exists and the public composite carries it. */
  playersMet: boolean;
  /** Round 19 item 2 — `organizer_telegram` and its normaliser exist. */
  organizerTelegram: boolean;
  /**
   * Round 27 item 2 — `can_add_guests`, `add_guests_with_credit` and the
   * register's `kind` column exist.
   *
   * FALSE IS THE OLD SHAPE, NOT A BROKEN ONE: the panel simply does not
   * render, and a player adds guests the way they always did, by booking the
   * party up front. This is the capability gate the round-23 tile established
   * and the reason the deploy is safe ahead of the migration.
   */
  addGuestsAfterBooking: boolean;
  /** Round 33 item 1 — `admin_set_display_name` exists. */
  adminRenamePlayer: boolean;
  /**
   * Round 33 item 2 — `players.player_number` exists.
   *
   * THE SURFACES DO NOT READ THIS FLAG, AND THAT IS DELIBERATE. Both admin
   * reads are `select("*")`, so the column simply is not in the row before the
   * migration and is after it, and the type declares it optional — the render
   * gates on the VALUE being there, which cannot disagree with the database the
   * way a second flag can. It is declared here because this interface mirrors
   * what `app_capabilities()` returns, and because a round report that says
   * "applied" should be answerable by one call.
   */
  playerNumbers: boolean;
  /**
   * Round 33 item 3 — `max_party_guests()` exists and returns thirteen, and
   * both `create_booking_internal` and `can_add_guests` read it.
   *
   * THE ONE FLAG THIS ROUND THAT A PLAYER WOULD FEEL. The other two guard admin
   * surfaces; this one guards a control that takes money. Offering `+7` to a
   * database still capped at three is a `PARTY_TOO_LARGE` delivered after the
   * player has chosen how to pay.
   */
  partyUpToThirteen: boolean;
  /** Round 34 item 4 — `cancel_guests` exists. */
  cancelGuests: boolean;
  /**
   * Round 34 item 3 — `checkout_outcome` projects `guest_count`.
   *
   * NOT READ BY A COMPONENT, and deliberately so: the confirmation's headline
   * falls back to "Booking confirmed" when the number is absent, which is a
   * true sentence rather than a degraded one. The flag is here because this
   * interface mirrors what `app_capabilities()` returns, and because a round
   * report that claims "applied" should be answerable by one call.
   */
  addGuestsConfirmation: boolean;
  /** Round 35 v2 item 8 — `ban_player` exists. */
  banProfile: boolean;
  /** Round 35 v2 item 2 — `credit_seat_price_czk()` returns 180. */
  priceOneEighty: boolean;
  /** Round 39 item 2 — `venues.archived_at` and the archive/restore RPCs. */
  venueArchive: boolean;
  /** Round 40 — `delete_player_account` exists. */
  deleteAccount: boolean;
  /** Round 41 — `games.game_number`: `/game/<number>` links resolve. */
  gameNumbers: boolean;
  /** Round 41 — `dismiss_notification`: delete one item from the bell. */
  dismissOneNotification: boolean;
  /** Round 42 — `set_game_organizer_player`: the organizer is a picked player. */
  organizerPlayer: boolean;
  /** Round 42 — `admin_remove_booking(booking, return_credit)`: removal with or without a refund. */
  adminRemoveCreditChoice: boolean;
  /** Round 42 — `venues.address` and `set_venue_address`, for the story image. */
  venueAddress: boolean;
  /** Round 42 — pitch costs (summer / winter, one season switch) and `game_economics`. */
  pitchCosts: boolean;
  /** 2026-11-16 — `games.indoor` and `set_game_indoor`: indoor or outdoor on the card. */
  gameIndoor: boolean;
  /** 2026-12-01 — `game_reviews` and its three functions: "how was the game?" after the final whistle. */
  gameReviews: boolean;
  /** Round 43 — `games.series_id` / `set_game_recurring`: a weekly game copies itself into the players' view. */
  recurringGames: boolean;
  /** Round 43 — `game_bots` / `set_game_bots`: fictional players placed by hand, never into the last three spots. */
  gameBots: boolean;
}

const NONE: AppCapabilities = {
  leaveWaitlist: false,
  dismissNotifications: false,
  adminRemoveBooking: false,
  adminDelete: false,
  cancelWithReason: false,
  gameLanguage: false,
  playersMet: false,
  organizerTelegram: false,
  addGuestsAfterBooking: false,
  adminRenamePlayer: false,
  playerNumbers: false,
  partyUpToThirteen: false,
  cancelGuests: false,
  addGuestsConfirmation: false,
  banProfile: false,
  priceOneEighty: false,
  venueArchive: false,
  deleteAccount: false,
  gameNumbers: false,
  dismissOneNotification: false,
  organizerPlayer: false,
  adminRemoveCreditChoice: false,
  recurringGames: false,
  gameBots: false,
  venueAddress: false,
  pitchCosts: false,
  gameIndoor: false,
  gameReviews: false,
};

/*
 * READ ONCE A MINUTE, NOT ONCE A NAVIGATION (round 37, item 2).
 *
 * `cache()` below still collapses this to one call per REQUEST; `stableRead`
 * carries the answer BETWEEN requests for at most sixty seconds, keyed by build
 * id so a deploy can never serve the previous one's flags.
 *
 * THE APPLY RITUAL SURVIVES, which is the constraint this had to meet: the
 * owner applies a migration by hand and the feature must light up promptly.
 * One minute is the worst case, and `false` is cached no longer than `true` —
 * there is no negative-result shortcut, so "not applied yet" expires exactly as
 * fast as any other answer. A deploy busts it outright.
 *
 * THE SERVICE-ROLE CLIENT, DELIBERATELY. A cached value is shared by everyone,
 * so it may not be computed from a cookie-bound session — `unstable_cache`
 * cannot read request state anyway. `app_capabilities()` is granted to `anon`,
 * `authenticated` and `service_role` alike and returns the same jsonb to all
 * three, which is what makes one shared answer correct rather than a leak.
 */
const readCapabilities = stableRead(
  ["app_capabilities"],
  STABLE_TAGS.capabilities,
  async (): Promise<AppCapabilities> => {
  try {
    const supabase = createServiceRoleSupabaseClient();
    const { data, error } = await supabase.rpc("app_capabilities");

    /*
     * A MISSING FUNCTION IS THE EXPECTED CASE and is not logged. PostgREST
     * answers an unknown function with a 404, which arrives as an error — on a
     * database without the migration that is simply the truth, and logging it
     * would write a line on every render until the owner applies it.
     */
    if (error || !data || typeof data !== "object") return NONE;

    const flags = data as Record<string, unknown>;
    const read = (key: keyof AppCapabilities) => flags[key] === true;

    return {
      leaveWaitlist: read("leaveWaitlist"),
      dismissNotifications: read("dismissNotifications"),
      adminRemoveBooking: read("adminRemoveBooking"),
      adminDelete: read("adminDelete"),
      cancelWithReason: read("cancelWithReason"),
      gameLanguage: read("gameLanguage"),
      playersMet: read("playersMet"),
      organizerTelegram: read("organizerTelegram"),
      addGuestsAfterBooking: read("addGuestsAfterBooking"),
      adminRenamePlayer: read("adminRenamePlayer"),
      playerNumbers: read("playerNumbers"),
      partyUpToThirteen: read("partyUpToThirteen"),
      cancelGuests: read("cancelGuests"),
      addGuestsConfirmation: read("addGuestsConfirmation"),
      banProfile: read("banProfile"),
      priceOneEighty: read("priceOneEighty"),
      venueArchive: read("venueArchive"),
      deleteAccount: read("deleteAccount"),
      gameNumbers: read("gameNumbers"),
      dismissOneNotification: read("dismissOneNotification"),
      organizerPlayer: read("organizerPlayer"),
      adminRemoveCreditChoice: read("adminRemoveCreditChoice"),
      venueAddress: read("venueAddress"),
      pitchCosts: read("pitchCosts"),
      gameIndoor: read("gameIndoor"),
      gameReviews: read("gameReviews"),
      recurringGames: read("recurringGames"),
      gameBots: read("gameBots"),
    };
  } catch {
    return NONE;
  }
  },
);

export const appCapabilities = cache(readCapabilities);
