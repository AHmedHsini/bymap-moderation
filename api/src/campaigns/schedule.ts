/**
 * The sending rules, as pure functions: no database and no clock, so they can
 * be tested with plain dates.
 */
const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

// Tunisia is UTC+1 all year, with no daylight saving time.
const TUNIS_OFFSET = HOUR;
const QUIET_FROM = 22; // 22:00 is quiet
const QUIET_TO = 8; // 08:00 is allowed
export const MAX_PER_DAY = 2;

export const DELAYS = ['none', 'quiet_hours', 'cap'] as const;
export type Delay = (typeof DELAYS)[number];

/** The date itself, or the end of the quiet hours it falls in. */
export function afterQuietHours(date: Date): Date {
  // Shifted by the offset, the UTC getters and setters read as Tunis time.
  const local = new Date(date.getTime() + TUNIS_OFFSET);
  const hour = local.getUTCHours();
  if (hour >= QUIET_TO && hour < QUIET_FROM) return date;
  if (hour >= QUIET_FROM) local.setUTCDate(local.getUTCDate() + 1);
  local.setUTCHours(QUIET_TO, 0, 0, 0);
  return new Date(local.getTime() - TUNIS_OFFSET);
}

/**
 * True if one more notification at `date` leaves at most MAX_PER_DAY in every
 * rolling 24 hours. `others` may be later than `date`: a campaign planned for
 * tomorrow counts too. Two notifications exactly 24 h apart are not in the same window.
 */
export function fitsCap(date: Date, others: readonly Date[]): boolean {
  const times = [...others, date].map((d) => d.getTime()).sort((a, b) => a - b);
  return times.every((time, i) => {
    const next = times[i + MAX_PER_DAY];
    return next === undefined || next - time >= DAY;
  });
}

/** The first moment from `requested` on that respects both rules, and what delayed it. */
export function schedule(requested: Date, others: readonly Date[]): { sendAt: Date; delay: Delay } {
  const first = afterQuietHours(requested);
  if (fitsCap(first, others)) {
    return {
      sendAt: first,
      delay: first.getTime() === requested.getTime() ? 'none' : 'quiet_hours',
    };
  }
  // The cap only frees a place 24 h after an earlier notification.
  const sendAt = others
    .map((d) => new Date(d.getTime() + DAY))
    .filter((d) => d > requested)
    .map(afterQuietHours)
    .sort((a, b) => a.getTime() - b.getTime())
    .find((d) => fitsCap(d, others));
  // Cannot happen if `others` respects the cap: 24 h after the last one always fits.
  if (!sendAt) throw new Error('No slot found');
  return { sendAt, delay: 'cap' };
}
