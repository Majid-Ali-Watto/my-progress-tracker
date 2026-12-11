import {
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
}
