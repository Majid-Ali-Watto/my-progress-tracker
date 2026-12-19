/** Daily target vs time spent, the same rules as the Hours tab (electron/renderer/js/components/hours-report.js). */
export interface HoursInput {
  from: string;
  to: string;
  dailyHours: number;
  /** getDay() numbers, 0 = Sunday. */
  workDays: number[];
  worklogs: { date: string; minutes: number }[];
  activities: {
    date: string;
    category: string;
    duration_minutes: number | null;
  }[];
  daysOff: { date: string; kind: string; name: string | null }[];
}

export interface HoursDay {
  date: string;
  working: boolean;
  day_off: { kind: string; name: string | null } | null;
  needed_minutes: number;
  ticket_minutes: number;
  meeting_minutes: number;
  activity_minutes: number;
  spent_minutes: number;
}

export function computeHours(input: HoursInput) {
  const daily = Math.round(input.dailyHours * 60);
  const sumBy = (rows: { date: string; minutes: number }[]) => {
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.date, (map.get(r.date) ?? 0) + r.minutes);
    return map;
  };
  const tickets = sumBy(input.worklogs);
  const meetings = sumBy(
    input.activities
      .filter((a) => a.category === 'meeting')
      .map((a) => ({ date: a.date, minutes: a.duration_minutes ?? 0 })),
  );
  const other = sumBy(
    input.activities
      .filter((a) => a.category !== 'meeting')
      .map((a) => ({ date: a.date, minutes: a.duration_minutes ?? 0 })),
  );
  const off = new Map(input.daysOff.map((d) => [d.date, d]));

  const days: HoursDay[] = [];
  const [y, m, d] = input.from.split('-').map(Number);
  for (let t = Date.UTC(y, m - 1, d); ; t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (date > input.to) break;
    const dayOff = off.get(date);
    const working = input.workDays.includes(new Date(t).getUTCDay()) && !dayOff;
    const ticket = tickets.get(date) ?? 0;
    const meeting = meetings.get(date) ?? 0;
    const activity = other.get(date) ?? 0;
    days.push({
      date,
      working,
      day_off: dayOff ? { kind: dayOff.kind, name: dayOff.name } : null,
      needed_minutes: working ? daily : 0,
      ticket_minutes: ticket,
      meeting_minutes: meeting,
      activity_minutes: activity,
      spent_minutes: ticket + meeting + activity,
    });
  }
  const total = (key: keyof HoursDay) =>
    days.reduce((sum, day) => sum + (day[key] as number), 0);
  return {
    from: input.from,
    to: input.to,
    totals: {
      working_days: days.filter((day) => day.working).length,
      days_off: days.filter((day) => day.day_off).length,
      needed_minutes: total('needed_minutes'),
      ticket_minutes: total('ticket_minutes'),
      meeting_minutes: total('meeting_minutes'),
      activity_minutes: total('activity_minutes'),
      spent_minutes: total('spent_minutes'),
      balance_minutes: total('spent_minutes') - total('needed_minutes'),
    },
    days,
  };
}
