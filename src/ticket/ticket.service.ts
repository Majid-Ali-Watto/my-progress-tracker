import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Raw, Repository } from 'typeorm';
import { DEFAULT_STATUSES } from './ticket-status';
import { Ticket } from './ticket.entity';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { FilterTicketDto } from './dto/filter-ticket.dto';

const NEWEST_FIRST = { createdAt: 'DESC', id: 'DESC' } as const;

/** SQLite stores createdAt as UTC text 'YYYY-MM-DD HH:MM:SS[.SSS]', so compare against the same format. */
export const toDbDatetime = (iso: string) =>
  new Date(iso).toISOString().replace('T', ' ').replace('Z', '');

@Injectable()
export class TicketService {
  constructor(
    @InjectRepository(Ticket)
    private repo: Repository<Ticket>,
  ) {}

  create(dto: CreateTicketDto) {
    const ticket = this.repo.create(dto);
    return this.repo.save(ticket);
  }

  findAll() {
    return this.repo.find({ order: NEWEST_FIRST });
  }

  /** Built-in statuses first, then any other status found on tickets. */
  async statuses(): Promise<string[]> {
    const rows = await this.repo
      .createQueryBuilder('t')
      .select('DISTINCT t.status', 'status')
      .getRawMany<{ status: string }>();
    const extra = rows
      .map((r) => r.status)
      .filter((s) => s && !DEFAULT_STATUSES.includes(s))
      .sort();
    return [...DEFAULT_STATUSES, ...extra];
  }

  findOne(id: number) {
    return this.repo.findOneBy({ id });
  }

  async update(id: number, dto: UpdateTicketDto) {
    const changes: Partial<Ticket> = { ...dto };
    if (dto.description !== undefined) {
      const ticket = await this.findOne(id);
      // The formatted copy would still show the old text.
      if ((ticket?.description ?? '') !== dto.description)
        changes.description_adf = null;
    }
    return this.repo.update(id, changes);
  }

  remove(id: number) {
    return this.repo.delete(id);
  }

  async filter(filterDto: FilterTicketDto) {
    const where: FindOptionsWhere<Ticket> = {};

    if (filterDto.type) {
      where.type = filterDto.type;
    }

    if (filterDto.status) {
      where.status = filterDto.status;
    }

    if (filterDto.source) {
      where.source = filterDto.source;
    }

    if (filterDto.from || filterDto.to) {
      const from = filterDto.from && toDbDatetime(filterDto.from);
      const to = filterDto.to && toDbDatetime(filterDto.to);
      where.createdAt = Raw(
        (col) =>
          [from && `${col} >= :from`, to && `${col} < :to`]
            .filter(Boolean)
            .join(' AND '),
        { from, to },
      );
    }

    const tickets = await this.repo.find({ where, order: NEWEST_FIRST });

    // Apply search filter if provided
    if (filterDto.search) {
      const searchTerm = filterDto.search.toLowerCase();
      return tickets.filter(
        (ticket) =>
          ticket.title?.toLowerCase().includes(searchTerm) ||
          ticket.description?.toLowerCase().includes(searchTerm) ||
          ticket.ticket_no?.toLowerCase().includes(searchTerm),
      );
    }

    return tickets;
  }
}
