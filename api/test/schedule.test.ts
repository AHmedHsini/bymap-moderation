import { describe, expect, it } from 'vitest';
import { afterQuietHours, fitsCap, schedule } from '../src/campaigns/schedule.js';

/** A time in Tunis on a day of January 2027. */
const at = (day: number, time: string) =>
  new Date(`2027-01-${String(day).padStart(2, '0')}T${time}:00+01:00`);

describe('quiet hours (22:00 to 08:00, Tunis)', () => {
  it.each([
    ['last allowed minute', at(10, '21:59'), at(10, '21:59')],
    ['22:00 is quiet', at(10, '22:00'), at(11, '08:00')],
    ['after midnight, same morning', at(11, '00:30'), at(11, '08:00')],
    ['last quiet minute', at(11, '07:59'), at(11, '08:00')],
    ['08:00 is allowed', at(11, '08:00'), at(11, '08:00')],
    ['over the end of a month', at(31, '23:00'), new Date('2027-02-01T08:00:00+01:00')],
  ])('%s', (_name, requested, expected) => {
    expect(afterQuietHours(requested)).toEqual(expected);
  });

  it('uses Tunis time, not UTC', () => {
    // 21:30 UTC is 22:30 in Tunis.
    expect(afterQuietHours(new Date('2027-01-10T21:30:00Z'))).toEqual(
      new Date('2027-01-11T07:00:00Z'),
    );
  });
});

describe('cap (2 per person in any 24 hours)', () => {
  it('accepts a second notification and refuses a third', () => {
    expect(fitsCap(at(10, '12:00'), [at(10, '09:00')])).toBe(true);
    expect(fitsCap(at(10, '12:00'), [at(10, '09:00'), at(10, '10:00')])).toBe(false);
  });

  it('uses a rolling window, not the calendar day', () => {
    const evening = [at(10, '20:00'), at(10, '21:00')];
    expect(fitsCap(at(11, '09:00'), evening)).toBe(false);
    expect(fitsCap(at(11, '20:00'), evening)).toBe(true);
  });

  it('counts notifications already planned for later', () => {
    expect(fitsCap(at(10, '12:00'), [at(10, '15:00'), at(11, '09:00')])).toBe(false);
  });
});

describe('schedule', () => {
  it('sends on time when nothing prevents it', () => {
    expect(schedule(at(10, '12:00'), [])).toEqual({ sendAt: at(10, '12:00'), delay: 'none' });
  });

  it('waits for the morning during quiet hours', () => {
    expect(schedule(at(10, '23:00'), [])).toEqual({
      sendAt: at(11, '08:00'),
      delay: 'quiet_hours',
    });
  });

  it('waits until the oldest notification is 24 hours old', () => {
    const sent = [at(10, '09:00'), at(10, '11:00')];
    expect(schedule(at(10, '12:00'), sent)).toEqual({ sendAt: at(11, '09:00'), delay: 'cap' });
  });

  it('applies the cap after the quiet hours', () => {
    const sent = [at(10, '20:00'), at(10, '21:00')];
    expect(schedule(at(10, '23:00'), sent)).toEqual({ sendAt: at(11, '20:00'), delay: 'cap' });
  });

  it('finds the first valid minute, whatever is already planned', () => {
    // Compares with a slow search that tries every quarter of an hour.
    const quarter = 15 * 60_000;
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48_271) % 2_147_483_647) % max;
    for (let run = 0; run < 300; run++) {
      const planned: Date[] = [];
      for (let i = 0; i < 6; i++) {
        const date = new Date(at(8, '08:00').getTime() + random(5 * 96) * quarter);
        if (afterQuietHours(date) === date && fitsCap(date, planned)) planned.push(date);
      }
      const requested = new Date(at(9, '08:00').getTime() + random(3 * 96) * quarter);
      let expected = requested;
      while (afterQuietHours(expected) !== expected || !fitsCap(expected, planned)) {
        expected = new Date(expected.getTime() + quarter);
      }
      expect(schedule(requested, planned).sendAt).toEqual(expected);
    }
  });
});
