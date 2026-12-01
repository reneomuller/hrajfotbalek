import { appCapabilities } from "@/lib/db/capabilities";
import { policy } from "@/lib/policy";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

export interface PendingReview {
  gameId: string;
  venue: string;
  startsAt: string;
}

/**
 * The game to ask the signed-in player about: their latest finished game, if
 * it ended inside the window and they have not answered for it (2026-12-01).
 * Null until `app_capabilities()` says `gameReviews`, and null rather than an
 * error when the read fails — a prompt that could not be read is a prompt not
 * shown, never a broken page.
 */
export async function pendingReview(): Promise<PendingReview | null> {
  if (!(await appCapabilities()).gameReviews) return null;
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("pending_game_review", {
      p_window_days: policy.reviews.windowDays,
    });
    const row = error ? undefined : data?.[0];
    return row ? { gameId: row.game_id, venue: row.venue, startsAt: row.starts_at } : null;
  } catch {
    return null;
  }
}
