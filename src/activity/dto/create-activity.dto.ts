import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CATEGORY_PATTERN } from '../activity-category';

/** 4 weeks of Jira-style 8-hour days. */
export const MAX_DURATION_MINUTES = 4 * 5 * 8 * 60;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateActivityDto {
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  date: string;

  @IsString()
  @MaxLength(40)
  @Matches(CATEGORY_PATTERN, { message: 'category must be lower_snake_case' })
  category: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title: string;

  /** Minutes spent, up to 4 weeks of Jira-style 8-hour days (the UI accepts "2d 4h"). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_DURATION_MINUTES)
  duration_minutes?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  link?: string;

  /** Meetings only: Google Meet, Zoom, Teams, phone… (null clears it). */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  platform?: string | null;

  /** Meetings only: when it started, HH:MM local time (null clears it). */
  @IsOptional()
  @Matches(TIME_PATTERN, { message: 'start_time must be HH:MM' })
  start_time?: string | null;
}
