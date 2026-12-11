import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CATEGORY_PATTERN } from '../activity-category';
import { DATE_PATTERN } from './create-activity.dto';

/** GET /activities query. Dates are inclusive. */
export class FilterActivityDto {
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'from must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  from?: string;

  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'to must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  to?: string;

  @IsOptional()
  @Matches(CATEGORY_PATTERN, { message: 'category must be lower_snake_case' })
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
}
