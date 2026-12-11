import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
} from '@nestjs/common';
import { SyncJiraDto } from './dto/sync-jira.dto';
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

  @Post('sync')
  @HttpCode(200)
  sync(@Body() dto: SyncJiraDto) {
    if (dto.days !== undefined && dto.since !== undefined) {
      throw new BadRequestException('Send either days or since, not both');
    }
    if (dto.since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(dto.since)) {
      throw new BadRequestException('since must be a date like 2026-11-01');
    }
    const period = dto.since ?? dto.days;
    // No period: everything changed since the last incremental sync ("Sync now").
    return period === undefined
      ? this.jiraService.syncRecent('manual')
      : this.jiraService.sync(period);
  }
}
