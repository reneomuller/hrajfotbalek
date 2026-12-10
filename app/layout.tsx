import { profilePhotoVersion } from "@/lib/storage/photoVersions";
import type { Metadata, Viewport } from "next";
import { Anton, Barlow_Condensed, JetBrains_Mono, Onest } from "next/font/google";
import { NavPill } from "@/components/chrome/NavPill";
import { LocaleProvider } from "@/components/LocaleProvider";
import { SessionProvider } from "@/components/SessionProvider";
import { SiteBackground } from "@/components/SiteBackground";
import { Suspense } from "react";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { GoogleTagManager } from "@next/third-parties/google";
import { Footer } from "@/components/chrome/Footer";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { SignUpEvent } from "@/components/analytics/SignUpEvent";
import { SiteEvents } from "@/components/analytics/SiteEvents";
import { capiConfig, registrationEventId } from "@/lib/analytics/metaCapi";
import { consentBootstrapScript, gtmContainerId, userIdBootstrapScript } from "@/lib/analytics/gtm";
import { Header } from "@/components/chrome/Header";
import { EMPTY_BELL, getBellState } from "@/lib/notifications/queries";
import { getCurrentPlayer, getSessionUser } from "@/lib/auth/session";
import { emailLocaleToRecord, saveEmailLocale } from "@/lib/email/recipientLocale";
import { ReviewPrompt } from "@/components/reviews/ReviewPrompt";
import { formatGameDateTime } from "@/lib/format";
import { pendingReview } from "@/lib/reviews/pending";
import { after } from "next/server";
import { getLocale, getStrings } from "@/lib/i18n/server";
import { strings } from "@/lib/strings";
import tailwindConfig from "@/tailwind.config";
import "./globals.css";
import { NOT_INDEXED } from "@/lib/seo/site";
import { NoSnippet } from "@/components/seo/NoSnippet";

const themeColors = (tailwindConfig.theme?.extend?.colors ?? {}) as Record<string, string>;

/** Display face for the hero and section titles. */
const anton = Anton({
  variable: "--font-anton",
  subsets: ["latin", "latin-ext"],
  weight: "400",
  display: "swap",
});

/** Condensed italic used for CTAs, card titles and the wordmark. */
const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin", "latin-ext"],
  weight: ["700", "800"],
  style: ["normal", "italic"],
  display: "swap",
});

/**
 * Body copy — Onest.
 *
 * A TOKEN-LEVEL SWAP, the same two lines as every face change before it: the
 * font loaded here and the `sans` family in the config. Nothing else moves.
 *
 * CHOSEN FOR COVERAGE AS MUCH AS FOR CHARACTER, and that constraint removed
 * most of the shortlist. Space Grotesk, Sora, Outfit, Plus Jakarta Sans,
 * Figtree, Chivo, Familjen Grotesk and Schibsted Grotesk are all Latin-only —
 * every modern grotesque with the character being asked for turns out not to
 * ship Cyrillic, so none of them can be the body face of a product that
 * renders Russian.
 *
 * AND IT FIXES A LIVE DEFECT RATHER THAN ONLY CHANGING A LOOK. Archivo carries
 * `latin-ext`, so Czech diacritics were fine and nothing looked wrong — but it
 * has no Cyrillic at all, so every Russian string in the product was rendering
 * in a system fallback: a different face with different metrics, mid-sentence.
 * It stayed invisible because the committed strips were EN and CS only.
 *
 * `cyrillic-ext` is loaded alongside `cyrillic`: the base range covers Russian,
 * and the extended one costs little and covers the Cyrillic a pasted venue name
 * or a player's nickname can carry.
 *
 * Variable, so §1.4's four weights — 400 body, 500 small, 600 `body-lg`
 * default, 700 the spots figure — come from one file rather than four.
 */
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"],
  display: "swap",
});

/** Eyebrows, counters and numeric labels. */
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

/**
 * `generateMetadata` rather than a static `metadata` object: the title and
 * description are copy, and copy is now per-request. A module-level constant
 * is evaluated once at build time and would pin every language's tab title and
 * every shared link's description to English.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getStrings();

  return {
    /**
     * Base for resolving relative Open Graph and Twitter image URLs.
     *
     * WhatsApp and every other unfurler fetch `og:image` as an absolute URL and
     * will not resolve a relative path. Without this, Next falls back to
     * `http://localhost:3000`, which produces preview cards that render locally
     * and silently show no image once deployed — the failure appears only in
     * production, in someone else's chat window.
     *
     * Resolved from NEXT_PUBLIC_SITE_URL, the same variable the magic-link
     * origin uses, so both agree by construction.
     */
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000",
    ),
    /**
     * Every page sets its own bare title ("Games", "My account") and the
     * template hangs the brand off it, so a tab strip or a shared link reads as
     * this product rather than as six unrelated pages. `default` covers routes
     * that set none. The brand itself is not translated — it is a name.
     */
    title: {
      default: t.meta.title,
      template: `%s — ${strings.brand.wordmarkLead} ${strings.brand.wordmarkAccent}`,
    },
    description: t.meta.description,
    /*
     * NOINDEX UNLESS A PAGE SAYS OTHERWISE (2026-12-01). Only the four pages in
     * `INDEXED_PATHS` opt back in, so a search result's sub-links can only be
     * those — see `lib/seo/site.ts`. A page's own `robots` replaces this one.
     */
    robots: NOT_INDEXED,
    applicationName: "Hraj Fotbal",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "Hraj Fotbal",
    },
  };
}

/**
 * `themeColor` paints the mobile browser chrome and the standalone splash. It
 * belongs on `viewport`, not `metadata` — Next warns and drops it otherwise.
 */
export const viewport: Viewport = {
  themeColor: themeColors.ink,
  colorScheme: "dark",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Resolved server-side and passed down for DISPLAY only. Route protection
  // lives in lib/auth/session.ts and authorization lives inside the RPCs —
  // see the note in components/SessionProvider.tsx.
  const player = await getCurrentPlayer();
  // "How was the game?" (2026-12-01) — read alongside everything below, not after it.
  const reviewRead = player ? pendingReview() : Promise.resolve(null);

  // The language, decided once per request. Server components read the same
  // table through `getStrings()`; client components get it from
  // `LocaleProvider`, so the two can never disagree and hydrate a flash of the
  // wrong language.
  const [locale, t] = await Promise.all([getLocale(), getStrings()]);

  /*
   * AN ACCOUNT WITH NO EMAIL LANGUAGE TAKES THE SITE'S (2026-12-01, the owner:
   * emails "based on which language their site is in"). One from before round
   * 40 that has stayed signed in never reaches the sign-in step that records
   * it, and was written to in English while the site showed it Czech.
   * `getSessionUser` is memoised, so reading this asks the auth server nothing
   * new; the write runs AFTER the response and only until it has happened once.
   */
  const sessionUser = player ? await getSessionUser() : null;
  const emailLocale = sessionUser ? emailLocaleToRecord(sessionUser.metadata, locale) : null;
  if (sessionUser && emailLocale) {
    after(() => saveEmailLocale(sessionUser.id, sessionUser.metadata, emailLocale));
  }

  /*
   * GOOGLE TAG MANAGER, AND EVERYTHING THAT COMES WITH IT (round 40), only
   * while `NEXT_PUBLIC_GTM_ID` is set: the consent defaults, the container,
   * the lawyer's banner and the sign-up event. Without a container there is
   * nothing to consent to, so none of it renders (Texty pro web 9.1).
   */
  const gtmId = gtmContainerId();

  return (
    <html
      lang={locale}
      className={`${anton.variable} ${barlowCondensed.variable} ${onest.variable} ${jetbrainsMono.variable} h-full`}
    >
      {/*
        CONSENT MODE BEFORE THE CONTAINER, AND INSIDE <head>. `beforeInteractive`
        lands in the initial HTML and runs before any bundle, so every signal is
        "denied" — or the stored choice — by the time GTM's own script reads
        them. Rendered as a direct child of <html> it is invalid markup and a
        hydration error (React says so in dev), hence the explicit <head>.
      */}
      <head>
        {gtmId && (
          <Script id="consent-default" strategy="beforeInteractive">
            {consentBootstrapScript()}
          </Script>
        )}
        {/* The player id before the container, so GA4's first page view
            carries it (2026-11-12) — see `userIdBootstrapScript`. */}
        {gtmId && player && (
          <Script id="analytics-user" strategy="beforeInteractive">
            {userIdBootstrapScript(player.id)}
          </Script>
        )}
      </head>
      {gtmId && <GoogleTagManager gtmId={gtmId} />}
      <body className="min-h-full flex flex-col">
        <LocaleProvider locale={locale} t={t}>
          <SessionProvider
            value={{
              isAuthenticated: player !== null,
              nickname: player?.nickname ?? null,
              isAdmin: player?.is_admin ?? false,
            }}
          >
            {/* Mounted once, here, so navigating never restarts the field. */}
            <SiteBackground />
            {/*
              NEVER A SEARCH SNIPPET: the header here, the footer and the tab
              bar below. Wrapped, because Google reads the marker only from a
              div, span or section — see `NoSnippet`.
            */}
            <NoSnippet>
            <Header
              /*
                THE BELL'S ROWS (round 7, item 5). Fetched only for a signed-in
                player: `my_notifications` resolves the caller from
                `auth.uid()`, so calling it anonymously is a round trip that
                can only return an empty list.
              */
              bell={player ? await getBellState({ joinedAt: player.created_at }) : EMPTY_BELL}
              nickname={player?.nickname ?? null}
              isAdmin={player?.is_admin ?? false}
              photoPath={player?.photo_path ?? null}
              /* `created_at` moves when the row does, which is when the photo
                 bytes changed — the same cache-busting value `/account` uses. */
              photoVersion={player ? await profilePhotoVersion(player.photo_path) : null}
            />
            </NoSnippet>
            {/*
              `--tabbar-h` is the bottom bar's footprint including the iPhone
              home indicator, and 0 at `md` where the bar is not rendered. One
              number, read here and by the game page's fixed CTA, so the last
              line of a page can never end up permanently behind the bar — see
              app/globals.css.
            */}
            {/*
              THE READING COLUMN. Full width below `md`, capped at 720px and
              centred at and above it.

              Imposed here rather than on each page because every page already
              opens with `mx-auto w-full max-w-shell px-gutter`, and editing
              twenty of them to say a different number is twenty chances to
              miss one — the missed one then being the single screen that
              stretches to 1280px while the rest do not.

              The gutter stays on the pages. This wrapper adds no padding, so
              nothing is padded twice.
            */}
            <div
              className="mx-auto w-full flex-1 md:max-w-content"
              style={{ paddingBottom: "var(--tabbar-h)" }}
            >
              {children}
              <NoSnippet>
                <Footer />
              </NoSnippet>
              <ReviewPrompt game={await reviewPromptGame(reviewRead, locale)} />
              {/*
                THE LAWYER'S BANNER (Texty pro web 9.2–9.3), back with the
                first script that needs it — and only while that script is
                configured. With no container the site sets only necessary
                cookies and, per 9.1, shows no banner at all.
              */}
              {gtmId && <CookieConsent />}
              {gtmId && (
                <Suspense fallback={null}>
                  <SignUpEvent eventId={player ? registrationEventId(player.id) : null} capi={capiConfig() !== null} />
                  {/* user_id (the internal player id, never the email), login, cancellations, shares. */}
                  <SiteEvents userId={player?.id ?? null} />
                </Suspense>
              )}
            </div>

            {/* Phone widths only. On a desktop this would be a phone
                affordance pinned to the bottom of a large screen, miles from
                anything — the header's link row carries navigation there, and
                the two are mutually exclusive at every width. */}
            <NoSnippet>
              <NavPill />
            </NoSnippet>
          </SessionProvider>
        </LocaleProvider>
        {/*
          VERCEL WEB ANALYTICS — ALWAYS ON, OUTSIDE THE CONSENT GATE (2026-11-06,
          the owner's choice). It stores nothing on the visitor's device: no
          cookie, no local storage — page views counted by a same-origin script
          (`/_vercel/insights`). The banner above governs what DOES store
          something (GTM: GA4 and the Meta Pixel), and this does not. The
          published privacy policy does not name it; that is flagged in
          docs/REQUESTS.md, not edited here — the legal text is verbatim.
        */}
        <Analytics />
      </body>
    </html>
  );
}

/** The game the review sheet asks about, with its kick-off in the reader's language. */
async function reviewPromptGame(
  read: ReturnType<typeof pendingReview>,
  locale: Awaited<ReturnType<typeof getLocale>>,
) {
  const review = await read;
  return review ? { gameId: review.gameId, venue: review.venue, when: formatGameDateTime(review.startsAt, locale) } : null;
}
