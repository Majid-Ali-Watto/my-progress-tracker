import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** A full day you don't need to work: a leave or a public holiday. One row per calendar day. */
@Entity()
export class DayOff {
  @PrimaryGeneratedColumn()
  id: number;

  /** YYYY-MM-DD (local date, no time zone). */
  @Index({ unique: true })
  @Column({ type: 'date' })
  date: string;

  /** 'leave' | 'holiday' */
  @Column({ type: 'text' })
  kind: string;

  /** Optional label, e.g. "Eid" or "Family trip". */
  @Column({ type: 'text', nullable: true })
  name: string | null;
}
