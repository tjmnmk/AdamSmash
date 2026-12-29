/** What the timer offers, in minutes. Zero means that it is off, which is the default. */
export const TIMER_CHOICES = [0, 5, 10, 15, 20, 30];

/** The game calms down gradually during the last minute. */
const WIND_DOWN = 60_000;

/**
 * @param {number} elapsed milliseconds since the game started
 * @param {number} minutes the chosen time, 0 when the timer is off
 * @returns {{ tiredness: number, asleep: boolean, minutesLeft: number }} tiredness goes
 *   from 0 to 1; the last minute counts as 1, and 0 means that there is nothing to show
 */
export function bedtime(elapsed, minutes) {
  if (minutes <= 0) return { tiredness: 0, asleep: false, minutesLeft: 0 };
  const end = minutes * 60_000;
  const tiredness = Math.min(1, Math.max(0, (elapsed - end + WIND_DOWN) / WIND_DOWN));
  const minutesLeft = Math.max(0, Math.ceil((end - elapsed) / 60_000));
  return { tiredness, asleep: elapsed >= end, minutesLeft };
}
