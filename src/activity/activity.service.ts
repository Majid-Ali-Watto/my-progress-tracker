import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_CATEGORIES } from './activity-category';
import { Activity } from './activity.entity';
import {
  CreateActivityDto,
  MAX_DURATION_MINUTES,
} from './dto/create-activity.dto';
import { FilterActivityDto } from './dto/filter-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { MeetHistory, MeetSession, parseMeetHistory } from './meet-history';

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

  /**
   * Import joined sessions from Google Takeout's Meet history as `meeting` entries.
   * Sessions already imported (same Item Id) are skipped, so edits to earlier imports survive.
   */
  async importMeet(csv: string): Promise<ImportResult> {
    let history: MeetHistory;
    try {
      history = parseMeetHistory(csv);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    const known = new Set(
      (
        await this.repo
          .createQueryBuilder('a')
          .select('a.external_id', 'id')
          .where('a.external_id IS NOT NULL')
          .getRawMany<{ id: string }>()
      ).map((r) => r.id),
    );
    const fresh = history.sessions.filter((s) => !known.has(s.id));
    await this.repo.save(
      fresh.map((s) => this.repo.create(meetToActivity(s))),
      { chunk: 100 },
    );
    return {
      imported: fresh.length,
      alreadyImported: history.sessions.length - fresh.length,
      ignored: history.ignored,
    };
  }

  async update(id: number, dto: UpdateActivityDto): Promise<Activity> {
    const activity = await this.repo.findOneBy({ id });
    if (!activity) throw new NotFoundException(`Activity ${id} not found`);
    return this.repo.save(this.repo.merge(activity, dto));
  }

  findOne(id: number): Promise<Activity | null> {
    return this.repo.findOneBy({ id });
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

export interface ImportResult {
  imported: number;
  alreadyImported: number;
  /** Rows that weren't a joined session. */
  ignored: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Day and start time are local (the API runs in the user's time zone). */
function meetToActivity(s: MeetSession): Partial<Activity> {
  const minutes = Math.round((s.end.getTime() - s.start.getTime()) / 60_000);
  return {
    date: `${s.start.getFullYear()}-${pad(s.start.getMonth() + 1)}-${pad(s.start.getDate())}`,
    start_time: `${pad(s.start.getHours())}:${pad(s.start.getMinutes())}`,
    category: 'meeting',
    title: s.code ? `Google Meet ${s.code}` : 'Google Meet call',
    duration_minutes: Math.min(Math.max(minutes, 1), MAX_DURATION_MINUTES),
    platform: 'Google Meet',
    link: s.code ? `https://meet.google.com/${s.code}` : null,
    external_id: s.id,
  };
}
