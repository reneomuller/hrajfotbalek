"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/requireAdmin";
import { toAdminErrorMessage } from "@/lib/admin/errors";
import { createServerSupabaseClient } from "@/lib/supabase/clients";

export interface BotsState {
  status: "idle" | "saved" | "error";
  /** What the game now holds — the RPC clamps, so this may be less than asked. */
  count?: number;
  message?: string;
}

/**
 * Sets the number of bots on a game (round 43).
 *
 * THE TARGET, NOT A DELTA, like `setGuestsAction`: each button posts the count
 * it wants, so two admins pressing "add" together get n+1 twice, not n+2.
 *
 * THE SESSION CLIENT. `set_game_bots` accepts `is_admin_caller() OR
 * is_service_role()`; `requireAdmin()` is the route guard and the RPC's own
 * check is the one curl cannot skip. THE THREE-SPOT RULE IS NOT CHECKED HERE:
 * the RPC clamps under the game's advisory lock and returns what it holds.
 */
export async function setBotsAction(_prevState: BotsState, formData: FormData): Promise<BotsState> {
  await requireAdmin();

  const gameId = String(formData.get("gameId") ?? "");
  if (!gameId) return { status: "error", message: toAdminErrorMessage("GAME_NOT_FOUND") };

  const raw = Number(formData.get("count"));
  if (!Number.isInteger(raw) || raw < 0) {
    return { status: "error", message: toAdminErrorMessage("INVALID_BOT_COUNT") };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("set_game_bots", { p_game_id: gameId, p_count: raw });
  if (error) return { status: "error", message: toAdminErrorMessage(error.message) };

  revalidatePath(`/admin/games/${gameId}`);
  revalidatePath(`/game/${gameId}`);
  revalidatePath("/games");
  revalidatePath("/");

  return { status: "saved", count: typeof data === "number" ? data : raw };
}
