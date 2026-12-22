import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CalendarEventType } from '@prisma/client';
import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateCalendarEventDto {
  @ApiPropertyOptional({ example: 'EV-105' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: 'End of Term Examinations' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ example: '2026-12-07' })
  @IsDateString()
  eventDate: string;

  @ApiPropertyOptional({ enum: CalendarEventType, default: CalendarEventType.ACADEMIC })
  @IsOptional()
  @IsEnum(CalendarEventType)
  type?: CalendarEventType;

  @ApiProperty({ example: 'All students' })
  @IsString()
  @IsNotEmpty()
  audience: string;
}

export class UpdateCalendarEventDto extends PartialType(CreateCalendarEventDto) {}
