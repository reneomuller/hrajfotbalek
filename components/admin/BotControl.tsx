"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { setBotsAction, type BotsState } from "@/app/admin/games/[id]/bots/actions";
import { strings } from "@/lib/strings";

const INITIAL: BotsState = { status: "idle" };

/**
 * Add and remove bots on a game (round 43) — the house-guest stepper's shape:
 * remove, the count, add. "Add" is disabled when the last three spots are all
 * that is left, rather than letting the RPC clamp a press to nothing.
 *
 * SUBMITS THE TARGET, NOT THE DELTA (see `GuestControl`). The RPC removes at
 * random and returns what the game holds, which wins over the prop for the
 * render that happens before the page revalidates.
 */
export function BotControl({
  gameId,
  count,
  room,
}: {
  gameId: string;
  /** Bots the game currently carries. */
  count: number;
  /** How many more a game could take before the last three spots. */
  room: number;
}) {
  const [state, formAction] = useActionState(setBotsAction, INITIAL);
  const shown = state.status === "saved" && typeof state.count === "number" ? state.count : count;

  return (
    <div data-testid="bot-control" className="mt-3">
      <div className="flex items-center gap-3">
        <form action={formAction}>
          <input type="hidden" name="gameId" value={gameId} />
          <input type="hidden" name="count" value={Math.max(0, shown - 1)} />
          <StepButton label={strings.admin.botsRemove} testId="bot-remove" disabled={shown <= 0} sign="minus" />
        </form>

        <p className="m-0 flex min-w-0 items-baseline gap-2">
          <span data-testid="bot-count" className="font-display text-[28px] leading-none tabular-nums text-volt">
            {shown}
          </span>
          <span className="text-[12px] text-muted">{strings.admin.botsCount}</span>
        </p>

        <form action={formAction}>
          <input type="hidden" name="gameId" value={gameId} />
          <input type="hidden" name="count" value={shown + 1} />
          <StepButton label={strings.admin.botsAdd} testId="bot-add" disabled={room <= 0} sign="plus" />
        </form>
      </div>

      {room <= 0 && <p className="mt-2 text-[12px] text-muted">{strings.admin.botsNoRoom}</p>}
      {state.status === "saved" && (
        <p data-testid="bots-saved" className="mt-2 text-[13px] text-volt">
          {strings.admin.botsSaved}
        </p>
      )}
      {state.status === "error" && state.message && (
        <p role="alert" data-testid="bots-error" className="mt-2 text-[13px] text-bone">
          {state.message}
        </p>
      )}
    </div>
  );
}

/** Drawn, not typed — a glyph whose shape is the message is not left to font fallback. */
function StepButton({
  label,
  testId,
  disabled,
  sign,
}: {
  label: string;
  testId: string;
  disabled: boolean;
  sign: "minus" | "plus";
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      aria-label={label}
      title={label}
      data-testid={testId}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-hairline-strong text-bone transition-colors hover:border-volt hover:text-volt disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M3 8h10" />
        {sign === "plus" && <path d="M8 3v10" />}
      </svg>
    </button>
  );
}
