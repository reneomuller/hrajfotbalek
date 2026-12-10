# CLAUDE.md — how this codebase works, and what it cost to learn

Phase 1 of Hraj Fotbal: a booking platform for pickup football in Prague, built
to replace a WhatsApp thread. Next.js App Router + Supabase (Postgres, RLS,
plpgsql RPCs) + Resend. Volt-on-black, mobile-first, three languages.

This file is for the next session. It is not a tour of the code — it is the
handful of rules that are load-bearing and the mistakes that were expensive.

## Before designing a surface, read `SCOPE.md`

`SCOPE.md` is the boundary of the v1.3 round: three requests refused with
reasoning, seven items quarantined behind backend capability they do not have,
eleven more out of scope for Phase 2, and the rule that this is a front-end
round — no new entity, no new foreign key, no new account state, no schema
migration.

It exists because the failure it prevents has already happened once. The
pipeline's `analyze` document is the raw design brief, which is the *input*
that produced contract v1.3 rather than the output of adjudicating it. A plan
generated from the brief alone faithfully rebuilds decisions that were
overruled and schedules work that was explicitly deferred, and nothing about
the result looks wrong — it looks like a thorough plan. **Contract v1.3
(`8ffe390`, rulings A–P) wins wherever the two disagree.**

The specific trap most likely to catch a later session: ruling O says a
cancellation refunds **in kind**, and only the credit half exists. `refundAs`
is `"credit"` and there is no cash-refund path anywhere in the system. Reading
"in kind" as a specification produces a cash-out feature that the quarantine
explicitly defers.

## Every request the owner has made is in `docs/REQUESTS.md`

One numbered row each, with a status: shipped, built-but-dormant, partial, open
or declined-with-the-reason. **Every round updates it, and every end report
closes by quoting its OPEN and BUILT-DORMANT rows verbatim.**

It exists because things the owner asked for keep ending up *shipped and
invisible* — Google sign-in and the pass-tier links still wait on a step only
he can take, and a feature that is finished and dormant looks exactly like a
feature that was never built. The `BUILT-DORMANT-ON-<step>` status names the
step.

**A DORMANT OR OPEN ROW IS NEVER ECHOED; IT IS RE-VERIFIED BEFORE IT IS
PRINTED** (round 12). "Still blocked" copied from last round is a claim about
the past wearing the present's clothes. Checking found two rows that had
silently come true: the Stripe booking link had been set in Vercel, and the
cover-photo migration had been applied — both reported as blocked the round
before. Verify a variable with `vercel env ls production`, a migration by
querying the live catalog, and a grant by evaluating it on production under a
real identity.

The other thing it prevents is a request being asked a fifth time. `/admin`
against `p14` was, which is what produced the file.

## The rules that are not negotiable

**Every state transition is a `SECURITY DEFINER` plpgsql RPC** with
`search_path = ''` and schema-qualified references. There are zero direct
client writes to any state-bearing table, and `service_role` deliberately has
no UPDATE on `bookings` — the E2E suite discovered this the hard way when it
tried to fake an elapsed grace window and got a silent permission error.
Authorization lives *inside* the function, not in the route that calls it: a
route guard is skipped by anyone using curl.

**Copy lives in `lib/strings.ts`.** No user-visible string appears in a
component. Czech and Russian are partial overlays merged onto the English table
(`lib/i18n/`), so a missing translation renders English rather than a blank —
and a test walks every player-facing key to catch the ones that were forgotten.

**Colour, type and spacing come from `tailwind.config.ts`.** No inline hex in
`app/` or `components/`. The OG card and the PWA icons read the token table at
build time rather than repeating the values, so a theme change moves them too.

**Money is Czech in every language.** CZK, `QR platba`, `variabilní symbol`.
The player is about to open a Czech banking app and the words have to match it;
a translated reference field is a payment that arrives unmatched, which is the
one failure here that costs manual reconciliation to undo.

**Policy windows are values in `lib/policy.ts`, never branches.** A v2 policy
is a bump to that file plus a new `policy_version` stamp.

## Lessons, in the order they hurt

**The magic link is the least reliable part of the system, and it always will
be.** PKCE stores its verifier in a cookie scoped to the browser that requested
the link. Mail apps — WhatsApp, Instagram, several Android clients — open links
in an embedded browser with a different cookie jar, so the exchange dies with
"code verifier not found in storage" on a link that looks perfectly normal.
Two mitigations shipped: the callback accepts `token_hash` (stateless) as well
as `code`, and `/login` offers a six-digit code via `verifyOtp`. Both need the
Supabase email template to emit the right placeholder — see
`AUTH_EMAIL_TEMPLATE.md`. If login "randomly" fails for one person, this is why.

**Supabase's redirect allow-list fails silently.** A `emailRedirectTo` that is
not allow-listed does not error; it redirects to the project Site URL instead,
where nothing exchanges the credential. The user ends up authenticated at the
auth server holding no session cookie. `NEXT_PUBLIC_SITE_URL` and the dashboard
entry must agree exactly.

**Supabase grants nothing by default here.** Auto-expose is off and auto-RLS is
on, so a migration that creates a table and forgets to `GRANT` to `anon` /
`authenticated` produces reads that return empty rather than erroring — which
looks like missing data, not a missing grant. Every migration that permits a
read must say so explicitly.

**`aclitem` lowercase `d` is DELETE; uppercase `D` is TRUNCATE.** An ACL
reading `service_role=Dxtm` looks like it includes DELETE. It does not. This
cost a debugging session on the seed reset.

**A `count(*)` probe can pass without running the thing it probes.** The shared
SQL test helper wrapped a call in `with _p as (…) select count(*) from _p`.
`count(*)` never reads a column, so the planner pruned a non-volatile function
call out of the plan and the privilege check never ran — the probe reported
success where a direct call was denied. `count(_p::text)` forces evaluation.
Wrapping the cast in a subquery is *not* enough; the pruning moves up a level.

**A Server Component may not set a cookie, and the payment page learned it the
expensive way.** `cookies().set()` throws `Cookies can only be modified in a
Server Action or Route Handler` — so a cookie write belongs in an action or a
route, never in a render. Round 26 moved `rememberPendingPurchase` into
`/payment/checkout`, which is a page, because under pay-first the id worth
stashing is the Stripe SESSION id and that only exists after the session is
created — during the render. **Every single-game checkout 500'd on production
while the pass rail worked perfectly**, because the pass stash is written by
`app/pass/actions.ts`, a Server Action. `pendingPurchaseCookie.ts` states the
rule in its own doc comment; the code that broke it was written the same day.
The fix deleted the stash rather than relocating it: Stripe substitutes the
session id into `return_url`, so the return page is handed the exact identifier
by Stripe itself.

**When a runtime failure has no log, look in the database for how far the
request got.** `vercel logs` carries only a few minutes and held nothing but
cron. Two `cs_live_` rows sat in `checkout_sessions` at status `open` — created
and registered, then nothing — which pinned the throw to the line after
`open_checkout` without reproducing anything.

**Not using a column is not the same as not selecting it.** Round 26 stopped
READING `is_pending` and left both roster selects asking for it, then handed
over a cleanup script that drops it. Running that script would have made
PostgREST error on both reads — and both call sites answer an error with
`return []`, so **every lineup on the site would have rendered empty**,
silently. Same family as the missing-GRANT trap: a read that returns empty
looks like missing data, not like a missing column. **A column drop and the
selects that name it must ship in one change**, and the order is then DEPLOY
FIRST, THEN MIGRATE — the opposite of an additive migration.

**`app_capabilities()` IS RESTATED IN FULL BY EVERY MIGRATION THAT TOUCHES IT,
so applying migrations OUT OF DATE ORDER silently drops flags.** Found on
2026-09-13: production returned `adminRemoveCover: true` and **no `venueMapUrl`
at all**, while `venues.map_url` and both four-argument venue writers were
present and correct. Round 31's `20260913100000` had been applied FIRST and
round 30's `20260912100000` second, and the older file's list overwrote the
newer one. Nothing read that flag, so nothing broke — the next one will, and the
only way to notice is to diff the live jsonb against the newest file. **Every
new migration's list must be a superset of what is LIVE, not of what the
previous file says**, which means probing before writing it.

**THE PRICE IS A FUNCTION OF THE DURATION, NOT A NUMBER** — `price_for_duration()`
in SQL, `lib/games/price.ts` in TypeScript: ~~60 minutes is 150, everything else
is 180~~ **since round 40 every length prefills one Credit's price (180), and the
SQL function CALLS `credit_seat_price_czk()`** — the owner removed the 150 CZK
hour; the standard game is 90 minutes at 180. That is deliberate design against the copy problem rather than a
feature: round 35 v2 audited a FLAT price and found it in four places, one of
them inside a CHECK constraint. **A constant invites a copy; a function of
something else has to be called.** Both game writers derive the stored price and
the admin form's price field is read-only, so no caller can put a game and its
price out of step.

**~~A CREDIT BUYS A 90-MINUTE SEAT. A 60-MINUTE GAME IS ONLINE-ONLY~~ — RETIRED
IN ROUND 40: a Credit pays for a game of any length** (the terms say 1 Credit = 1
place; `credit_seat_minutes()` and `gameTakesCredit()` are gone). What follows
is history —
`credit_seat_minutes()`. Neither credit control RENDERS on a short game (not
disabled: a greyed-out credit button asks a question the screen cannot answer),
`create_booking_internal` applies nothing, and `add_guests_with_credit` refuses
by name. **`credit_seat_price_czk()` (180, the ledger nominal) and
`price_for_duration(90)` (180, what a card pays) are the same number and are
deliberately two functions** — `lib/games/__tests__/price.test.ts` asserts the
coincidence so the day it ends is a decision rather than a silent data change.

**A FIXTURE WITH NO DURATION IS A 60-MINUTE GAME** ~~AND TAKES NO CREDIT~~ (it
takes one since round 40). Six SQL
suites and the seed asserted credit behaviour on duration-less games and all of
them broke at once. `createScratchGame` now defaults to 90; a spec that wants the
short game asks for it.

**pgTAP LIVES IN `public`, AND TWO CONFORMANCE SCANS WERE READING IT AS OURS.**
`create extension pgtap` adds several hundred helpers there; "no SECURITY INVOKER
function writes state" listed the whole of pgTAP the moment the local stack was
rebuilt with it installed. Both scans now filter on `pg_depend` extension
ownership. **They were only ever correct by accident of where the extension
happened to live.**

**THE GAME COSTS 180 AND THE PRICE LIVES IN ONE PLACE PER SIDE** —
`public.credit_seat_price_czk()` in SQL, `PASS_REFERENCE_PRICE_CZK` in
TypeScript, SQL being the authority. **The round-35-v2 audit found FOUR copies**,
and the one worth remembering is `pass_tiers_credited_rule`: a CHECK constraint
that spelled the price as a literal. A literal in a constraint does not fail
when the price moves — it fails the next time somebody INSERTS, naming a
constraint rather than a price. It now calls the function, which is legal
because the function is IMMUTABLE, **with the cost that Postgres does not
re-validate existing rows: a future price move must update `pass_tiers` in the
same migration.** `lib/pass/__tests__/seatPrice.test.ts` sweeps for a fifth copy
on every run.

**A SPEC THAT PASSES ON A SUSPENSE FALLBACK, AND A SPEC THAT READS PIXELS NEXT
TO A RING, ARE THE SAME MISTAKE.** `crop-truth.spec.ts` compared a screenshot of
the crop WINDOW against the card, and the window carries a `ring-2` with an
offset over a dimmed copy of the same photograph — so a sample near its edge
lands on the ring, the dim layer, or the crop, depending on a device pixel.
Three insets were tried and each moved which edge misread. **A reading that
cannot be trusted cannot be evidence.** The proof now rests where it belongs:
the card's pixels against SENTINELS in the marked image, each 150px thick so no
amount of edge noise can reach them, plus zero magenta anywhere.

**A CREDIT BUYS A SEAT, FLAT — `credit_seat_price_czk()` IS 150 AND THE GAME'S
PRICE HAS NOTHING TO DO WITH IT** (owner's ruling, round 35). Card payments
still charge `games.price_czk`; every CREDIT path debits `150 × seats`. Two
consequences that are not obvious and cost a round to find:

* **Partial credit in crowns no longer exists.** A seat is covered by a whole
  credit or not at all, so a ONE-SEAT booking with any credit is fully paid and
  the "applied credit, money still owed" state can only occur on a PARTY. Four
  SQL suites asserted the old shape; two had to become parties of two.
* **A balance under one credit is inert.** It buys no part of a seat and stays
  in the wallet. Production holds 270 CZK like that across three players.

**AND "CAN THIS WALLET PAY" WAS ASKED IN THREE PLACES, TWO OF THEM IN CROWNS** —
`create_booking_internal`, `PaymentMethodChoice`'s disabled radio, and
`createBookingAction`'s POST guard. A gate and a debit that ask different
questions produce "Not enough credit" on a booking the RPC would have accepted.
**If you change what a credit costs, grep for all three.**

**CREDIT AMOUNTS NEVER RENDER AS CZK on a player surface** — balances, costs,
arithmetic. Card prices in crowns are fine; a credit-denominated amount wearing
crowns is not. Enforced by a table walk plus a rendered crawl, both in
`vocabulary.test.ts` / `vocabulary.spec.ts`, admin exempt.

**THE ADMIN COUNTED BOOKING ROWS WHERE EVERY PLAYER SURFACE COUNTS SEATS**, in
THREE places — `countActiveBookings` (the games list and the game page's
`{booked}/{capacity}`) and a query of its own in `dashboard.ts`. A booking with
two guests read as 1, and house guests on the game were not rows at all. They
all go through `game_seats_taken_many()`, which WRAPS `game_seats_taken` rather
than mirroring its arithmetic. **One counter, and it lives in SQL.**

**A GLYPH WHOSE SHAPE IS THE MESSAGE MAY NOT BE LEFT TO FONT FALLBACK.** The
dropdown cue shipped as `▾` (U+25BE) and rendered as a small blob on this
product's type stack — several fallback faces draw that codepoint tiny and
nearly round, so the universal "this opens" cue read as a dot. Draw it: an
inline SVG is the same two vectors everywhere. The same applies to `▾` on the
admin venue disclosure, which is next in line. **And assert it by decoding, not
by markup** — "there is an SVG" would have passed for the character too; count
lit pixels per row and require the top to carry more than the bottom.

**THE PLAYER SAYS "CREDITS"; ONLY THE DATABASE AND THE ADMIN SAY "WALLET".**
Round 34 made this a law with two tests, and enforcing it found the word in
**twenty** English keys and thirteen to fifteen in each of Czech, Russian and
Ukrainian — the cancel copy, the top-up page, the pass lede, the toast, the
FAQ, the Stripe line item and three email templates. `credit_ledger` keeps its
name and so does `admin.balanceLabel`. The two tests are deliberately both:
`lib/i18n/__tests__/vocabulary.test.ts` walks every KEY, including ones only an
error path renders; `e2e/vocabulary.spec.ts` crawls eight pages in four locales,
because a table walk cannot see a word hardcoded into a component. **When one
concept has two names, delete the second KEY rather than retranslating it** —
`addGuests.payCredit` is gone and the panel renders `booking.payWithCredit`, so
the two surfaces cannot drift without somebody deliberately adding a key back.

**A SURFACE HAS NO ASPECT IF ITS HEIGHT IS CONTENT-DEPENDENT, and three rounds
of crop fixes died on that.** The venue photograph feeds the games-list card
AND the detail hero. The card is a fixed 159px tall, so its aspect moves only
with the viewport. **The hero is padding plus CONTENT** — a venue name that may
wrap, badges that may not be there — so two games on the SAME deploy at the
SAME width render 390x235 (1.658) and 390x208 (1.875). Every round measured one
game's hero, got one number, pinned the crop constant to it, and the next
fixture rendered differently, which is why each fix "worked" and the product was
still wrong. **Before pinning a crop to a surface, measure it on more than one
row of real data.** The crop is now pinned to the CARD (`1600x740`), and the
hero is asserted only to be NARROWER than the frame — the property that means
`object-cover` trims its sides and never the goalposts.

**AND "THE CARD IS A FIXED HEIGHT" WAS ITSELF THE NEXT TRAP** (2026-11-16) —
**the fix below shipped and was REVERTED the same day** ("phone shows up
incorrectly now", the owner, on his phone; not reproduced in emulated Chromium —
suspect iOS Safari and `aspect-ratio` on an absolutely positioned box). The
card is back at `bd318aa`. **THE SECOND ATTEMPT LEFT THE LAYOUT ALONE**: a lighter
foot, a venue photo CENTRED (a computer shows the frame's middle band), and the
crop window outlining that band (`ComputerBand`, from the measured
`VENUE_WIDE_CARD`). It was proved on SEVEN engine/device setups, WebKit
included, with a temporary config listing `devices[...]` projects — do that for
anything visual. Two harness traps it surfaced: WebKit loses the upload race if a
spec leaves the page when the window closes (wait for `image_path` in the
database), and Playwright's Firefox pushes a captured drag the WRONG way once the
pointer leaves the window (keep drags inside it). A
fixed height means the aspect moves with the WIDTH: right at 390, and 676x161
on a laptop, where the card showed the lower half of the frame, enlarged — the
owner: "it also shows up differently on phone and pc". And the crop window
showed the photo at full brightness while the card blacked out its bottom
third. Now the card draws the photo in a box of the frame's own shape,
top-anchored, is never shorter than the frame's LIT 70% (`aspect-[1600/518]`,
tied to `CardPhotoScrim`'s `to-70%`), and the window draws the card's
darkening (`CardPhotoScrim`, one component, three surfaces). Holding the WHOLE
frame instead made a 412 phone's cards 10px taller for nothing but ink, and
`games.spec`'s "three whole cards and a fourth started" caught it.
`e2e/card-frame.spec.ts` measures four widths; `crop-truth` decodes two.

**And a crop test that compares two constants can never fail for the reason you
care about.** `crop-frames.spec.ts` compared the constant to a rendered box and
passed for three rounds while the wrong surface was being measured.
`e2e/crop-truth.spec.ts` imports no constant at all: it frames a marked image,
reads colours out of the crop window, saves, and reads colours out of the card
as served. Keep that shape for anything claiming what-you-see-is-what-you-get.

**`X or true` IS FOLDED AWAY, AND THE CALL INSIDE IT NEVER RUNS.** The
`duration_pricing` drill wrapped its edit as `(select admin_update_game(...)) is
not null or true` -- a shrug at the return value -- and Postgres constant-folds
the expression to `true` without evaluating the left side. The update did not
execute, and the price the assertion then "confirmed" was the one the CREATE had
already written, so the drill passed while testing nothing. **Same family as the
`count(*)` probe above**: an assertion that can pass without running the thing it
probes. Anything with a side effect gets its own statement.

**A SUBSTITUTION CAN LAND IN A FUNCTION NOTHING CALLS.** Round 35 v5 substituted
its price derive into `admin_update_game`, the seven-argument legacy function;
every edit in `app/admin/games/actions.ts` goes through `admin_update_game_v2`,
the thirteen-argument overload. The migration applied, the verification block
found its text, the drill drove the legacy function and passed -- and the product
behaved as though the round had never shipped. **Postgres overloads by argument
list, and `pg_proc` will happily hold two functions with one name and opposite
behaviour.** Before substituting into a writer, check which overload the app
imports; and pin the other one as an ABSENCE so the two cannot silently diverge.

**THE FUNCTION RAN IN WASHINGTON AND THE DATABASE IS IN IRELAND.** For every
round before 37, `x-vercel-id` read `fra1::iad1` — served from Frankfurt,
EXECUTED in Virginia — while Supabase is `aws-0-eu-west-1`. A page makes 10-17
database round trips and every one of them crossed the Atlantic twice. One line,
`"regions": ["dub1"]` in `vercel.json`, took the home page's TTFB from a 1.40s
median to 0.37s. **`x-vercel-id` is `<edge>::<function>` and only the second
half matters** — the first is where the request landed, not where it ran, and
reading it as "we are in Frankfurt, we are fine" is how this survived 36 rounds.

**`supabase.auth.getUser()` IS A NETWORK CALL, AND SO IS EVERY READ THROUGH
POSTGREST.** Counting them is the measurement that matters, and they are
countable: `docker logs supabase_kong_hrajfotbalek` lists every `/rest/` and
`/auth/` request the local stack answers, so a spec can navigate and diff the
log. That is how round 37 found `app_capabilities()`, `site_settings` and
`cancellation_refund_cutoff_hours` firing once per navigation on all five
journeys.

**A CACHE OVER A CAPABILITY FLAG MUST NOT OUTLIVE THE OWNER'S PATIENCE.** The
whole capability mechanism exists so that applying a migration by hand turns
features on; a cache that holds `false` turns that ritual into "it didn't work".
`lib/db/stableRead.ts` caps every shared read at SIXTY SECONDS, keys it on the
build id so a deploy busts it outright, tags it so a writer can expire it, and
caches a `false` no longer than a `true`. All four are asserted in
`lib/db/__tests__/stableRead.test.ts`, because raising a TTL is a one-character
edit whose cost appears only the next time somebody applies a migration.

**`next/image` CANNOT FETCH THE LOCAL SUPABASE STACK, EVER.** The optimizer
refuses any upstream that resolves to a private IP — an SSRF guard — and reports
it to the browser as `400 "url" parameter is not allowed`, which names the
remote-pattern allow-list when the allow-list is not the problem. Three attempts
at naming the host, the port, and then any host at all failed identically. It is
off outside production (`images.unoptimized`), which is why local behaviour is
unchanged and why no spec exercises the optimizer path.

**A LAYOUT'S AUTH CHECK DOES NOT GATE ITS PAGE.** The App Router renders a
layout and its page IN PARALLEL, so `requireAdmin()` in `app/admin/layout.tsx`
redirects while the page's service-role read is already streaming. Found on
production on 2026-11-08: a signed-out `curl /admin/games` carried every game
row behind the `NEXT_REDIRECT`. **Every admin page calls `requireAdmin()`
itself, before it reads** — `lib/auth/__tests__/adminPagesGuarded.test.ts`.

**A GRID WITH NO COLUMN TEMPLATE SIZES ITS ONE TRACK TO ITS WIDEST ROW.** The
rebuilt dashboard's `grid lg:grid-cols-5` had nothing below `lg`, so at 390px
the implicit track was `auto` and a row that would not wrap pushed the page 2px
wider than the phone. `grid-cols-1` is `minmax(0, 1fr)`, which cannot grow.
`e2e/admin-rebuild.spec.ts` checks every admin page at 390px.

**AND A PARALLEL BUILD'S WORKTREES LIVE INSIDE THE REPO**, under
`.claude/worktrees/` — so the unit runner collected five copies of the suite
(15,471 tests) until `vitest.config.ts` excluded the folder.

**AND `next/image` IS LAZY BY DEFAULT, WHICH IS WRONG FOR THE TOP CARD.** The
first game card's photo is the Largest Contentful Paint on both the home page
and the games list, and moving from `<img>` to `<Image>` silently made it
lazy-loaded. Next says so in the dev console — "detected as the Largest
Contentful Paint. Please add the loading=eager property" — and that line is the
only thing that catches it. The list passes `priority` for index 0 of day 0.

**A `loading.tsx` IS NOT DECORATION; IT IS WHAT `<Link>` PREFETCHES.** Automatic
prefetch on a dynamic route caches only as far as the nearest loading boundary,
so a route without one cannot paint anything until the server answers. Measured
on production: `/pass` took **828ms** from tap to its first pixel and **47ms**
after the boundary was added. **And `next dev` disables prefetch entirely**, so
this can only be measured on a deployed build — a local run shows zero prefetch
requests and proves nothing either way.

**A SKELETON MAY NOT CONTAIN THE REAL PAGE'S COPY.** Round 37's first
`app/loading.tsx` printed the hero's own headline, and `home.spec.ts` immediately
measured THAT h1 and reported "Play football." wrapping in 0px of available
width. It is the `cutover.spec.ts` trap from the other side — there a spec
asserted on a fallback's content, here it measured before the fallback had gone.
**Adding a loading boundary also makes `page.goto` resolve while the skeleton is
up**, so every spec on that route must wait for something only the real page
renders.

**AND A TAP THAT DOES NOTHING FEELS BROKEN NO MATTER HOW FAST THE PAGE IS.**
`e2e/tap-feedback.spec.ts` presses a control and decodes the pixels under the
thumb until they move. The bottom nav answered in 40ms, the booking confirm in
26ms, and the GAME CARD — the most-tapped control in the product — produced no
visible change at all. **Measure it by decoding, not by looking for an `active:`
class**, which passes for a rule that never matches; and sample a SMALL
rectangle, because the screenshot's own cost is the instrument's resolution.

**A PRICE CHANGE CAN WALK A ROW OUT THROUGH A CEILING SOMEBODY ELSE WROTE.**
The 15- and 20-game passes could not be bought while 5, 8 and 12 could:
`credit_topups.amount_czk` was capped at 2000 CZK — bounds written for a
HAND-ENTERED top-up, where a typo of 20000 must not become an obligation — and
round 35 v2 priced those two tiers at 2241 and 2772. **The split between the
working and the failing tiers was exactly the ceiling.** The rows were fine;
nothing about them was malformed. **When one row of a set fails and the rest of
the set works on the same code path, diff the ROWS against every bound the write
path crosses, not the code.**

**AND THE GUARD SAID SO ITSELF, IN A COMMENT.** `create_pass_topup` carried "the
same 50–2000 bounds the ordinary path enforces. A tier priced outside them would
be a tier nobody could pay for" — right about the consequence, wrong about which
side should move. A comment that describes a failure mode is a bug report
nobody filed.

**"THE DISPLAY RENDERS IT" IS NOT "IT CAN BE BOUGHT".** Round 35 v2's end-state
check verified that `/pass` shows all five prices and all five discounts on
production. That was true throughout, and the tiles were never what was broken —
**the purchase path applies validations the display does not**, so a surface
check can pass on a feature that has never once worked. The 20-game pass was
priced at 2300 on the day it was created and had therefore been unsellable for
its entire six-week existence, with zero rows in `credit_topups` to show for it.

**A FIXTURE REACHES FOR THE CHEAPEST ROW, SO PER-ROW FAILURES ARE INVISIBLE.**
Every pass suite exercised one tier and it was always one of the three under the
ceiling. Anything driven by a table now loops over THE TABLE rather than over a
list — `supabase/tests/pass_tiers_payable.sql` and `e2e/pass-tiers.spec.ts` — so
a sixth tier is covered the day it is inserted and not the day somebody
remembers. **Both were verified by reintroducing the bug and watching them
fail**, which is the only thing that proves a regression guard guards anything.

**AN UNRECOGNISED ERROR CODE BECOMES "SOMETHING WENT WRONG. PLEASE TRY AGAIN."**
`AMOUNT_OUT_OF_RANGE` was raised correctly from the first day and was missing
from `KNOWN_CODES`, so it fell to `UNKNOWN` and the player was told a transient
fault had occurred and invited to retry — the one action guaranteed not to help.
**Every code an RPC can raise belongs in `KNOWN_CODES`**, and a refusal by rule
should never say "try again".

**AND `npx supabase db reset` DROPS pgTAP**, because the extension is installed
by hand rather than by a migration. `notifications.sql` then fails with
`function plan(integer) does not exist`, which reads like a broken suite.
`create extension if not exists pgtap` puts it back.

**A form that closes itself on submit hides its own error.** `ChangeNameForm`
called `setOpen(false)` in `onSubmit`, so a refused rename unmounted before the
action answered and the admin saw nothing — not the old name, not a reason.
Close on the SERVER's next render, or do not close at all.

**Client-state success markers do not survive `revalidatePath`.** Anything
rendered from a `useActionState` result (`confirm-result`, `settle-done`,
`game-form-saved`) can be unmounted by the re-render before it can be observed.
Assert on what the server renders next, or on the database.

**Server actions are cancelled by navigation.** `click()` returns as soon as
the form is submitted; navigating immediately afterwards aborts the in-flight
action. Wait for the effect before moving on.

**A null `venue_id` made games unsaveable.** Every game created before the
`venues` table carried a null `venue_id`, so the admin edit form's picker
opened unset and the save was rejected before any RPC ran, while React's form
reset put the typed values back — which read as "the form silently does
nothing". Backfilled in migration 19.

**The event catalog is one CHECK, and it is easy to forget.** `events.event_type`
is constrained by `events_event_type_catalog`, a single `check (event_type in
(...))`. Any migration that emits a NEW event type has to widen it in the same
migration, and forgetting fails at the first *write* — not at the migration —
so the error names a constraint that has nothing to do with the feature. It has
been missed once already (migration 24 added the photo events and omitted the
top-up ones, so the first `create_topup` failed on the catalog). Postgres cannot
extend a CHECK in place: drop and re-add, restating the list in full. That
drop/re-add is **pre-approved** (2026-08-01) as long as the new list is a strict
superset.

**A REFUND THAT MIRRORS THE LEDGER MUST BE CAPPED BY WHAT THE ROW IS STILL
WORTH.** `cancel_booking` returned every `redemption` row a booking had written —
and `cancel_guests` had already refunded the guests' seats without touching
those rows. A party of three on three Credits, guests removed, then cancelled,
came back as FIVE (540 spent, 900 returned). Round 40 found it writing a drill,
not in production, where no guest has ever been removed. **The ledger records
what was spent, not what is still owed; a refund must read both.**

**EVERY CARD PAYMENT BUYS CREDITS (round 40, Obchodní podmínky 5.1).** A single
game is one Credit spent at once, so a refunded card payment is a CREDIT valid
`credit_validity_days()` (60) from the payment — never unexpiring money — and
every checkout carries the Credit summary above Pay and a required box. ~~The
waiver box~~ — **since 2026-10-28 the box is "Souhlasím s Obchodními
podmínkami", the owner's call against Obchodní podmínky 10.3**, which still
describes an express waiver at checkout. Recorded as `terms_at_booking`; older
purchases keep their `withdrawal_waiver` rows. The
legal documents live in `content/legal/original/` VERBATIM and a test fails on
any drift; the lawyer's `Texty pro web` file is an instruction list, recorded
row by row in `docs/REQUESTS.md` 367–382.

**A GUARD THAT ASKS ABOUT THE ROW AND NOT ABOUT ITS PARENT IS HALF A GUARD.**
Round 35 v2 fixed the game delete to count only `reserved`/`confirmed`
bookings — the right question about a booking — and never asked whether the
GAME was still ahead. Every game on production is past, so the guard blocked
every completed game (41 confirmed rows) and six "empty" ones held by legacy
`reserved` holds nothing can expire. Round 39 asks both. When a status test
looks right and the guard still fires, look one table up.

**A CACHE TTL RESTS ON A PROPERTY SOMEBODY WROTE DOWN, AND NOBODY CHECKED IT.**
`next.config.ts` kept optimized images for a year "because a venue's photo path
changes when the photo changes (the uploader writes a new object key)". It does
not: `set_venue_photo` writes `venues/<venue id>.<ext>` every time. So every
replaced venue photo kept its URL and production served the old one — the owner
reported it as "the change doesn't register", and it HAD registered (three
objects re-uploaded, `updated_at` moved on each). ~~Avatars were safe only
because they carry `?v=<updated_at>`.~~ **They were not** — only the account
page versioned them; rosters, avatar stacks, the public profile and the player
of the month passed no version and the admin passed `created_at`. A friend of
the owner's saw his OLD face everywhere while everyone else saw the new one:
the optimizer had cached his widths before the change and theirs after.
**Any image source must version its URL before it reaches the optimizer**;
every venue and profile photo now carries the storage object's own `updated_at`
(`lib/storage/photoVersions.ts`), and `e2e/venue-photo-replace.spec.ts` and
`e2e/avatar-replace.spec.ts` fail when it is removed.

**AND SUPABASE'S STORAGE CDN IGNORES THE QUERY STRING** (measured 2026-10-28: a
never-seen `?v=` answered `cf-cache-status: HIT`). So a version only helps if
the CDN is not holding the old bytes when the optimizer fetches the new
version — which is why `PhotoUpload` uploads with `cacheControl: "0"`. Objects
uploaded before that carry an hour of CDN caching until they are next replaced.

**A DOMAIN MOVE IS NOT FINISHED UNTIL SUPABASE'S SITE URL MOVES TOO.** Three
days after `www.hrajfotbal.com` went live, players browsing it kept "ending up
on the hrajfotbalek web": Supabase's Site URL still said
`hrajfotbalek-wlya.vercel.app`, and every auth email's link is
`{{ .SiteURL }}/auth/callback…`. `NEXT_PUBLIC_SITE_URL`, the og tags and the
app's own emails were all right — the one setting outside the repo was not.
The old production aliases now FORWARD to the new address (`lib/legacyHost.ts`,
first in `proxy.ts`), except `/api/`, because Stripe does not follow a redirect
to a webhook.

**A SIZE LIMIT BELONGS TO THE THING THAT IS STORED, NOT THE THING THAT IS
PICKED.** For ten weeks the photo picker refused any original over the bucket's
2 MB — but the original never leaves the phone; the crop does, at a few hundred
kilobytes — so four phone photos in five were turned away, and on the avatar the
refusal was `sr-only`: "it just glitches and jumps back to profile". The pick
limit is now 15 MB and the crop is shrunk to fit 512 KB. **And Safari cannot
WRITE WebP**: `canvas.toBlob(cb, "image/webp")` silently hands back a PNG, which
for a photograph is several times larger. `encodeWithinBudget` treats a produced
type that is not the requested one as "try JPEG".

**A TEST THAT LEAVES THE PAGE AS A CROPPER CLOSES CANCELS THE UPLOAD'S LAST
STEP.** The cropper hides before the upload ends, and the last step is the
server action that expires the cached versions. Navigating at once cancelled
it one run in three, and the next render kept the old version for its minute.
Wait for the `next-action` POST's response.

**THE EMAIL LANGUAGE LIVES IN THE AUTH USER'S METADATA, NOT IN A COLUMN**
(round 41). `email_locale` — chosen at signup, changed on the account page,
recorded from the browser at the next sign-in for older accounts — falls back to
`consent_locale` (round 40) and then English, in `lib/email/recipientLocale.ts`.
Metadata because it needed no migration and the feature had to be live with the
deploy; the cost is one lookup per email. Supabase's own templates read the same
keys as `.Data`, so a sign-in email and a booking email agree about the reader's
language.

**A SUPABASE EMAIL TEMPLATE IS VERIFIED BY THE LOCAL AUTH SERVER, NOT BY READING
IT.** The local stack runs GoTrue; pointing `supabase/config.toml` at a template
(`[auth.email.template.magic_link] content_path = …`), restarting, sending a real
OTP and reading the message back from the mail catcher
(`http://127.0.0.1:54324/api/v1/messages`) is the only way to know a Go template
renders — `eq` on a MISSING metadata key is a template error, which is why the
generated templates guard every read with `if`. Revert the config afterwards.

**A MISSING PAGE ANSWERS 200, TO EVERYONE, AND `notFound()` IN `generateMetadata`
NO LONGER CHANGES THAT** (re-measured 2026-10-28). Audit F10 fixed the game
page's status by calling `notFound()` in `generateMetadata`, "awaited before the
stream opens". On Next 16 metadata is streamed too: production returns **200**
for `/game/<missing>` and `/player/<missing>`, to a phone and to Googlebot alike
— a soft 404, the right page with the wrong code. Nothing leaks (the data
functions return null); what a spec can assert is the not-found PAGE, not the
status. Two specs failed on this since round 37 and were logged as product
bugs (row 347); one of them, "a checkout opened for a cancelled game", never
opened anything — the redirect simply arrived after `page.goto` resolved.

**A BUTTON THAT BECOMES A SUBMIT BUTTON DURING ITS OWN CLICK SUBMITS THE FORM.**
Remove credit had an arm-then-confirm pair rendered as `confirming ? <button
type="submit"> : <button type="button" onClick={arm}>` — unkeyed, so React
reused ONE element and flipped its `type` inside the click handler, and the
browser's default action for that same click was then "submit". Arming took the
Credits; confirming took them again. It looked right in every screenshot and in
the component's own comment ("refuses to be a submit button until armed"); only
reading the ledger back after the clicks showed two rows. **Key the two halves of
any arm/confirm swap apart**, and assert the arm click by its effect on the
database, not by what appears on screen.

**GOOGLE READS `data-nosnippet` ONLY FROM `div`, `span` AND `section`.** Round
43 put it on `<header>` to keep the nav out of the lines under the sub-links,
and it did nothing — silently, like every attribute a crawler does not know.
`components/seo/NoSnippet.tsx` is the only way to mark text; a test refuses the
attribute anywhere else. **And check it in a RENDERED page, as Googlebot**: the
raw HTML carries streamed content in hidden `S:` chunks outside every wrapper,
which React moves into place, so a `curl` both over- and under-reports.

## A migration's verification block may not write a row

**Effective 2026-09-12, after it cost a production cleanup.** A migration
asserts that the SHAPE it created exists — objects in `pg_proc`, columns,
constraints, grants, capability flags, and the RESULT of any backfill the
migration itself performs. It never inserts a fixture, never updates a row it
did not come to change, and never calls an RPC that writes.

**Behaviour is drilled in `supabase/tests/`, and that is not a style
preference.** `run.mjs` wraps every suite in `begin; … rollback;` BY DESIGN, so
a committing drill is structurally impossible there. A migration has no such
wrapper: `scripts/apply-migration.mjs` COMMITS.

**What happened.** Rounds 26–29 each ended with a behavioural drill — build a
fixture, exercise the new RPCs, assert the outcome. Every one was validated
inside a hand-written `begin; … rollback;`, so the fixtures vanished on every
test run and the pattern looked safe for four rounds. On 2026-09-12 round 29's
drill was applied to production and committed. It left:

* a venue and two games named `auto settle probe`
* two bookings against a **real player** — the drill picks the oldest
  signed-up account, which is the owner's
* a real **"You were marked as a no-show"** notification in his bell, because
  the drill called `mark_attendance`, which notifies
* two games' worth of inflated `games_played` and hours on his public profile
* 150 CZK of phantom money owed, inflating the admin's outstanding figure from
  1,780 to 1,930
* a `played` game the nightly sweep would have reported as needing attention
  **every night for ever** — permanent false news in the one channel built to
  mean "a human should look at this"

Two worse ones were still dormant when this was found and were rewritten before
they could be applied: round 28's public-profile drill **overwrote a live
player's `country`, `skill_level` and `positions` and then set them to NULL**,
and its ledger drill called `grant_credit` three times for real — +500, −200,
+10 — moving 310 CZK into a live wallet with real ledger rows.

**The tell, for next time:** if a verification block declares a variable to hold
a fixture id, it is a drill and it is in the wrong file.

## `.env.local` is production, and six runners read it

`SUPABASE_DB_URL` in `.env.local` points at the live database. Six things in
this repo read that file, and every one of them is a way to touch production
by accident:

`playwright.config.ts` · `supabase/tests/run.mjs` · `scripts/seed.ts` ·
`scripts/reset-platform.mjs` · the `scripts/*.check.ts` integration suite ·
`scripts/apply-migration.mjs`

The first five route through `lib/env/testDatabase.ts`, which refuses any
non-local host. **The sixth did not, and on 2026-08-10 it applied a migration
to production while being run as a local validation step.** It printed
`APPLIED` and named no host, so nothing in the output contradicted the
assumption that it was local. The migration was additive and reviewed and no
row changed, which is luck rather than design.

It now prints `TARGET <host>` before doing anything and refuses a non-local
database unless the invocation says `--production`. A FLAG, not an environment
variable: a variable exported once in a shell outlives the intention that set
it, and implicitness is what failed. The host rule is restated in the script
rather than imported — it is plain `.mjs` with no TypeScript loader — so
`LOCAL_HOSTS` there and in `lib/env/testDatabase.ts` **must change together**.

The guard has unit tests in `lib/env/__tests__/`, not under `scripts/`, because
the unit config excludes `scripts/**`.

**Before running anything that writes, check which database it resolves.** The
rule is mechanical rather than remembered, and that is the point.

## Migrations applied to production

The repo has held migrations that production did not, three times, and each
time the symptom looked like a broken feature rather than a missing schema:
`SETTING_KEY_UNKNOWN` read as "that setting does not exist", a stale
`pass_tiers` row read as a phantom 1-credit tier, and an absent
`set_venue_amenities` read as "we could not save that" because PostgREST
answers a missing function with a 404.

**Reconciled 2026-08-10** — all three are applied and verified on production:

| Migration | Status |
|---|---|
| `20260802200000_setting_games_per_week` | Applied, verified |
| `20260802190000_pass_tiers_from_five` | Applied, verified |
| `20260802210000_venue_amenities` | Applied 2026-08-10 |

**~~Outstanding, and it is DDL — round 12's~~ — APPLIED and verified
2026-08-21.** `create_booking` is at six arguments on production.

**~~Outstanding, and it is round 23's — but NOTHING BREAKS WITHOUT IT.~~ —
APPLIED and verified 2026-09-06**, by probing the objects rather than the
filename: `players_met` and `public_player_profile` are both in `pg_proc` and
`app_capabilities()` returns `playersMet: true`, so the new tile is on.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20260830100000_players_met.sql --production
```

~~It will read **zero for everyone** until somebody marks games played — 25
games on production have kicked off and are still `published` (ledger row 165).
The number will be honest; it will just be zero.~~ **AND IT NO LONGER READS
ZERO.** The played sweep cleared the backlog: **zero** kicked-off-but-published
games remain and 33 are `played`, so of sixteen players sampled on 2026-09-06
six carry a non-zero count, the highest being 3.

**Round 11's is applied and verified** (guests and parties), as is round 9's
cover-key migration — both re-checked against the live catalog on 2026-08-20
rather than carried forward on last round's word.

**~~Outstanding, and it is DATA rather than DDL~~ — DONE, verified
2026-09-06.** The venue separator moved from an em-dash to a bullet in the
fixtures and production has followed: **zero** rows carry the em-dash, and 7
venues plus 33 games carry the bullet. The statements are kept because they are
the shape any later fixtures-versus-production drift takes, not because
anything is owed:

```
update public.venues set name = replace(name, ' — ', ' • ') where name like '% — %';
update public.games  set venue = replace(venue, ' — ', ' • ') where venue like '% — %';
```

**~~OUTSTANDING AND IT IS A HOTFIX~~ — APPLIED, verified 2026-10-04** by its
objects: `manual_topup_min_czk`/`manual_topup_max_czk` are in `pg_proc` and the
`credit_topups` amount CHECK calls them. ~~two pass tiers cannot be sold until it is
applied.~~ Additive, idempotent, not deploy-first, order-free. It widens a
ceiling that made the 15- and 20-game passes unbuyable, moves the bound into one
IMMUTABLE function, and substitutes both top-up writers (RAISING rather than
overwriting if the expected text is absent). Validated against a **clean**
`supabase db reset`, which is the only way to prove a substitution met the text
it will meet on production.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20260918110000_pass_tier_ceiling.sql --production
```

Until it lands, `/pass` sells three of its five tiers and the other two answer
"Something went wrong."

**~~Outstanding~~ APPLIED, verified 2026-10-04 (`admin_create_game_v2` carries
the `ROUND 36` coalesce) -- round 36's one -- additive, idempotent, not deploy-first, and
order-free against everything below.** It reverses round 35 v5's price derive in
both game writers by substitution, and RAISES rather than overwrites if the text
it expects is absent. Applied twice against a clean local stack.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20260918100000_price_is_typed.sql --production
```

Until it lands, a typed price is accepted by the form and then overwritten by the
length on CREATE. The EDIT path already stores what it is sent -- round 35 v5's
substitution went into an overload nothing calls, which is the lesson above.

**~~Outstanding, round 35's one.~~ ROUND 35 v2 APPLIED FOUR, IN DATE ORDER, BY
ME** — on a one-time authorization the owner gave for that round only. **The
Oliver-applies rule stands.** The order mattered: `20260916100000` moves the
seat price to 180 and `20260915100000` creates it at 150, so the wrong order
silently reverts the price. Every file probes rather than asserts its
capability flags, so a partial state is safe; a wrong ORDER is not.

**~~Outstanding~~ APPLIED, verified 2026-10-04 (`credit_seat_price_czk` in
`pg_proc`) — round 35's one — the credits ruling.** Safe in either order
against round 34's and safe without it: everything it needs from that file is
created here too, guarded.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20260915100000_credits_are_seats.sql --production
```

**~~Outstanding~~ APPLIED, verified 2026-10-04 (`cancel_guests` in `pg_proc`) —
round 34's one — additive, safe in either order against round
33's.** It drops and recreates `checkout_outcome` (the return type gains a
column) and widens the event catalog by one.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20260914100000_cancel_guests.sql --production
```

**AND IT CHANGES HOW `app_capabilities()` ANSWERS, which closes the trap above.**
Every flag for an object the migration does not ITSELF create is now an
existence probe against `pg_proc` / `information_schema` rather than a hardcoded
`true`. Carrying the list forward by hand fixes the out-of-order case and leaves
a worse one — a later file claiming `playerNumbers: true` on a database where
that migration has not been applied, which is a flag lying about a column, and
both admin reads answer a missing column by rendering nothing. **Write new flags
the same way: assert only what this file creates, probe everything else.**

**~~Outstanding, round 33's two.~~ APPLIED and verified 2026-09-14** — probed by
their objects, not their filenames: `players.player_number` exists,
`admin_set_display_name` and `max_party_guests` are in `pg_proc`, and the three
flags are true. `venueMapUrl` came back with them.

**~~OUTSTANDING~~ APPLIED, verified 2026-10-19 — round 39's two** — probed by
their objects: `admin_delete_game` carries the `ROUND 39` status guard,
`venues.archived_at`, `admin_archive_venue` / `admin_restore_venue` and both
event types exist, and the live `app_capabilities()` matches the newest file's
28 flags exactly, all true. Additive, idempotent, not deploy-first,
order-free, each applied twice against a clean `db reset`. The deploy is safe
without them: the delete keeps its old guard, and the venue page keeps its old
Delete button until `app_capabilities()` says `venueArchive`.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261004100000_delete_game_obligations.sql --production
node scripts/apply-migration.mjs \
  supabase/migrations/20261004110000_venue_archive.sql --production
```

The first lets past, cancelled and empty games delete. The second adds
`venues.archived_at`, the archive/restore RPCs, two event types and the
`venueArchive` flag. **Its event-catalog block READS the live list rather than
restating it** — and its first draft read only the `ARRAY['a'::text…]`
spelling, so on its own second run it parsed the `'{a,b}'` spelling it had just
written as EMPTY and tried to rebuild the catalog with two types. Only the
existing rows violating that stopped the commit. Both spellings are parsed now,
with a floor that raises if fewer than thirty types come back.

**~~OUTSTANDING~~ APPLIED, verified 2026-10-19 — round 40's one, applied BY ME
on the owner's explicit instruction for this migration only ("also apply the
migration"); the Oliver-applies rule stands.** Probed by its objects: the four
policy functions answer 60/7/12/180, all seven rewritten bodies carry `ROUND
40`, `credit_seat_minutes()` is gone, `consent_records` has RLS with a read
grant and no write grant, and `app_capabilities()` returns 30 flags, all true.
Applied BEFORE the deploy, which was the point: The deploy's copy says 60 days, 12 hours and +7 days, and until the
migration lands the database still does months, 8 hours and no extension. The
old build is safe against the new database (it reads the cutoff from
`cancellation_refund_cutoff_hours()` and calls nothing the file removes), so
migration-first is the clean order. Additive in effect, idempotent, order-free
against round 39's two, validated against a clean `db reset`; `app_capabilities()`
is restated as a superset of the 28 flags live on 2026-10-19.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261019100000_credits_sixty_days.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-10-19 — round 40's second, delete an
account, applied by me on the owner's "go" for this migration.** Probed:
`players.deleted_at`, `delete_player_account` (no anon execute),
`account_deleted` in the catalog, 31 flags all true. Additive, idempotent,
order-free, NOT deploy-first: both buttons wait for `app_capabilities()` to
say `deleteAccount`, so the deploy is safe on its own. It restates
`app_capabilities()` as a superset of the 30 flags live after
`20261019100000` (31 with `deleteAccount`) and widens the event catalog by
`account_deleted`, READ from the live constraint.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261019110000_delete_account.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-10-28 — round 41's one, applied by me on
the owner's explicit instruction (he sent the command); the Oliver-applies rule
stands.** Probed: 33 flags all true, `games.game_number` an identity (production's
games are 1–3), `dismiss_notification` with no anon execute. Additive, idempotent,
NOT deploy-first, order-free; validated by a clean `supabase db reset` and applied twice. The
deploy is safe without it: game links stay `/game/<uuid>` and the bell keeps
only Clear all until `app_capabilities()` says `gameNumbers` /
`dismissOneNotification`.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261028100000_game_numbers_dismiss_one.sql --production
```

It adds `games.game_number` (backfilled in creation order, then an identity —
production's first game will be 1), `dismiss_notification(uuid)`, and restates
`app_capabilities()` as the 31 flags live on 2026-10-28 PROBED, plus its two
(33). `round41.sql` drills both.

**~~OUTSTANDING~~ APPLIED, verified 2026-11-06 — round 42's one, organizers and their photo, applied BY ME on the owner's explicit "Yes, apply both now"; the Oliver-applies rule stands.** Probed through the public API: `app_capabilities()` returns 35 flags, all true, and `game_organizer_profile` links game #14 to Artem — the backfill's one match. Additive,
idempotent, NOT deploy-first, order-free against `20261105100000` (each probes
the other's flag); applied twice against the local stack and drilled
(`organizer_player.sql`, 57/57 suites pass with both files). REWORKED before it
ever reached production (ledger row 423): `players.is_organizer`,
`admin_set_organizer` (logged as `organizer_granted` / `organizer_revoked` —
the event catalog widens by two, READ from the live constraint), the
`organizer_player_id` link that only an organizer may hold, and
`game_organizer_profile`. The deploy is safe without it: the game page shows
initials when the function is missing, and the admin form keeps its typed name
— and the player page has no Make organizer — until `app_capabilities()` says
`organizerPlayer`. It restates `app_capabilities()` as 35 flags, every earlier
one PROBED, and BACKFILLS: a game whose typed organizer name is exactly one live
player's nickname is linked to that player, who becomes an organizer.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261102100000_organizer_player.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-11-06 — round 42's second, removal with or without the Credit, applied in the same go** (`adminRemoveCreditChoice: true`).
Idempotent, NOT deploy-first, order-free against `20261102100000` (each file
probes the other's flag). It DROPS the one-argument `admin_remove_booking` and
creates the two-argument one with `p_return_credit default true`, so the live
build — which calls it with one argument — keeps refunding exactly as before;
the new dialog's switch appears only once `app_capabilities()` says
`adminRemoveCreditChoice`. A returned Credit now follows round 40's rules,
which this function had missed.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261105100000_admin_remove_credit_choice.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-11-06 — round 42's third, a venue's address** (for the game's story
image), on the owner's explicit "deploy and apply to prod": 36 flags, all true; `venues.address` readable. Additive, idempotent, NOT deploy-first, order-free; applied twice
locally and drilled (`venue_address.sql`, 58/58 suites). The deploy is safe
without it: the venue page shows the Address field only once
`app_capabilities()` says `venueAddress`, and the story leaves the line out.
It restates `app_capabilities()` as 36 flags, every earlier one probed.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261106110000_venue_address.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-11-08 — round 42's fourth, pitch costs and what each seat earned (the
admin rebuild, ledger rows 429–435; the code is deployed, `bnj3wlmvk`), applied BY ME on the owner's explicit instruction (he sent the command); the
Oliver-applies rule stands.** Probed through the public API as a signed-out visitor: 37 flags, all true, `pitchCosts` among them; the three pitch tables, `game_economics` and `set_pitch_season` all answer 42501. The live list was diffed against the file first: all 36 live flags kept. Additive, idempotent, NOT deploy-first, order-free;
applied twice locally and drilled (`pitch_costs.sql`, 59/59 suites). The deploy
is safe without it: every pitch, profit and break-even control waits for
`app_capabilities()` to say `pitchCosts`, and the seat bars draw one plain fill.
It adds `venue_pitch_costs` (800 summer / 1200 winter for every venue),
`pitch_settings` (winter) and `game_pitch_costs` — **none readable by anon or
authenticated, because `games`, `venues` and `site_settings` are**, so a column
there would have published the owner's margin — three admin writers,
`booking_seat_values` / `game_economics` (a seat valued at what was PAID), and
restates `app_capabilities()` as 37 flags, every earlier one probed. It
BACKFILLS every existing game at the current season's price.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261108100000_pitch_costs.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-11-16 — round 42's fifth, a game's pitch cost follows its venue until it is
played (ledger row 465), applied BY ME on the owner's explicit instruction (he sent the command); the Oliver-applies rule stands.** Probed: `reprice_unplayed_games` present and not API-callable, both writers reprice, zero unhand-typed games differ from their venue.
Idempotent, order-free after `20261108100000`; applied twice locally and drilled
(`pitch_cost_follows_venue.sql`, 60/60 suites). It REVISES the 2026-11-08 ruling
"each game keeps the cost it was created with": `set_venue_pitch_costs` and
`set_pitch_season` now reprice every game that has not FINISHED and was not
typed by hand (`reprice_unplayed_games`, internal). And it CORRECTS DATA ONCE:
every game not typed by hand — played ones included — takes its venue's current
price for the current season, which is what removes the 1200 placeholder from the
finances. No capability flag. Apply it with or before the deploy: the deploy only
changes the venue page's wording to describe the new rule.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261113100000_pitch_cost_follows_venue.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-11-16 — round 42's sixth, indoor or outdoor (ledger row 467), applied BY ME on
the owner's explicit instruction (he sent the command); the Oliver-applies rule stands.** Probed: 38 flags all true with `gameIndoor`, `games.indoor` readable, `set_game_indoor` not executable by anon. The live list was diffed against the file first: all 37 kept. Additive, idempotent, NOT
deploy-first, order-free against `20261113100000`; applied twice locally and
drilled (`game_indoor.sql`, 61/61 suites). It adds `games.indoor` (null until
said, readable like every other game column) and the admin-only
`set_game_indoor`, and restates `app_capabilities()` as 38 flags: the 37 live on
2026-11-16, every one PROBED (`pitchCosts` by its table), plus `gameIndoor`. The
deploy is safe without it: the game form shows the choice only once
`app_capabilities()` says `gameIndoor`, and the card draws no pill for a missing
column.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261116100000_game_indoor.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-12-01 — round 42's seventh, "how was the game?" (ledger row 473), applied BY ME on the owner's explicit instruction (he sent the command); the Oliver-applies rule stands.** Probed through the public API as a signed-out visitor: 39 flags, all true, `gameReviews` among them; `pending_game_review`, `submit_game_review`, `dismiss_game_review` and the `game_reviews` table all answer 42501. Additive,
idempotent, NOT deploy-first, order-free; applied twice locally and drilled
(`game_reviews.sql`, 62/62 suites). Live list diffed first: production returned
the 38 flags of `20261116100000`, all true, and this file restates all 38
PROBED (`gameIndoor` by its column) plus `gameReviews` — 39. It adds
`game_reviews` (one row per player per game: a 1–5 rating and an optional
comment, or neither when the prompt was closed; **no anon or authenticated
grant at all** — the admin reads it through the service role),
`pending_game_review(window_days)` (the caller's LATEST finished game only),
`submit_game_review` and `dismiss_game_review`, both refusing a player who did
not hold a place in a finished game. The deploy is safe without it: the sheet
and the admin's reviews panel wait for `app_capabilities()` to say
`gameReviews`.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261201100000_game_reviews.sql --production
```

**~~OUTSTANDING~~ APPLIED, verified 2026-12-07 — round 43's two, applied BY ME on
the owner's explicit instruction (he sent each command); the Oliver-applies rule
stands.** Probed through the public API as a signed-out visitor after each:
41 flags, all true, `recurringGames` and `gameBots` among them; `games.series_id`
readable; `game_bots`, `set_game_bots`, `set_game_recurring` and
`extend_recurring_games` all answer 401 to anon; the roster view and the profile
RPC still answer. The code was deployed first (`c5f131a`, deployment
`4wtih69ba`), which is the safe order for both. Both additive,
idempotent, NOT deploy-first, order-free against each other (each probes the
other's flag), applied twice against a clean `db reset` and drilled
(`recurring_games.sql`, `game_bots.sql`; 64/64 suites). Each restates
`app_capabilities()` as the 39 flags live on 2026-12-01, every one PROBED
(`gameReviews` by its table), plus the other file's flag probed and its own —
41 with both. The deploy is safe without either: the Weekly box, the Bots
selector and the − count + stepper wait for `recurringGames` / `gameBots`, and
the cron skips the extension call.

```
node scripts/apply-migration.mjs \
  supabase/migrations/20261207100000_recurring_games.sql --production
node scripts/apply-migration.mjs \
  supabase/migrations/20261207110000_game_bots.sql --production
```

The first adds `games.series_id` / `games.recurring`, `set_game_recurring`,
`extend_recurring_games` (the five-minute cron calls it) and the internal
`extend_recurring_series`, which inserts next week's copy — PUBLISHED, with a
`game_published` event on the `recurring` rail — while it is within
`recurring_horizon_days()` (8, `policy.schedule.visibleDays`). The second adds
`game_bots` (no anon or authenticated grant; the service role reads it),
`set_game_bots`, the internal `trim_game_bots` and its two triggers, widens the
event catalog by `game_bots_changed` (READ from the live constraint), and
recreates `game_roster_public` with a fourth branch and `public_player_profile`
with a bot fallback.

When a UI failure looks inexplicable and the code reads correctly, check this
list before debugging the component.

## Bots are a display layer; the database never counts one as a seat

**Round 43.** `game_seats_taken()` counts REAL seats — bookings and house
guests — exactly as before, and every decision (capacity, fullness, the
waitlist, the admin's fill rate and finances, the checkout's own seat check)
rests on it. A bot exists only in `game_bots` and reaches the player through
`game_roster_public`'s fourth branch and `public_player_profile`'s fallback.
So the public count (seats + bots) and the admin's count (seats) DIFFER by
design, and a bot can never make a game full or block a booking.

The three-spot rule is enforced AFTER THE FACT, by triggers: `trim_game_bots`
runs after every booking insert or status/guest change and every
capacity/guest/status change on the game, and `set_game_bots` clamps what it
adds. Patching the capacity check inside `create_booking_internal`,
`set_game_guests` and `set_game_capacity` would have been three text
substitutions into functions that have each been substituted before — the
round-35-v5 "it landed in a function nothing calls" family. A trigger fires
whatever path took the seat.

**A bot's nickname is in the players' own format and unique against every
player and bot**, so it is never a tell and `/player/<nickname>` resolves
without a second route. The one gap: `complete_signup` checks uniqueness
against `players` only, so a newcomer CAN take a live bot's name — the profile
then answers to the real player first and the bot's roster link opens that
profile until the bot leaves with its game. Days, not a trap worth a signup
refusal; noted so the next session does not rediscover it.

**And a suite that reads a service-only table while acting as anon fails on
its own fixture, not on the product.** `game_bots.sql`'s profile assertion
read `game_bots` directly as a signed-out visitor; copy the facts into a temp
table (granted to anon) BEFORE switching roles.

## A weekly copy exists from the moment it could be seen, and no earlier

**Round 43.** `extend_recurring_series` takes the LATEST game of a series as
the template and inserts the next weekly occurrence only while it starts
before `now() + recurring_horizon_days()` — eight days, the players' view. So
a series never schedules months out, a game twelve hours away gets its copy at
once and a game tomorrow at 20:00 does NOT (its next week is 8 days and 4 hours
away — the suite's first fixture said "tomorrow" and created nothing). Weeks
already gone are skipped, never back-filled. The flag is stored on every game
of the series so that unticking it on ANY of them stops it. The five-minute
cron carries the extension (`/api/cron/played-now`), reported as
`recurringCreated` and never fatal to the sweep.

## A modal must be portalled, or the nav pill eats it

`z-50` is not an absolute rank. It is a rank WITHIN a stacking context, and
most page shells here are `<main className="relative z-10">` — which caps
everything inside them below the chrome that lives at the document root. The
nav pill is `fixed z-40` there, the claim bar `z-30`.

So the cancel dialog rendered at `z-50`, looked correct in a screenshot, and
was **unreachable**: `elementFromPoint` at the confirm button's centre returned
a nav-pill list item, and Playwright waited out its timeout on an element that
was visible, enabled and permanently covered.

**Any modal, dialog, sheet or popover renders through `createPortal` into
`document.body`.** Not for tidiness — it is the only thing that lets its
z-index compete with the chrome on equal terms. `components/CancelBookingForm.tsx`
is the worked example.

Diagnose this class with `document.elementFromPoint(x, y)` at the control's
centre rather than by reading the CSS: the answer names the element actually
on top.

## A SPEC THAT PASSES ON A SUSPENSE FALLBACK IS A SPEC THAT PROVES NOTHING

`cutover.spec.ts` waited for a heading reading "Upcoming games" on
`/football/games`. **The games page has had no such heading since round 23**,
which removed it on purpose; the only place that string still renders as an
`<h1>` is `GameCardSkeleton`, the Suspense fallback. So the assertion passed
only while the server was slow enough to paint a skeleton — and failed once it
was warm. It failed in two consecutive rounds' full runs, passed in isolation
every time, and round 33 wrote it off as flake.

**This is the `count(*)` trap in a different costume**: the probe reported
success without the thing it probed ever happening. Assert on something the
REAL page renders — `game-list`, not the fallback's heading.

Two wrong fixes went in before the diagnosis, and both are worth knowing.
**`waitUntil: "networkidle"` on that route hangs until the test times out** —
the list streams, so the network never goes idle. And the edit that rewrote the
comment block deleted the `page.goto` with it, which only an instrumented run
caught: `url about:blank`, a test asserting against a blank page. **When a spec
fails only in a full run and passes alone, print what the page actually
contains before theorising** — the answer was in one line of `body` text.

## The seed drifts, and the admin spec is the canary

`admin.spec.ts` "the player detail page shows history and marks a no-show"
fails after a long run of suites, times out with **no page actions in its
trace**, and passes again immediately after `npm run seed`. It has done this
twice.

It is not the harness and not the product: the specs create and destroy their
own data but the seed tableau accumulates state across many runs, and that spec
reads it. **When it fails, re-seed before investigating anything else.** A
trace with no page actions at all is the tell — the hang is in the scaffold's
direct-postgres helper, before the browser is ever asked to do anything.

## Strips are never generated and never committed

**THE OWNER'S STANDING RULE, effective round 27. It is absolute and it is not a
matter of judgement.** No strip generation, no strip persistence, no strip
commits — not at the end of a round, not "regenerated by the final suite", not
because the change was visual. Strips exist in future only when Oliver asks for
a specific one, by name.

**No spec may write an image into a tracked directory.** Nothing does now: the
103 `screenshot({ path: … })` calls that used to are gone, and
`docs/**/strips/`, `screenshots/`, `test-results/` and `playwright-report/` are
gitignored so a new one cannot quietly reintroduce the habit.

**The pixel-decoding specs stay, and they never touch the disk at all.**
Luminance floors, outline visibility and overflow geometry are real assertions
and several bugs were found only by them — the cover painting over the stats
numerals, the badge with almost no lit pixels. They work from an in-memory
buffer:

```ts
const png = PNG.sync.read(await page.screenshot({ clip: box }));
```

That is stronger than capturing to a temp file and deleting it, because there
is no file to leak on a failure path. **Keep this shape.** If a future spec
genuinely needs a file, it writes under `test-results/` — gitignored — and
deletes it on pass.

**No spec reads a committed baseline image**, and none should start. Every
decode computes from a fresh capture, so there are no baselines to maintain,
diff, or accidentally bless.

Why the rule exists: the strips were 227 tracked PNGs and about 350MB of
working tree, regenerated nearly in full every round because a screenshot is
never byte-identical twice. Each round therefore added its own copy of almost
every image to history — which is why `.git` reached 5.7GB, why a push takes
tens of minutes, and why two production deploys aborted mid-upload.

## Testing

Four suites, and they answer different questions:

- `npm run test:unit` — pure functions, no credentials, no network.
- `node supabase/tests/run.mjs` — SQL assertion suites: RLS, constraints, RPC
  authorization. Each wraps itself in `begin; … rollback;`.
- `npm run test:e2e` — Playwright against the real stack with the seeded
  database and `EMAIL_DRY_RUN` forced on. Specs build a disposable game and
  tear it down; they never mutate the seed tableau, because a suite that
  depends on how often it has been run fails in ways that cannot be reproduced.
- `npm run test:integration` — `scripts/*.check.ts` against the live database.

The E2E suite caches one session per player per run. Un-cached, it exhausts
Supabase's sign-in rate limit partway through and every remaining spec fails
with "Request rate limit reached", which reads exactly like a broken product.

## Things that look like omissions and are decisions

- **No service worker, no offline logic.** A stale cached roster is worse than
  a spinner.
- **No `ends_at` column**, and since 2026-11-09 the end MATTERS: a game is on
  until kick-off + `duration_minutes` (`gameEndsAt` / `hasFinished` in
  `lib/games/duration.ts`). Every list keeps a game until then, the card shows
  an orange "Playing now" pill while it is on, and `/api/cron/played-now`
  (every five minutes — Vercel Pro) marks it played at the final whistle.
  **The lists go by the clock, never by `status`**: the sweep can be five
  minutes late and the screens must not be. A null length is 60 minutes.
- ~~**Emails are English only.**~~ Since round 41 every email is in the
  reader's language, kept in the auth user's metadata — see the lesson above.
- **Waitlist is notify-all FCFS.** Everyone is told at once and the race is
  settled by `create_booking`'s capacity check. Ordered-priority is a v2
  candidate, to be revisited with real data.
- **The privacy page is a marked DRAFT.** Generated legal text that reads as
  finished is worse than an obvious placeholder, because it gets shipped.
