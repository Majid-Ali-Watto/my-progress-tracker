import {
  IsISO8601,
  IsOptional,
  IsEnum,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { TicketType, TicketSource } from '../ticket.entity';

export class FilterTicketDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(TicketType)
  type?: TicketType;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Matches(/^[a-z0-9_]+$/, { message: 'status must be lower_snake_case' })
  status?: string;

  @IsOptional()
  @IsEnum(TicketSource)
  source?: TicketSource;

  /** Created at or after this instant (ISO 8601, e.g. 2026-12-01T00:00:00.000Z). */
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  /** Created before this instant (exclusive). */
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}
