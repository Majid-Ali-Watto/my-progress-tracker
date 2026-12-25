import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { JiraService } from '../jira/jira.service';
import { TicketSource } from './ticket.entity';
import { TicketService } from './ticket.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { FilterTicketDto } from './dto/filter-ticket.dto';

@Controller('tickets')
export class TicketController {
  constructor(
    private readonly ticketService: TicketService,
    private readonly jiraService: JiraService,
  ) {}

  @Post()
  create(@Body() dto: CreateTicketDto) {
    return this.ticketService.create(dto);
  }

  @Get()
  findAll() {
    return this.ticketService.findAll();
  }

  @Get('statuses')
  statuses() {
    return this.ticketService.statuses();
  }

  @Get('filter')
  filter(@Query() filterDto: FilterTicketDto) {
    return this.ticketService.filter(filterDto);
  }

  @Get(':id')
  findOne(@Param('id') id: number) {
    return this.ticketService.findOne(id);
  }

  /** A new status of a Jira ticket goes to Jira first; if Jira refuses, nothing changes here either. */
  @Patch(':id')
  async update(@Param('id') id: number, @Body() dto: UpdateTicketDto) {
    if (dto.status) {
      const ticket = await this.ticketService.findOne(id);
      if (ticket?.source === TicketSource.JIRA && ticket.status !== dto.status)
        await this.jiraService.changeStatus(ticket.ticket_no, dto.status);
    }
    return this.ticketService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: number) {
    return this.ticketService.remove(id);
  }
}
