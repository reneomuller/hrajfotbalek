import { describe, expect, it } from "vitest";
import { summariseReviews } from "@/lib/admin/reviews";

/**
 * What the admin reads under a played game (2026-12-01): the average of the
 * ratings, every rating with its comment, newest first, and how many players
 * closed the prompt without rating — which is not a rating of zero.
 */
describe("a game's reviews, summarised", () => {
  it("averages the ratings to one decimal and lists them newest first", () => {
    // Arrange
    const rows = [
      { nickname: "Karel", rating: 8, comment: "Good tempo", updated_at: "2026-12-01T20:00:00Z" },
      { nickname: "Petr", rating: 9, comment: null, updated_at: "2026-12-01T21:00:00Z" },
      { nickname: "Jana", rating: 6, comment: "Too many players", updated_at: "2026-12-01T19:00:00Z" },
    ];

    // Act
    const summary = summariseReviews(rows);

    // Assert
    expect(summary.average).toBe(7.7);
    expect(summary.rated.map((row) => row.nickname)).toEqual(["Petr", "Karel", "Jana"]);
  });

  it("counts a closed prompt apart, and does not average it in as a zero", () => {
    // Arrange
    const rows = [
      { nickname: "Karel", rating: 10, comment: null, updated_at: "2026-12-01T20:00:00Z" },
      { nickname: "Petr", rating: null, comment: null, updated_at: "2026-12-01T21:00:00Z" },
    ];

    // Act
    const summary = summariseReviews(rows);

    // Assert
    expect(summary.average).toBe(10);
    expect(summary.closed).toBe(1);
    expect(summary.rated).toHaveLength(1);
  });

  it("has no average when nobody rated", () => {
    // Act
    const summary = summariseReviews([]);

    // Assert
    expect(summary.average).toBeNull();
  });
});
