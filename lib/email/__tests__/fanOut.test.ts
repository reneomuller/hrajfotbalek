import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fanOutGameCancelled, resetFanOutGuard } from "@/lib/email/dispatch";

/*
 * The two modules that reach the network: the site's origin and the database
 * cutoff (`env`), and the account's language (`recipientLocale`). Replaced
 * whole, so a dry-run test still makes no network call at all — and the
 * language can be chosen per address.
 */
vi.mock("@/lib/email/env", async () => {
  const { resolveStrings } = await import("@/lib/i18n/resolve");
  const env = (locale: "en" | "cs" | "ru" | "uk") => ({
    locale,
    t: resolveStrings(locale),
    baseUrl: "https://www.hrajfotbal.com",
    cutoffHours: 12,
  });
  return { emailEnv: async (locale: "en" | "cs" | "ru" | "uk") => env(locale), emailEnvFor: async () => env("en") };
});
vi.mock("@/lib/email/recipientLocale", () => ({
  DEFAULT_EMAIL_LOCALE: "en",
  emailLocalePreference: async () => null,
  emailLocaleFor: async (to: string | null) => (to?.startsWith("czech") ? "cs" : "en"),
}));


const logs: unknown[][] = [];

const input = {
  gameId: "game-1",
  venue: "Pražačka",
  startsAt: "2026-07-25T16:00:00.000Z",
  gameUrl: "https://hrajfotbal.com/games",
  accountUrl: "https://hrajfotbal.com/account",
  recipients: [
    // paid — gets the notice, which carries the returned Credit
    { bookingId: "b1", email: "paid@example.com", nickname: "Paid", creditCzk: 200 },
    // unpaid reservation — notice only, nothing to receipt
    { bookingId: "b2", email: "unpaid@example.com", nickname: "Unpaid", creditCzk: 0 },
    // shadow player with no address — skipped, not an error
    { bookingId: "b3", email: null, nickname: "Shadow", creditCzk: 200 },
  ],
};

describe("game_cancelled fan-out", () => {
  beforeEach(() => {
    logs.length = 0;
    resetFanOutGuard();
    process.env.EMAIL_DRY_RUN = "on";
    vi.spyOn(console, "info").mockImplementation((...args: unknown[]) => {
      logs.push(args);
    });
  });

  afterEach(() => vi.restoreAllMocks());

  /*
   * ONE EMAIL PER PLAYER (2026-12-01). The credited player used to get a second
   * one — the self-cancel receipt — whose copy since round 41 says "you
   * cancelled". The notice already shows what came back and until when.
   */
  it("notices every affected player once, and sends no second receipt", async () => {
    // Act
    const summary = await fanOutGameCancelled(input);

    // Assert
    expect(summary.notices).toBe(2);
    expect(summary.skippedNoEmail).toBe(1);
    expect(logs).toHaveLength(2);
  });

  it("sends nothing extra on a re-run", async () => {
    await fanOutGameCancelled(input);
    logs.length = 0;

    const second = await fanOutGameCancelled(input);

    expect(second.notices).toBe(0);
    expect(second.skippedAlreadySent).toBe(2);
    expect(logs).toHaveLength(0);
  });

  it("resumes a partial fan-out without re-sending the delivered half", async () => {
    // First pass delivers only the first recipient.
    await fanOutGameCancelled({ ...input, recipients: input.recipients.slice(0, 1) });
    logs.length = 0;

    // Resume with the full list: the already-delivered notice is skipped.
    const resumed = await fanOutGameCancelled(input);

    expect(resumed.skippedAlreadySent).toBe(1);
    expect(resumed.notices).toBe(1); // only the unpaid player
    expect(logs).toHaveLength(1);
  });

  it("sends no email at all to a player with no address", async () => {
    const summary = await fanOutGameCancelled({
      ...input,
      recipients: [input.recipients[2]],
    });
    expect(summary).toMatchObject({ notices: 0, skippedNoEmail: 1 });
    expect(logs).toHaveLength(0);
  });
});
