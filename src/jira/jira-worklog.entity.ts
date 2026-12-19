import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** One of the user's own Jira worklogs: time logged on an issue on a given day. */
@Entity()
export class JiraWorklog {
  /** Jira's worklog id. */
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Index()
  @Column({ type: 'text' })
  issue_key: string;

  @Column({ type: 'text', default: '' })
  issue_title: string;

  /** The parent issue when the worklog is on a sub-task (e.g. MAR-2144 for MAR-2248). */
  @Column({ type: 'text', nullable: true })
  parent_key: string | null;

  /** The day the work was done, YYYY-MM-DD in the time zone it was logged in. */
  @Index()
  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'integer' })
  minutes: number;
}
