import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DayOff } from './day-off.entity';
import { CreateDaysOffDto, DayOffRangeDto } from './dto/day-off.dto';

@Injectable()
export class DayOffService {
  constructor(
    @InjectRepository(DayOff)
    private readonly repo: Repository<DayOff>,
  ) {}

  /** Oldest first. */
  list({ from, to }: DayOffRangeDto): Promise<DayOff[]> {
    const q = this.repo.createQueryBuilder('d');
    if (from) q.andWhere('d.date >= :from', { from });
    if (to) q.andWhere('d.date <= :to', { to });
    return q.orderBy('d.date', 'ASC').getMany();
  }

  async create(dto: CreateDaysOffDto): Promise<DayOff[]> {
    const dates = [...new Set(dto.dates)];
    const name = dto.name?.trim() || null;
    await this.repo.upsert(
      dates.map((date) => ({ date, kind: dto.kind, name })),
      ['date'],
    );
    return this.repo
      .createQueryBuilder('d')
      .where('d.date IN (:...dates)', { dates })
      .orderBy('d.date', 'ASC')
      .getMany();
  }

  findOne(id: number): Promise<DayOff | null> {
    return this.repo.findOneBy({ id });
  }

  async remove(id: number): Promise<void> {
    const { affected } = await this.repo.delete(id);
    if (!affected) throw new NotFoundException(`Day off ${id} not found`);
  }
}
