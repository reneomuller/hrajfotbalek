import { policy } from "@/lib/policy";

export interface ReviewAnswer {
  rating: number;
  comment: string | null;
}

/**
 * What the review sheet may send: a whole number on the scale and an optional
 * comment, trimmed, within the length — or null when the request is not one
 * the sheet could have made. `submit_game_review` refuses the same things.
 */
export function reviewAnswer(rating: unknown, comment: unknown): ReviewAnswer | null {
  if (typeof rating !== "number" || !Number.isInteger(rating)) return null;
  if (rating < 1 || rating > policy.reviews.scale) return null;

  const text = typeof comment === "string" ? comment.trim() : "";
  if (text.length > policy.reviews.commentMaxLength) return null;

  return { rating, comment: text === "" ? null : text };
}
