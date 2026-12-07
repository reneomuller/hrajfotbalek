/**
 * "The box stays ticked by default once it's ticked the first time" (round 43).
 *
 * A COOKIE, NOT A SETTING. The default is a preference of the admin creating
 * games, not a fact about the site; `site_settings` keys are a closed set in
 * `set_site_setting` and widening it means restating that function. The cost
 * is that the memory is per browser — the owner on a new phone starts
 * unticked once. It is written by `createGameAction` (a Server Action, which
 * is the one place a cookie may be set — see `pendingPurchaseCookie.ts`) and
 * read by the new-game page. It is set when the box is ticked and never
 * cleared by an untick: once ticked, ticked by default, as asked.
 */
export const RECURRING_DEFAULT_COOKIE = "hf_admin_recurring";
export const RECURRING_DEFAULT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function recurringDefaultFrom(cookieValue: string | undefined): boolean {
  return cookieValue === "1";
}
