import { expect, test } from "@playwright/test";
import { createScratchGame, destroyScratchGame, setWalletTo, type ScratchGame } from "./helpers/scaffold.ts";
import { apiClientFor, players, serviceClient, signInAs } from "./helpers/session.ts";

/**
 * BOTS, BY HAND (round 43, 2026-12-07). The owner: "a '+' and a '-' which will
 * add fictional players- bots, into the game with + and remove them by random
 * with - ... there should only be bots up until 3 spots are remaining ...
 * clickable accounts with beginner stats".
 *
 * Every step is asserted on the ROW it writes or deletes, and the public side
 * is read through the pages a player sees — the lineup, the spots-left line
 * and the profile — never through the bots table, which the API refuses.
 */
test.use({ viewport: { width: 390, height: 844 } });

let game: ScratchGame;

async function botCount(gameId: string): Promise<number> {
  const { count } = await serviceClient()
    .from("game_bots")
    .select("id", { count: "exact", head: true })
    .eq("game_id", gameId);
  return count ?? 0;
}

async function botNicknames(gameId: string): Promise<string[]> {
  const { data } = await serviceClient().from("game_bots").select("nickname").eq("game_id", gameId);
  return (data ?? []).map((row: { nickname: string }) => row.nickname);
}

test.beforeEach(async () => {
  // Arrange — a six-seat game: room for three bots before the last three spots.
  game = await createScratchGame({ capacity: 6, hoursFromNow: 48, durationMinutes: 90 });
});

test.afterEach(async () => {
  await destroyScratchGame(game.id);
  await setWalletTo(players.creditPartial.id, 0);
});

test("an admin adds bots with +, never into the last three spots, and removes one with −", async ({
  page,
  context,
}) => {
  await signInAs(context, players.organizer);
  const admin = serviceClient();
  const { count: playersBefore } = await admin.from("players").select("id", { count: "exact", head: true });

  await page.goto(`/admin/games/${game.id}`);
  await expect(page.getByTestId("bot-count")).toHaveText("0");

  // Act — three presses fill the room; the fourth is not offered.
  for (const expected of ["1", "2", "3"]) {
    await page.getByTestId("bot-add").click();
    await expect(page.getByTestId("bot-count")).toHaveText(expected);
  }
  await expect(page.getByTestId("bot-add")).toBeDisabled();

  // Assert — three rows, three distinct names, and no account minted.
  expect(await botCount(game.id)).toBe(3);
  expect(new Set(await botNicknames(game.id)).size).toBe(3);
  const { count: playersAfter } = await admin.from("players").select("id", { count: "exact", head: true });
  expect(playersAfter).toBe(playersBefore);

  // The database counts no seat for them.
  const { data: seats } = await admin.rpc("game_seats_taken", { p_game_id: game.id });
  expect(seats).toBe(0);

  // Act — one fewer.
  await page.getByTestId("bot-remove").click();
  await expect(page.getByTestId("bot-count")).toHaveText("2");

  // Assert
  expect(await botCount(game.id)).toBe(2);
});

test("a bot is a player on the public game page, with a clickable beginner profile", async ({ page, context }) => {
  // Arrange — two bots, placed as the organizer through the RPC.
  const organizer = await apiClientFor(players.organizer);
  const placed = await organizer.rpc("set_game_bots", { p_game_id: game.id, p_count: 2 });
  expect(placed.error).toBeNull();
  const names = await botNicknames(game.id);
  expect(names).toHaveLength(2);

  await signInAs(context, players.creditPartial);

  // Act — the lineup.
  await page.goto(`/game/${game.id}`);
  await expect(page.getByTestId("players-list")).toBeVisible();

  // Assert — both names, each a link to a profile; the spots line counts them.
  const links = page.getByTestId("roster-player-link");
  await expect(links).toHaveCount(2);
  for (const name of names) {
    await expect(links.filter({ hasText: name })).toHaveCount(1);
  }
  await expect(page.getByTestId("availability-card")).toContainText("4");

  // Act — tap one.
  await links.filter({ hasText: names[0]! }).click();
  await page.waitForURL(/\/player\//);

  // Assert — a profile with the stored beginner facts.
  await expect(page.getByTestId("public-nickname")).toHaveText(names[0]!);
  await expect(page.getByTestId("profile-stats")).toBeVisible();
  const { data: bot } = await serviceClient()
    .from("game_bots")
    .select("games_played, hours")
    .eq("nickname", names[0]!)
    .single();
  const stats = page.getByTestId("profile-stats");
  await expect(stats).toContainText(String(bot!.games_played));
  // Hours render to one decimal — a point or a comma, by the reader's locale.
  const hours = String(Number(bot!.hours));
  await expect(stats).toContainText(new RegExp(hours.replace(".", "[.,]")));
});

test("a real booking pushes a bot out at once, so the last three spots stay real", async ({ page, context }) => {
  // Arrange — three bots on six seats: exactly the last three are free.
  const organizer = await apiClientFor(players.organizer);
  const placed = await organizer.rpc("set_game_bots", { p_game_id: game.id, p_count: 3 });
  expect(placed.data).toBe(3);

  // Act — a player takes one seat with a Credit.
  await setWalletTo(players.creditPartial.id, game.priceCzk);
  const booked = await (await apiClientFor(players.creditPartial)).rpc("create_booking", {
    p_game_id: game.id,
    p_payment_method: "qr",
  });
  expect(booked.error).toBeNull();

  // Assert — one bot gone, so three spots are still free on the page.
  expect(await botCount(game.id)).toBe(2);
  await signInAs(context, players.creditPartial);
  await page.goto(`/game/${game.id}`);
  await expect(page.getByTestId("roster-player-link")).toHaveCount(3);
  await expect(page.getByTestId("availability-card")).toContainText("3");
});
