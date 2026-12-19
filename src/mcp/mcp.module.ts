import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { DayOffModule } from '../day-off/day-off.module';
import { JiraModule } from '../jira/jira.module';
import { TicketModule } from '../ticket/ticket.module';
import { McpController } from './mcp.controller';
import { MCP_TOKEN_FILE, McpAuthService } from './mcp-auth.service';
import { defaultMcpTokenFile } from './mcp-token';
import { McpServerService } from './mcp-server.service';
import { ActivityTools } from './tools/activity.tools';
import { DayOffTools } from './tools/day-off.tools';
import { HoursTools } from './tools/hours.tools';
import { JiraTools } from './tools/jira.tools';
import { TicketTools } from './tools/ticket.tools';
import { WorkflowPrompts } from './tools/workflow.prompts';

@Module({
  imports: [TicketModule, ActivityModule, DayOffModule, JiraModule],
  controllers: [McpController],
  providers: [
    McpAuthService,
    { provide: MCP_TOKEN_FILE, useFactory: defaultMcpTokenFile },
    McpServerService,
    TicketTools,
    ActivityTools,
    DayOffTools,
    HoursTools,
    JiraTools,
    WorkflowPrompts,
  ],
})
export class McpModule {}
