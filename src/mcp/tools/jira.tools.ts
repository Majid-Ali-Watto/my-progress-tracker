import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { SyncJiraDto } from '../../jira/dto/sync-jira.dto';
import { WorklogRangeDto } from '../../jira/dto/worklog-range.dto';
import { JiraService } from '../../jira/jira.service';
import {
  READ,
  ToolContext,
  WRITE,
  checked,
  date,
  defined,
  json,
} from './tool.helpers';

/** list_jira_worklogs, jira_sync_status, sync_jira. */
@Injectable()
export class JiraTools {
  constructor(private readonly jira: JiraService) {}

  register({ server, write }: ToolContext) {
    server.registerTool(
      'list_jira_worklogs',
      {
        title: 'List my Jira worklogs',
        description:
          'Your own Jira worklogs by day (from the last sync). Dates inclusive.',
        inputSchema: { from: date.optional(), to: date.optional() },
        annotations: READ,
      },
      async (args) => {
        const { from, to } = await checked(WorklogRangeDto, defined(args));
        return json(await this.jira.listWorklogs(from, to));
      },
    );

    server.registerTool(
      'jira_sync_status',
      {
        title: 'Jira sync status',
        description:
          'Whether Jira is configured, last sync, next automatic sync.',
        annotations: READ,
      },
      async () => json(await this.jira.status()),
    );

    server.registerTool(
      'sync_jira',
      {
        title: 'Sync Jira',
        description:
          'Pull tickets and worklogs from Jira. No arguments: everything changed since the last sync. Or pass days (1–365) or since (YYYY-MM-DD), not both.',
        inputSchema: {
          days: z.number().int().optional(),
          since: date.optional(),
        },
        annotations: { ...WRITE, openWorldHint: true },
      },
      async (args) =>
        write(async () =>
          this.jira.syncRequested(await checked(SyncJiraDto, defined(args))),
        ),
    );
  }
}
