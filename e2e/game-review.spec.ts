import { expect, test, type Page } from "@playwright/test";
import { moveKickoff } from "./helpers/clock.ts";
import {
  createScratchGame,
  destroyScratchGame,
  setWalletTo,
  type ScratchGame,
} from "./helpers/scaffold.ts";
import { apiClientFor, players, serviceClient, signInAs } from "./helpers/session.ts";

/**
 * "HOW WAS THE GAME?" (2026-12-01, the owner: "a popup thing on top of the site
 * that they can easily select stars (1-10) and after they select the stars they
 * optionally can write feedback ... simple for the user to swipe this popup
 * away or click x to close it"; then "change the stars from 1-10 to 1-5 ...
 * the swipe should work to make it go away sideways (swipe left) and not down").
 *
 * A player who held a place in a game that has ended opens the site and is
 * asked once. Every way out is asserted on the ROW it writes, not on the sheet
 * disappearing — a sheet that closes and saves nothing would pass a visual check.
 */
test.use({ viewport: { width: 390, height: 844 } });

const player = players.creditPartial;
let game: ScratchGame;

async function reviewOf(gameId: string) {
  const { data } = await serviceClient()
    .from("game_reviews")
    .select("rating, comment")
    .eq("game_id", gameId)
    .eq("player_id", player.id)
    .maybeSingle();
  return data as { rating: number | null; comment: string | null } | null;
}

async function openSite(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("hero-headline")).toBeVisible();
}

test.beforeEach(async ({ context }) => {
  // Arrange — a place held with a Credit, then the game moved to have ended.
  game = await createScratchGame({ hoursFromNow: 48, durationMinutes: 90 });
  await setWalletTo(player.id, game.priceCzk);
  const booked = await (await apiClientFor(player)).rpc("create_booking", {
    p_game_id: game.id,
    p_payment_method: "qr",
  });
  expect(booked.error).toBeNull();
  await moveKickoff(game.id, -3);
  await signInAs(context, player);
});

test.afterEach(async () => {
  await destroyScratchGame(game.id);
  await setWalletTo(player.id, 0);
});

test("a player rates the game they played and leaves a line", async ({ page }) => {
  // Act
  await openSite(page);
  const { data: row } = await serviceClient().from("games").select("venue").eq("id", game.id).single();
  await expect(page.getByTestId("review-prompt")).toContainText(row!.venue as string);
  await page.getByTestId("review-star-4").click();
  await expect(page.getByTestId("review-score")).toHaveText("4/5");
  await page.getByTestId("review-comment").fill("  Good tempo, more games like this  ");
  await page.getByTestId("review-send").click();

  // Assert
  await expect(page.getByTestId("review-thanks")).toBeVisible();
  await expect.poll(() => reviewOf(game.id)).toEqual({ rating: 4, comment: "Good tempo, more games like this" });
  await openSite(page);
  await expect(page.getByTestId("review-prompt")).toHaveCount(0);
});

test("the X closes it unanswered, and it does not come back", async ({ page }) => {
  // Act
  await openSite(page);
  await page.getByTestId("review-close").click();

  // Assert
  await expect(page.getByTestId("review-prompt")).toHaveCount(0);
  await expect.poll(() => reviewOf(game.id)).toEqual({ rating: null, comment: null });
  await openSite(page);
  await expect(page.getByTestId("review-prompt")).toHaveCount(0);
});

test("a swipe left closes it, and a swipe down does not", async ({ page }) => {
  // Arrange
  await openSite(page);
  const sheet = page.getByTestId("review-sheet");
  const box = (await sheet.boundingBox())!;
  const x = box.x + box.width - 40;
  const y = box.y + 40;

  // Act — pulled down: nothing happens.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 5 });
  await page.mouse.move(x, y + 160, { steps: 5 });
  await page.mouse.up();

  // Assert
  await expect(page.getByTestId("review-prompt")).toBeVisible();

  // Act — pulled left, well past the threshold.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y, { steps: 5 });
  await page.mouse.move(x - 200, y, { steps: 5 });
  await page.mouse.up();

  // Assert
  await expect(page.getByTestId("review-prompt")).toHaveCount(0);
  await expect.poll(() => reviewOf(game.id)).toEqual({ rating: null, comment: null });
});

test("closing after a star keeps the rating — the line under it is optional", async ({ page }) => {
  // Act
  await openSite(page);
  await page.getByTestId("review-star-3").click();
  await page.getByTestId("review-close").click();

  // Assert
  await expect(page.getByTestId("review-prompt")).toHaveCount(0);
  await expect.poll(() => reviewOf(game.id)).toEqual({ rating: 3, comment: null });
});

test("the admin reads it under the game", async ({ page, context }) => {
  // Arrange
  const rated = await (await apiClientFor(player)).rpc("submit_game_review", {
    p_game_id: game.id,
    p_rating: 5,
    p_comment: "Great referee",
  });
  expect(rated.error).toBeNull();
  await context.clearCookies();
  await signInAs(context, players.organizer);

  // Act
  await page.goto(`/admin/games/${game.id}`);

  // Assert
  const panel = page.getByTestId("game-reviews");
  await expect(panel).toContainText(player.nickname);
  await expect(panel).toContainText("5/5");
  await expect(panel).toContainText("Great referee");
});
