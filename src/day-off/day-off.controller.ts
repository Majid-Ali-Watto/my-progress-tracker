import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { DayOffService } from './day-off.service';
import { CreateDaysOffDto, DayOffRangeDto } from './dto/day-off.dto';

@Controller('days-off')
export class DayOffController {
  constructor(private readonly dayOffService: DayOffService) {}

  @Get()
  list(@Query() range: DayOffRangeDto) {
    return this.dayOffService.list(range);
  }

  @Post()
  create(@Body() dto: CreateDaysOffDto) {
    return this.dayOffService.create(dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.dayOffService.remove(id);
  }
}
