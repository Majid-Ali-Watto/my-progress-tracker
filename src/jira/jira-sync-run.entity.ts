import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type SyncTrigger = 'manual' | 'auto';

/** One finished Jira sync, kept as history and as the watermark for incremental syncs. */
@Entity()
export class JiraSyncRun {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  trigger: SyncTrigger;

  /**
   * True for "everything updated since the last incremental sync" runs (background
   * syncs and "Sync now"). Only these move the watermark: each one starts where the
   * previous one did, so together they cover every update.
   */
  @Column({ type: 'boolean', default: false })
  incremental: boolean;

  /** The JQL period, e.g. "-3d" or "2026-11-01". */
  @Column({ type: 'text' })
  period: string;

  @Column({ type: 'datetime' })
  startedAt: Date;

  @Column({ type: 'datetime' })
  finishedAt: Date;

  @Column({ type: 'integer', default: 0 })
  fetched: number;

  @Column({ type: 'integer', default: 0 })
  created: number;

  @Column({ type: 'integer', default: 0 })
  updated: number;

  /** Issues whose worklogs were refreshed; null for runs before worklogs were synced. */
  @Column({ type: 'integer', nullable: true })
  worklogIssues: number | null;

  /** Set when the run failed. */
  @Column({ type: 'text', nullable: true })
  error: string | null;
}
