import { describe, expect, it } from "vitest";
import { emailLocaleOnSwitch, emailLocaleToRecord, localeFromMetadata } from "@/lib/email/recipientLocale";

/**
 * ROUND 41 — "identify the browser's language for people to receive emails in
 * that language … or during sign up, add a communications language
 * preference".
 */
describe("localeFromMetadata", () => {
  it("prefers the language chosen for emails", () => {
    // Act
    const locale = localeFromMetadata({ email_locale: "uk", consent_locale: "cs" });

    // Assert
    expect(locale).toBe("uk");
  });

  it("falls back to the language the terms were read in at signup", () => {
    // Act
    const locale = localeFromMetadata({ consent_locale: "cs" });

    // Assert
    expect(locale).toBe("cs");
  });

  it("knows nothing from nothing, or from a value that is not a language", () => {
    // Act / Assert
    expect(localeFromMetadata(null)).toBeNull();
    expect(localeFromMetadata({ email_locale: "de" })).toBeNull();
  });
});

describe("emailLocaleToRecord", () => {
  it("records the browser's language for an account that has none", () => {
    // Act
    const locale = emailLocaleToRecord({ nickname: "x" }, "ru");

    // Assert
    expect(locale).toBe("ru");
  });

  it("records nothing when the account already has a language", () => {
    // Act / Assert
    expect(emailLocaleToRecord({ email_locale: "en" }, "cs")).toBeNull();
    expect(emailLocaleToRecord({ consent_locale: "uk" }, "cs")).toBeNull();
  });
});

/**
 * THE EMAILS FOLLOW THE SITE (2026-12-01, the owner: "they should receive the
 * email based on which language their site is in"). Switching the site's
 * language is also the reader saying which language they read.
 */
describe("emailLocaleOnSwitch", () => {
  it("moves the email language to the one the site was just switched to", () => {
    // Act
    const locale = emailLocaleOnSwitch({ email_locale: "en" }, "cs");

    // Assert
    expect(locale).toBe("cs");
  });

  it("overrides the signup guess too, which was only ever a guess", () => {
    // Act
    const locale = emailLocaleOnSwitch({ consent_locale: "en" }, "uk");

    // Assert
    expect(locale).toBe("uk");
  });

  it("writes nothing when the emails are already in that language", () => {
    // Act
    const locale = emailLocaleOnSwitch({ email_locale: "ru" }, "ru");

    // Assert
    expect(locale).toBeNull();
  });
});
