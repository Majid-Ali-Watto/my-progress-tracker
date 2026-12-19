import { parseCsv, parseMeetHistory } from './meet-history';

const HEADER =
  'Owner Gaia Id,Item Id,Conference Id,Item Type,Meeting Code,Event Id,Thread Id,Inbox Id,Call Direction,Start Time,End Time,Duration,Direct Call Result,Participation State,Call Counterparts,Meeting Media Type';
const row = (
  id: string,
  code: string,
  start: string,
  end: string,
  state: string,
) =>
  `1,${id},conf,meet:meeting,${code},,thread,meet,,${start},${end},0:01:00,,${state},,`;

describe('parseMeetHistory', () => {
  it('keeps joined sessions and counts the rest as ignored', () => {
    const csv = [
      HEADER,
      row(
        'a',
        'abc-defg-hij',
        '2026-12-18 10:19:17 UTC',
        '2026-12-18 10:44:51 UTC',
        'PARTICIPATED',
      ),
      row(
        'b',
        'abc-defg-hij',
        '2026-05-18 11:36:19 UTC',
        '',
        'DID_NOT_PARTICIPATE',
      ),
      row(
        'c',
        'xyz',
        '2026-12-17 10:00:00 UTC',
        '2026-12-17 09:00:00 UTC',
        'PARTICIPATED',
      ),
    ].join('\n');
    const { sessions, ignored } = parseMeetHistory(csv);
    expect(ignored).toBe(2);
    expect(sessions).toEqual([
      {
        id: 'a',
        code: 'abc-defg-hij',
        start: new Date('2026-12-18T10:19:17Z'),
        end: new Date('2026-12-18T10:44:51Z'),
      },
    ]);
  });

  it('rejects a file that is not a Meet history', () => {
    expect(() => parseMeetHistory('Retention\nRETENTION_FOREVER\n')).toThrow(
      /not a Google Meet history/,
    );
  });
});

describe('parseCsv', () => {
  it('handles quotes, CRLF and a BOM', () => {
    expect(parseCsv('\uFEFFa,"b,1","c ""x"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b,1', 'c "x"'],
      ['1', '2', '3'],
    ]);
  });
});
