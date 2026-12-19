import { computeHours } from './hours';

describe('computeHours', () => {
  it('splits meetings from other activity and zeroes days off', () => {
    const result = computeHours({
      from: '2026-12-11', // Friday
      to: '2026-12-14', // Monday
      dailyHours: 8,
      workDays: [1, 2, 3, 4, 5],
      worklogs: [{ date: '2026-12-11', minutes: 240 }],
      activities: [
        { date: '2026-12-11', category: 'meeting', duration_minutes: 30 },
        { date: '2026-12-11', category: 'learning', duration_minutes: 60 },
        { date: '2026-12-14', category: 'meeting', duration_minutes: null },
      ],
      daysOff: [{ date: '2026-12-14', kind: 'leave', name: 'Trip' }],
    });
    expect(
      result.days.map((d) => [d.date, d.working, d.needed_minutes]),
    ).toEqual([
      ['2026-12-11', true, 480],
      ['2026-12-12', false, 0],
      ['2026-12-13', false, 0],
      ['2026-12-14', false, 0],
    ]);
    expect(result.days[0]).toMatchObject({
      ticket_minutes: 240,
      meeting_minutes: 30,
      activity_minutes: 60,
      spent_minutes: 330,
    });
    expect(result.totals).toMatchObject({
      working_days: 1,
      days_off: 1,
      needed_minutes: 480,
      balance_minutes: -150,
    });
  });
});
