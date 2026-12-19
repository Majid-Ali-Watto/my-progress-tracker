import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Work that isn't a ticket: a meeting, a code review, learning, support… */
@Entity()
export class Activity {
  @PrimaryGeneratedColumn()
  id: number;

  /** Day the work happened, YYYY-MM-DD (local date, no time zone). */
  @Index()
  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'text' })
  category: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'integer', nullable: true })
  duration_minutes: number | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'text', nullable: true })
  link: string | null;

  /** Where a meeting took place: Google Meet, Zoom, Teams, a phone call… */
  @Column({ type: 'text', nullable: true })
  platform: string | null;

  /** When a meeting started, HH:MM local time. */
  @Column({ type: 'text', nullable: true })
  start_time: string | null;

  /** Id of the imported source row (Google Meet "Item Id"); keeps re-imports from duplicating. */
  @Index({ unique: true })
  @Column({ type: 'text', nullable: true })
  external_id: string | null;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
}
