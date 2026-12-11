/**
 * Ticket statuses are free-form lower_snake_case keys. These are the built-in ones;
 * Jira tickets keep their own workflow status (e.g. ready_for_qa).
 */
export enum TicketStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  DONE = 'done',
  QA = 'qa',
  READY_FOR_PROD = 'ready_for_prod',
  VERIFY_ON_PROD = 'verify_on_prod',
  CODE_REVIEW = 'code_review',
}

/** Built-in statuses in workflow order. Tickets may also hold other (e.g. Jira) statuses. */
export const DEFAULT_STATUSES: string[] = [
  TicketStatus.TODO,
  TicketStatus.IN_PROGRESS,
  TicketStatus.CODE_REVIEW,
  TicketStatus.QA,
  TicketStatus.READY_FOR_PROD,
  TicketStatus.VERIFY_ON_PROD,
  TicketStatus.DONE,
];

/** "Ready For QA" -> "ready_for_qa"; "To Do" -> the built-in "todo". */
export function toStatusKey(name: string): string {
  const key = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return key === 'to_do' ? TicketStatus.TODO : key;
}
