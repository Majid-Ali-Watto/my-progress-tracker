import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { TicketType } from '../ticket.entity';

export class CreateTicketDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  link?: string;

  @IsEnum(TicketType)
  type: TicketType;

  @IsString()
  @MaxLength(50)
  @Matches(/^[a-z0-9_]+$/, { message: 'status must be lower_snake_case' })
  status: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  ticket_no?: string;
}
