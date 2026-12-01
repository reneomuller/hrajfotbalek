/**
 * Which overdue unpaid places the expiry sweep may release: only those whose
 * game is still ahead (2026-12-01). Once a game has kicked off, a released
 * place helps nobody — the waitlist cannot book a started game — and telling
 * the holder "your place is gone" during or after the game is simply wrong.
 * A game that cannot be found keeps its places; the sweep does not guess.
 */
export function releasableBeforeKickOff<T extends { game_id: string }>(
  due: T[],
  startsAtByGame: Map<string, string>,
  now: Date,
): T[] {
  return due.filter((booking) => {
    const startsAt = startsAtByGame.get(booking.game_id);
    return startsAt !== undefined && Date.parse(startsAt) > now.getTime();
  });
}
