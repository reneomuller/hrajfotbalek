// How many players were asked "how was the game?" and how many answered.
// Read-only, through PostgREST with the service role, keys from the environment:
//
//   node --env-file=.env.local scripts/review-uptake.mjs
//
// "Asked" = held a reserved/confirmed place in a game that FINISHED on or after
// 2026-12-01 (the day the sheet shipped) and is a live signed-up account.

const get = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
const URL = get("NEXT_PUBLIC_SUPABASE_URL");
const KEY = get("SUPABASE_SERVICE_ROLE_KEY");
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const q = async (path) => {
  const r = await fetch(`${URL}/rest/v1/${path}`, { headers });
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status}`);
  return r.json();
};

const SHIPPED = new Date("2026-12-01T00:00:00Z");
const games = await q("games?select=id,starts_at,duration_minutes&status=in.(played,settled)&starts_at=gte.2026-11-28");
const finished = games.filter(
  (g) => new Date(new Date(g.starts_at).getTime() + (g.duration_minutes ?? 60) * 60000) >= SHIPPED,
);
const ids = finished.map((g) => g.id);
const bookings = ids.length
  ? await q(`bookings?select=player_id&status=in.(reserved,confirmed)&game_id=in.(${ids.join(",")})`)
  : [];
const players = await q("players?select=id&auth_user_id=not.is.null&deleted_at=is.null");
const live = new Set(players.map((p) => p.id));
const asked = new Set(bookings.filter((b) => live.has(b.player_id)).map((b) => b.player_id));

const reviews = await q("game_reviews?select=player_id,rating,comment");
const rated = reviews.filter((r) => r.rating != null);
const closed = reviews.filter((r) => r.rating == null);

console.log(`Games finished since 1 Dec:      ${finished.length}`);
console.log(`Players asked (held a place):    ${asked.size}`);
console.log(`Players who rated:               ${new Set(rated.map((r) => r.player_id)).size}`);
console.log(`Players who closed without rating: ${new Set(closed.map((r) => r.player_id)).size}`);
console.log(`Ratings given:                   ${rated.length}`);
console.log(
  `Spread:                          ${[1, 2, 3, 4, 5].map((n) => `${n}★ ${rated.filter((r) => r.rating === n).length}`).join("  ")}`,
);
console.log(`Average:                         ${rated.length ? (rated.reduce((a, r) => a + r.rating, 0) / rated.length).toFixed(2) : "–"}`);
console.log(`With a comment:                  ${reviews.filter((r) => r.comment).length}`);
