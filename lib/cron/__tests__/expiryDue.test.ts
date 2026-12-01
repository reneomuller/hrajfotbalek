import { describe, expect, it } from "vitest";
import { releasableBeforeKickOff } from "@/lib/cron/expiryDue";

/**
 * AN UNPAID PLACE IS NEVER RELEASED ONCE ITS GAME HAS KICKED OFF (2026-12-01).
 * The nudge's 12-hour grace runs past kick-off whenever a game fills less than
 * twelve hours ahead, and nothing checked the clock — so at a 15-minute cadence
 * the sweep would have told the holder their place was gone, and the whole
 * waitlist that a spot had opened, in a game already being played.
 */
const NOW = new Date("2026-12-01T18:00:00Z");

describe("which overdue unpaid places the expiry sweep may release", () => {
  it("releases a place whose game is still ahead", () => {
    // Arrange
    const due = [{ id: "b1", game_id: "tonight" }];
    const startsAt = new Map([["tonight", "2026-12-01T20:00:00Z"]]);

    // Act
    const releasable = releasableBeforeKickOff(due, startsAt, NOW);

    // Assert
    expect(releasable.map((booking) => booking.id)).toEqual(["b1"]);
  });

  it("keeps a place whose game has already kicked off", () => {
    // Arrange
    const due = [
      { id: "playing", game_id: "started" },
      { id: "exactly", game_id: "kicking-off" },
    ];
    const startsAt = new Map([
      ["started", "2026-12-01T17:30:00Z"],
      ["kicking-off", "2026-12-01T18:00:00Z"],
    ]);

    // Act
    const releasable = releasableBeforeKickOff(due, startsAt, NOW);

    // Assert
    expect(releasable).toEqual([]);
  });

  it("keeps a place whose game it cannot find, rather than guessing", () => {
    // Act
    const releasable = releasableBeforeKickOff([{ id: "b1", game_id: "gone" }], new Map(), NOW);

    // Assert
    expect(releasable).toEqual([]);
  });
});
