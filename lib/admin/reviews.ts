import { createServiceRoleSupabaseClient } from "@/lib/supabase/clients";

export interface GameReviewRow {
  nickname: string;
  rating: number;
  comment: string | null;
  at: string;
}

export interface GameReviews {
  /** One decimal; null when nobody rated. */
  average: number | null;
  /** Newest first. */
  rated: GameReviewRow[];
  /** Players who closed the prompt without rating — not a rating of zero. */
  closed: number;
}

interface ReviewWithName {
  nickname: string;
  rating: number | null;
  comment: string | null;
  updated_at: string;
}

/** Pure, so the arithmetic is testable without a database. */
export function summariseReviews(rows: ReviewWithName[]): GameReviews {
  const rated = rows
    .filter((row): row is ReviewWithName & { rating: number } => row.rating !== null)
    .map((row) => ({ nickname: row.nickname, rating: row.rating, comment: row.comment, at: row.updated_at }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const total = rated.reduce((sum, row) => sum + row.rating, 0);
  return {
    average: rated.length ? Math.round((total / rated.length) * 10) / 10 : null,
    rated,
    closed: rows.length - rated.length,
  };
}

/**
 * What the players said after a game (2026-12-01). Through the service role:
 * `game_reviews` has no grant for anyone else, and the caller — the admin game
 * page — has already called `requireAdmin()`.
 */
export async function getGameReviews(gameId: string): Promise<GameReviews> {
  const service = createServiceRoleSupabaseClient();
  const { data: reviews } = await service
    .from("game_reviews")
    .select("player_id, rating, comment, updated_at")
    .eq("game_id", gameId);
  if (!reviews?.length) return summariseReviews([]);

  const { data: players } = await service
    .from("players")
    .select("id, nickname")
    .in("id", [...new Set(reviews.map((review) => review.player_id))]);
  const names = new Map((players ?? []).map((player) => [player.id, player.nickname]));

  return summariseReviews(
    reviews.map((review) => ({
      nickname: names.get(review.player_id) ?? "",
      rating: review.rating,
      comment: review.comment,
      updated_at: review.updated_at,
    })),
  );
}
