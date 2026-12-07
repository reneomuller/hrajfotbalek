import { expect, test, type Page } from "@playwright/test";
import { execAsOwner } from "./helpers/clock.ts";
import { apiClientFor, players, serviceClient, signInAs } from "./helpers/session.ts";

/**
 * A WEEKLY GAME (round 43, 2026-12-07). The owner: "before posting a game, i
 * would like the organizer to be able to check a box 'recurring game' - the box
 * stays ticked by default once it's ticked the first time. This will then make
 * the game recurring, visible ahead by the pre-defined calendar view of the
 * users."
 *
 * Driven through the admin's own form, and asserted on the rows the series
 * writes: the game, its copy a week later, and the cookie that keeps the box
 * ticked. Cleanup removes every game of the series, copies included.
 */
test.use({ viewport: { width: 390, height: 844 } });

const created: string[] = [];

async function seriesGames(seriesId: string) {
  const { data } = await serviceClient()
    .from("games")
    .select("id, starts_at, status, recurring, series_id, venue")
    .eq("series_id", seriesId)
    .order("starts_at", { ascending: true });
  return (data ?? []) as {
    id: string;
    starts_at: string;
    status: string;
    recurring: boolean;
    series_id: string;
    venue: string;
  }[];
}

async function destroySeries(seriesId: string): Promise<void> {
  // The copies have no bookings; events reference the game and go first.
  await execAsOwner(
    `delete from public.events where game_id in (select id from public.games where series_id = $1)`,
    [seriesId],
  );
  await execAsOwner(`delete from public.games where series_id = $1`, [seriesId]);
}

async function fillNewGame(page: Page, hoursFromNow: number): Promise<void> {
  await page.goto("/admin/games/new");
  await page.getByTestId("venue-select").selectOption({ label: "E2E Scratch Pitch" });
  await page.selectOption("#surface", "turf");
  await page.selectOption("#setting", "outdoor");
  await page
    .getByTestId("starts-at")
    .fill(new Date(Date.now() + hoursFromNow * 3600_000).toISOString().slice(0, 16));
  await page.locator('input[name="capacity"]').fill("6");
  await page.getByTestId("duration-minutes").fill("90");
}

test.afterEach(async () => {
  for (const id of created.splice(0)) await destroySeries(id);
});

test("ticking Weekly on a new game creates next week's copy, and the box stays ticked by default", async ({
  page,
  context,
}) => {
  await signInAs(context, players.organizer);

  // Arrange — a fresh browser: the box is offered and starts unticked.
  await fillNewGame(page, 12);
  const box = page.getByTestId("game-recurring");
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();

  // Act — tick it and create. Twelve hours out, so next week is 7.5 days
  // away (inside the eight-day view) and the week after is not.
  await box.check();
  await page.getByTestId("game-form-submit").click();
  await page.waitForURL(/\/admin\/games\/[0-9a-f-]{36}(\?|$)/);
  const gameId = new URL(page.url()).pathname.split("/").pop()!;
  created.push(gameId);

  // Assert — a series of two: the game and its copy a week later, published.
  const series = await seriesGames(gameId);
  expect(series).toHaveLength(2);
  expect(series.every((row) => row.recurring && row.series_id === gameId)).toBe(true);
  expect(series.every((row) => row.status === "published")).toBe(true);
  const [first, copy] = series;
  expect(first!.id).toBe(gameId);
  expect(new Date(copy!.starts_at).getTime() - new Date(first!.starts_at).getTime()).toBe(7 * 24 * 3600_000);
  expect(copy!.venue).toBe(first!.venue);

  // The admin list tags both as weekly.
  await page.goto("/admin/games");
  await expect(page.getByTestId("admin-game-weekly")).toHaveCount(2);

  // And the next new game starts ticked — the remembered default.
  await page.goto("/admin/games/new");
  await expect(page.getByTestId("game-recurring")).toBeChecked();
});

test("unticking Weekly on the copy stops the series and keeps what was made", async ({ page, context }) => {
  // Arrange — a series through the RPC, as the organizer.
  const organizer = await apiClientFor(players.organizer);
  const made = await organizer.rpc("admin_create_game_v2", {
    p_venue_id: (await serviceClient().from("venues").select("id").eq("name", "E2E Scratch Pitch").single()).data!.id,
    p_starts_at: new Date(Date.now() + 12 * 3600_000).toISOString(),
    p_capacity: 6,
    p_price_czk: 180,
    p_organizer_name: "E2E Organizer",
    p_duration_minutes: 90,
    // The edit form insists on a surface and a setting before it submits.
    p_surface: "turf",
  });
  expect(made.error).toBeNull();
  const gameId = made.data as string;
  created.push(gameId);
  await organizer.rpc("publish_game", { p_game_id: gameId });
  await organizer.rpc("set_game_indoor", { p_game_id: gameId, p_indoor: false });
  const ticked = await organizer.rpc("set_game_recurring", { p_game_id: gameId, p_recurring: true });
  expect(ticked.data).toBe(1);
  const copy = (await seriesGames(gameId))[1]!;

  // Act — open the copy's admin page and untick Weekly on its edit form.
  await signInAs(context, players.organizer);
  await page.goto(`/admin/games/${copy.id}`);
  const box = page.getByTestId("game-recurring");
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.getByTestId("game-form-submit").click();

  // Assert — on the rows, not on a saved marker a revalidation can unmount:
  // both games stay, neither recurring; the cron creates no more.
  await expect
    .poll(async () => (await seriesGames(gameId)).map((row) => row.recurring))
    .toEqual([false, false]);
  const extended = await organizer.rpc("extend_recurring_games");
  expect(extended.data).toBe(0);
  expect(await seriesGames(gameId)).toHaveLength(2);
});
