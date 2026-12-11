import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TicketModule } from './ticket/ticket.module';
import { Ticket } from './ticket/ticket.entity';
import { JiraModule } from './jira/jira.module';
import { ActivityModule } from './activity/activity.module';
import { Activity } from './activity/activity.entity';
import { JiraSyncRun } from './jira/jira-sync-run.entity';
import { AppController } from './app.controller';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'tickets.db',
      entities: [Ticket, Activity, JiraSyncRun],
      synchronize: true, // disable in production
    }),
    TicketModule,
    JiraModule,
    ActivityModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
