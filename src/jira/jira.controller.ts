import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { SyncJiraDto } from './dto/sync-jira.dto';
import { WorklogRangeDto } from './dto/worklog-range.dto';
import { JiraService } from './jira.service';

@Controller('jira')
export class JiraController {
  constructor(private readonly jiraService: JiraService) {}

  @Get('status')
  status() {
    return this.jiraService.status();
  }

  @Get('statuses')
  statuses() {
    return this.jiraService.statuses();
  }

  /** Status keys Jira lets the user move this issue to now. */
  @Get('issues/:key/next-statuses')
  nextStatuses(@Param('key') key: string) {
    return this.jiraService.nextStatuses(key);
  }

  /** The user's own Jira worklogs, by day: { id, issue_key, issue_title, date, minutes }[] */
  @Get('worklogs')
  worklogs(@Query() { from, to }: WorklogRangeDto) {
    return this.jiraService.listWorklogs(from, to);
  }

  @Post('sync')
  @HttpCode(200)
  sync(@Body() dto: SyncJiraDto) {
    return this.jiraService.syncRequested(dto);
  }
}
