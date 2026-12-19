import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ticket } from '../ticket/ticket.entity';
import { JiraClient } from './jira.client';
import { JiraSyncRun } from './jira-sync-run.entity';
import { JiraWorklog } from './jira-worklog.entity';
import { JiraController } from './jira.controller';
import { JiraService } from './jira.service';

@Module({
  imports: [TypeOrmModule.forFeature([Ticket, JiraSyncRun, JiraWorklog])],
  controllers: [JiraController],
  providers: [JiraService, JiraClient],
  exports: [JiraService],
})
export class JiraModule {}
