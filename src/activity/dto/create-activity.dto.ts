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

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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
  @Max(4 * 5 * 8 * 60)
  duration_minutes?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  link?: string;
}
