import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const DAY_OFF_KINDS = ['leave', 'holiday'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** POST /days-off: marks every listed day. A day that already has an entry is overwritten. */
export class CreateDaysOffDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(366)
  @Matches(DATE_PATTERN, { each: true, message: 'dates must be YYYY-MM-DD' })
  @IsDateString({ strict: true }, { each: true })
  dates: string[];

  @IsIn(DAY_OFF_KINDS)
  kind: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

/** GET /days-off query. Dates are inclusive. */
export class DayOffRangeDto {
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'from must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  from?: string;

  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'to must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  to?: string;
}
