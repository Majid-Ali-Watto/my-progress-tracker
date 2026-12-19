/** One joined session from Google Takeout's `conference_history_records.csv`. */
export interface MeetSession {
  /** Takeout's "Item Id": unique per session, used to skip re-imports. */
  id: string;
  /** Meeting code like `abc-defg-hij`, empty for some calls. */
  code: string;
  start: Date;
  end: Date;
}

export interface MeetHistory {
  sessions: MeetSession[];
  /** Rows that aren't a joined session (declined, missed, unreadable times). */
  ignored: number;
}

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

/** "2026-12-18 10:19:17 UTC" -> Date, or null. */
function parseUtc(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value.trim().replace(' UTC', 'Z').replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Read the sessions you actually joined (`Participation State` = PARTICIPATED). */
export function parseMeetHistory(csv: string): MeetHistory {
  const [header, ...rows] = parseCsv(csv);
  const col = (name: string) => header?.indexOf(name) ?? -1;
  const [id, code, start, end, state] = [
    'Item Id',
    'Meeting Code',
    'Start Time',
    'End Time',
    'Participation State',
  ].map(col);
  if ([id, start, end, state].includes(-1)) {
    throw new Error(
      "This is not a Google Meet history file (expected Takeout's conference_history_records.csv)",
    );
  }
  const history: MeetHistory = { sessions: [], ignored: 0 };
  for (const row of rows) {
    const from = parseUtc(row[start]);
    const to = parseUtc(row[end]);
    if (
      row[state] !== 'PARTICIPATED' ||
      !row[id] ||
      !from ||
      !to ||
      to < from
    ) {
      history.ignored++;
      continue;
    }
    history.sessions.push({
      id: row[id].trim(),
      code: code === -1 ? '' : (row[code] ?? '').trim(),
      start: from,
      end: to,
    });
  }
  return history;
}
