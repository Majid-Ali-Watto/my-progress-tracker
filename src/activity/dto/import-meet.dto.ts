import { IsString, MaxLength, MinLength } from 'class-validator';

/** Raw text of Takeout's `conference_history_records.csv`. */
export class ImportMeetDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10_000_000)
  csv: string;
}
