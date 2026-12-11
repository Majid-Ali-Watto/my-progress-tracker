import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_CATEGORIES } from './activity-category';
import { Activity } from './activity.entity';
import { CreateActivityDto } from './dto/create-activity.dto';
import { FilterActivityDto } from './dto/filter-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';

@Injectable()
export class ActivityService {
  constructor(
    @InjectRepository(Activity)
    private readonly repo: Repository<Activity>,
  ) {}

  /** Newest day first; within a day, most recently logged first. */
  list(filter: FilterActivityDto): Promise<Activity[]> {
    const q = this.repo.createQueryBuilder('a');
    if (filter.from) q.andWhere('a.date >= :from', { from: filter.from });
    if (filter.to) q.andWhere('a.date <= :to', { to: filter.to });
    if (filter.category) {
      q.andWhere('a.category = :category', { category: filter.category });
    }
    if (filter.search) {
      q.andWhere(
        "(LOWER(a.title) LIKE :s ESCAPE '\\' OR LOWER(a.notes) LIKE :s ESCAPE '\\')",
        { s: `%${escapeLike(filter.search.toLowerCase())}%` },
      );
    }
    return q.orderBy('a.date', 'DESC').addOrderBy('a.id', 'DESC').getMany();
  }

  /** Suggested categories first, then any custom ones already used. */
  async categories(): Promise<string[]> {
    const rows = await this.repo
      .createQueryBuilder('a')
      .select('DISTINCT a.category', 'category')
      .getRawMany<{ category: string }>();
    const custom = rows
      .map((r) => r.category)
      .filter((c) => c && !DEFAULT_CATEGORIES.includes(c))
      .sort();
    return [...DEFAULT_CATEGORIES, ...custom];
  }

  create(dto: CreateActivityDto): Promise<Activity> {
    return this.repo.save(this.repo.create(dto));
  }

  async update(id: number, dto: UpdateActivityDto): Promise<Activity> {
    const activity = await this.repo.findOneBy({ id });
    if (!activity) throw new NotFoundException(`Activity ${id} not found`);
    return this.repo.save(this.repo.merge(activity, dto));
  }

  async remove(id: number): Promise<void> {
    const { affected } = await this.repo.delete(id);
    if (!affected) throw new NotFoundException(`Activity ${id} not found`);
  }
}

/** Make %, _ and \ match literally in a LIKE pattern. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}
