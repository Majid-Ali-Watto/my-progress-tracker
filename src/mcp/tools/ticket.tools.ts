import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CreateTicketDto } from '../../ticket/dto/create-ticket.dto';
import { FilterTicketDto } from '../../ticket/dto/filter-ticket.dto';
import { UpdateTicketDto } from '../../ticket/dto/update-ticket.dto';
import { TicketService } from '../../ticket/ticket.service';
import {
  READ,
  ToolContext,
  WRITE,
  checked,
  defined,
  id,
  json,
  partial,
} from './tool.helpers';

const ticketFields = {
  title: z.string(),
  type: z.enum(['operation', 'sprint']),
  status: z
    .string()
    .describe(
      'lower_snake_case, e.g. todo, in_progress, ready_for_qa, done (see list_ticket_statuses)',
    ),
  ticket_no: z.string().optional().describe('e.g. PROJ-123'),
  link: z.string().optional(),
  description: z.string().optional(),
};

/** list_tickets, list_ticket_statuses, create_ticket, update_ticket. No delete. */
@Injectable()
export class TicketTools {
  constructor(private readonly tickets: TicketService) {}

  register({ server, write }: ToolContext) {
    server.registerTool(
      'list_tickets',
      {
        title: 'List tickets',
        description: 'Tickets, newest first. All filters optional.',
        inputSchema: {
          search: z
            .string()
            .optional()
            .describe('Matches title, description or ticket number'),
          status: z.string().optional(),
          type: z.enum(['operation', 'sprint']).optional(),
          source: z.enum(['manual', 'jira']).optional(),
          created_from: z
            .string()
            .optional()
            .describe('ISO instant, inclusive'),
          created_to: z.string().optional().describe('ISO instant, exclusive'),
        },
        annotations: READ,
      },
      async ({ created_from, created_to, ...rest }) =>
        json(
          await this.tickets.filter(
            await checked(
              FilterTicketDto,
              defined({ ...rest, from: created_from, to: created_to }),
            ),
          ),
        ),
    );

    server.registerTool(
      'list_ticket_statuses',
      {
        title: 'List ticket statuses',
        description: 'Built-in statuses, then custom ones in use.',
        annotations: READ,
      },
      async () => json(await this.tickets.statuses()),
    );

    server.registerTool(
      'create_ticket',
      {
        title: 'Create ticket',
        description: 'Add a manual ticket.',
        inputSchema: ticketFields,
        annotations: WRITE,
      },
      async (args) =>
        write(async () =>
          this.tickets.create(await checked(CreateTicketDto, defined(args))),
        ),
    );

    server.registerTool(
      'update_ticket',
      {
        title: 'Update ticket',
        description:
          'Change fields of a ticket. Jira tickets are overwritten by the next Jira sync.',
        inputSchema: { id, ...partial(ticketFields) },
        annotations: WRITE,
      },
      async ({ id: ticketId, ...fields }) =>
        write(async () => {
          if (!(await this.tickets.findOne(ticketId)))
            throw new Error(`Ticket ${ticketId} not found`);
          await this.tickets.update(
            ticketId,
            await checked(UpdateTicketDto, defined(fields)),
          );
          return this.tickets.findOne(ticketId);
        }),
    );
  }
}
