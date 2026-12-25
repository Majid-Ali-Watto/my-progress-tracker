import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';
import { TicketStatus } from './ticket-status';

export enum TicketType {
  OPERATION = 'operation',
  SPRINT = 'sprint',
}

export enum TicketSource {
  MANUAL = 'manual',
  JIRA = 'jira',
}

@Entity()
export class Ticket {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column({ nullable: true })
  link: string;

  @Column({
    type: 'text',
    default: TicketType.OPERATION,
  })
  type: TicketType;

  @Column({
    type: 'text',
    default: TicketStatus.TODO,
  })
  status: string;

  @Column({ nullable: true })
  description: string;

  /** Jira's own formatted description (Atlassian Document Format); null when there is none or `description` was edited here. */
  @Column({ type: 'simple-json', nullable: true })
  description_adf: object | null;

  /** Who reported the Jira issue. */
  @Column({ type: 'text', nullable: true })
  reporter: string | null;

  @Column({ nullable: true })
  ticket_no: string;

  /** Time logged in Jira, sub-tasks included, in minutes. Null for manual tickets or none logged. */
  @Column({ type: 'integer', nullable: true })
  time_spent_minutes: number | null;

  @Column({ type: 'text', default: TicketSource.MANUAL })
  source: TicketSource;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
}
