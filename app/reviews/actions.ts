"use server";

import { reviewAnswer } from "@/lib/reviews/answer";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

/**
 * What the review sheet hears back (2026-12-01). `gone` means the database no
 * longer lets this player answer for this game — the place was removed, or the
 * game cancelled since the sheet opened — and the sheet simply closes: it is
 * not a fault to report, and "try again" would be the wrong advice.
 */
export type ReviewOutcome = "saved" | "gone" | "failed";

/** Rates the game, with the optional comment. Calls `submit_game_review`. */
export async function rateGameAction(gameId: string, rating: number, comment: string | null): Promise<ReviewOutcome> {
  const answer = reviewAnswer(rating, comment);
  if (!gameId || !answer) return "failed";

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("submit_game_review", {
    p_game_id: gameId,
    p_rating: answer.rating,
    p_comment: answer.comment,
  });
  return outcome(error?.message);
}

/** Closed without a rating: not asked again. Calls `dismiss_game_review`. */
export async function closeReviewAction(gameId: string): Promise<ReviewOutcome> {
  if (!gameId) return "failed";

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("dismiss_game_review", { p_game_id: gameId });
  return outcome(error?.message);
}

function outcome(message: string | undefined): ReviewOutcome {
  if (!message) return "saved";
  return message.includes("REVIEW_NOT_ALLOWED") ? "gone" : "failed";
}
