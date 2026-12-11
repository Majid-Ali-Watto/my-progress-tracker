import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

/** Body of POST /jira/sync: either `days` or `since`, not both. */
export class SyncJiraDto {
  /** Import issues updated in the last N days. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;

  /** Or: import issues updated on or after this date (YYYY-MM-DD). */
  @IsOptional()
  @IsDateString({ strict: true })
  since?: string;
}
