import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * WHAT RUNS, AND HOW OFTEN (2026-12-01, the owner: "now that we have paid
 * vercel, we should be able to do these cronjobs much more frequently than
 * once in 24hrs", and "no day-before reminder is necessary").
 */
const crons = (JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string; schedule: string }[] })
  .crons;
const scheduleOf = (path: string) => crons.find((cron) => cron.path === path)?.schedule;

describe("the cron schedule", () => {
  it("has no day-before reminder", () => {
    // Act
    const reminder = scheduleOf("/api/cron/reminder");

    // Assert
    expect(reminder).toBeUndefined();
  });

  it("sweeps unpaid holds every 15 minutes, nudges every 30 and lapses Credits hourly", () => {
    // Act / Assert
    expect(scheduleOf("/api/cron/expiry")).toBe("3,18,33,48 * * * *");
    expect(scheduleOf("/api/cron/nudge")).toBe("8,38 * * * *");
    expect(scheduleOf("/api/cron/pass-expiry")).toBe("23 * * * *");
  });

  /*
   * `advance_played_games` (every five minutes) aborts its run if a booking or a
   * ledger row moves while it sweeps, so a job that writes either keeps off the
   * five-minute grid.
   */
  it("keeps every job that writes bookings or Credits off played-now's five-minute grid", () => {
    // Arrange
    const writers = ["/api/cron/expiry", "/api/cron/pass-expiry"];

    // Act
    const minutes = writers.flatMap((path) => (scheduleOf(path) ?? "").split(" ")[0]!.split(",").map(Number));

    // Assert
    expect(minutes.some((minute) => minute % 5 === 0)).toBe(false);
  });
});
