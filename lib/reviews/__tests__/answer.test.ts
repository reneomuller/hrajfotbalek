import { describe, expect, it } from "vitest";
import { reviewAnswer } from "@/lib/reviews/answer";

/**
 * What the review sheet may send (2026-12-01): a whole number from one to ten,
 * and a comment that is optional, trimmed, and at most 500 characters. The
 * database refuses anything else too; this keeps a bad request from reaching it.
 */
describe("a review answer", () => {
  it("is a rating with its comment trimmed", () => {
    // Act
    const answer = reviewAnswer(8, "  Great game  ");

    // Assert
    expect(answer).toEqual({ rating: 8, comment: "Great game" });
  });

  it("carries no comment when the box was left blank", () => {
    // Act
    const answer = reviewAnswer(10, "   ");

    // Assert
    expect(answer).toEqual({ rating: 10, comment: null });
  });

  it("is refused for a rating off the scale or not a whole number", () => {
    // Act / Assert
    expect(reviewAnswer(0, null)).toBeNull();
    expect(reviewAnswer(11, null)).toBeNull();
    expect(reviewAnswer(7.5, null)).toBeNull();
    expect(reviewAnswer("8", null)).toBeNull();
  });

  it("is refused for a comment over 500 characters", () => {
    // Act
    const answer = reviewAnswer(8, "x".repeat(501));

    // Assert
    expect(answer).toBeNull();
  });
});
