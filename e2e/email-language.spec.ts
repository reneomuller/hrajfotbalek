import { expect, test } from "@playwright/test";
import { LOCALE_COOKIE } from "../lib/i18n/locales";
import { players, serviceClient, signInAs } from "./helpers/session.ts";

/**
 * THE EMAILS FOLLOW THE SITE (2026-12-01, the owner: "they should receive the
 * email based on which language their site is in").
 *
 * Two ways in, both asserted on the ACCOUNT the email sender reads
 * (`email_locale` in the auth user's metadata) rather than on anything the
 * page draws:
 *
 *   - an account with no language recorded takes the one the site is showing
 *     it, on its next visit — an account from before round 40 that stayed
 *     signed in never passed the sign-in step that records it;
 *   - switching the site's language moves the emails with it.
 */
const player = players.creditPartial;

async function authUserId(): Promise<string> {
  const { data } = await serviceClient()
    .from("players")
    .select("auth_user_id")
    .eq("email", player.email!)
    .single();
  return data!.auth_user_id as string;
}

async function metadataOf(id: string): Promise<Record<string, unknown>> {
  const { data } = await serviceClient().auth.admin.getUserById(id);
  return (data.user?.user_metadata as Record<string, unknown> | undefined) ?? {};
}

let id: string;
let original: Record<string, unknown>;

test.beforeEach(async () => {
  id = await authUserId();
  original = await metadataOf(id);
});

test.afterEach(async () => {
  await serviceClient().auth.admin.updateUserById(id, { user_metadata: original });
});

test("an account with no email language takes the site's, and a switch moves it", async ({ page, context }) => {
  // Arrange — an account that never recorded one, reading the site in Czech.
  await serviceClient().auth.admin.updateUserById(id, {
    user_metadata: { ...original, email_locale: null, consent_locale: null },
  });
  await context.addCookies([{ name: LOCALE_COOKIE, value: "cs", domain: "localhost", path: "/" }]);
  await signInAs(context, player);

  // Act — an ordinary visit.
  await page.goto("/");

  // Assert — recorded after the response, so polled.
  await expect.poll(async () => (await metadataOf(id)).email_locale, { timeout: 15_000 }).toBe("cs");

  // Act — the reader switches the site to Russian.
  await page.getByTestId("locale-trigger").click();
  await page.getByTestId("locale-ru").click();

  // Assert
  await expect.poll(async () => (await metadataOf(id)).email_locale, { timeout: 15_000 }).toBe("ru");
});
