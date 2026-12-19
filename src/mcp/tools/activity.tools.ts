import { Injectable } from '@nestjs/common';
import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import { ActivityService } from '../../activity/activity.service';
import { CreateActivityDto } from '../../activity/dto/create-activity.dto';
import { FilterActivityDto } from '../../activity/dto/filter-activity.dto';
import { UpdateActivityDto } from '../../activity/dto/update-activity.dto';
import {
  DELETE,
  READ,
  ToolContext,
  WRITE,
  checked,
  date,
  defined,
  id,
  json,
  partial,
} from './tool.helpers';

const MAX_MEET_CSV_BYTES = 10_000_000;

const activityFields = {
  date: date.describe('Day the work happened, YYYY-MM-DD (local)'),
  category: z
    .string()
    .describe(
      'lower_snake_case, e.g. meeting, code_review, learning, support, documentation, planning, interview, other',
    ),
  title: z.string().describe('What was done'),
  duration_minutes: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe('Minutes spent (1–9600)'),
  notes: z.string().optional(),
  link: z.string().optional(),
  platform: z
    .string()
    .nullable()
    .optional()
    .describe(
      'Meetings: Google Meet, Zoom, Microsoft Teams, Slack huddle, Phone call, In person…',
    ),
  start_time: z
    .string()
    .nullable()
    .optional()
    .describe('Meetings: start time HH:MM (24h, local)'),
};

/** list_activities, list_activity_categories, log/update/delete_activity, import_meet_history. */
@Injectable()
export class ActivityTools {
  constructor(private readonly activities: ActivityService) {}

  register({ server, write }: ToolContext) {
    server.registerTool(
      'list_activities',
      {
        title: 'List activity',
        description:
          'Activity log (meetings, reviews, learning…), newest day first. Dates inclusive.',
        inputSchema: {
          from: date.optional(),
          to: date.optional(),
          category: z.string().optional(),
          search: z.string().optional().describe('Matches title or notes'),
        },
        annotations: READ,
      },
      async (args) =>
        json(
          await this.activities.list(
            await checked(FilterActivityDto, defined(args)),
          ),
        ),
    );

    server.registerTool(
      'list_activity_categories',
      {
        title: 'List activity categories',
        description: 'Suggested categories, then custom ones in use.',
        annotations: READ,
      },
      async () => json(await this.activities.categories()),
    );

    server.registerTool(
      'log_activity',
      {
        title: 'Log activity',
        description:
          'Record non-ticket work. For a meeting use category "meeting" and optionally platform and start_time.',
        inputSchema: activityFields,
        annotations: WRITE,
      },
      async (args) =>
        write(async () =>
          this.activities.create(
            await checked(CreateActivityDto, defined(args)),
          ),
        ),
    );

    server.registerTool(
      'update_activity',
      {
        title: 'Update activity',
        description:
          'Change fields of an activity entry. Pass null to clear duration_minutes, platform or start_time.',
        inputSchema: { id, ...partial(activityFields) },
        annotations: WRITE,
      },
      async ({ id: activityId, ...fields }) =>
        write(async () =>
          this.activities.update(
            activityId,
            await checked(UpdateActivityDto, defined(fields)),
          ),
        ),
    );

    server.registerTool(
      'delete_activity',
      {
        title: 'Delete activity',
        description: 'Delete an activity entry.',
        inputSchema: { id },
        annotations: DELETE,
      },
      async ({ id: activityId }) =>
        write(async () => {
          await this.activities.remove(activityId);
          return { deleted: activityId };
        }),
    );

    server.registerTool(
      'import_meet_history',
      {
        title: 'Import Google Meet history',
        description:
          "Import meetings from Google Takeout's conference_history_records.csv (Takeout/Google Meet/ConferenceHistory/). Sessions already imported are skipped.",
        inputSchema: {
          path: z
            .string()
            .describe('Absolute path of conference_history_records.csv'),
        },
        annotations: WRITE,
      },
      async ({ path }) =>
        write(async () => {
          if (!path.toLowerCase().endsWith('.csv'))
            throw new Error('Expected a .csv file');
          const info = await stat(path);
          // Only a plain file: a FIFO or device named *.csv would block or never end.
          if (!info.isFile()) throw new Error('Not a regular file');
          if (info.size > MAX_MEET_CSV_BYTES)
            throw new Error('File is too large (over 10 MB)');
          return this.activities.importMeet(await readFile(path, 'utf8'));
        }),
    );
  }
}
