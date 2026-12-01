import { describe, expect, it } from "vitest";
import { earliestValidUntilByBooking } from "@/lib/email/cancelFanOut";

/**
 * "NOVĚ PLATÍ DO {DATUM}" (Texty pro web 5.3, 2026-12-01). A cancelled game
 * returns each booking's Credit as one or more `cancellation_credit` rows, each
 * with its own date — a party paid from two passes comes back as two. The
 * email names the earliest, so the reader is never told a date later than the
 * first Credit actually lapses.
 */
describe("the date a cancelled game's Credit is valid until", () => {
  it("is the earliest of a booking's returned Credits", () => {
    // Arrange
    const rows = [
      { booking_id: "party", expires_at: "2027-02-10T10:00:00Z" },
      { booking_id: "party", expires_at: "2027-01-20T10:00:00Z" },
      { booking_id: "single", expires_at: "2027-03-01T10:00:00Z" },
    ];

    // Act
    const dates = earliestValidUntilByBooking(rows);

    // Assert
    expect(dates.get("party")).toBe("2027-01-20T10:00:00Z");
    expect(dates.get("single")).toBe("2027-03-01T10:00:00Z");
  });

  it("is absent for Credit bought before round 40, which never expires", () => {
    // Arrange
    const rows = [{ booking_id: "old", expires_at: null }];

    // Act
    const dates = earliestValidUntilByBooking(rows);

    // Assert
    expect(dates.has("old")).toBe(false);
  });
});
