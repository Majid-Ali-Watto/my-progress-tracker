import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { DayOffService } from '../../day-off/day-off.service';
import {
  CreateDaysOffDto,
  DayOffRangeDto,
} from '../../day-off/dto/day-off.dto';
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
} from './tool.helpers';

/** list_days_off, add_days_off, remove_day_off. */
@Injectable()
export class DayOffTools {
  constructor(private readonly daysOff: DayOffService) {}

  register({ server, write }: ToolContext) {
    server.registerTool(
      'list_days_off',
      {
        title: 'List leaves and holidays',
        description: 'Days off, oldest first. Dates inclusive.',
        inputSchema: { from: date.optional(), to: date.optional() },
        annotations: READ,
      },
      async (args) =>
        json(
          await this.daysOff.list(await checked(DayOffRangeDto, defined(args))),
        ),
    );

    server.registerTool(
      'add_days_off',
      {
        title: 'Add leaves or holidays',
        description:
          'Mark full days off (one entry per date; an existing entry on a date is overwritten). List every date; skip weekends yourself.',
        inputSchema: {
          dates: z.array(date).describe('Every day off, YYYY-MM-DD'),
          kind: z.enum(['leave', 'holiday']),
          name: z.string().optional().describe('e.g. Eid, Family trip'),
        },
        annotations: WRITE,
      },
      async (args) =>
        write(async () =>
          this.daysOff.create(await checked(CreateDaysOffDto, defined(args))),
        ),
    );

    server.registerTool(
      'remove_day_off',
      {
        title: 'Remove a day off',
        description: 'Delete one day off by id.',
        inputSchema: { id },
        annotations: DELETE,
      },
      async ({ id: dayOffId }) =>
        write(async () => {
          await this.daysOff.remove(dayOffId);
          return { deleted: dayOffId };
        }),
    );
  }
}
