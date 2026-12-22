import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { AnnouncementStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateAnnouncementDto {
  @ApiPropertyOptional({ example: 'AN-30' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: 'Mid-term break schedule announced' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiProperty({ example: 'Students & parents' })
  @IsString()
  @IsNotEmpty()
  audience: string;

  @ApiPropertyOptional({ example: '2026-11-28' })
  @IsOptional()
  @IsDateString()
  publishedAt?: string;

  @ApiPropertyOptional({ enum: AnnouncementStatus, default: AnnouncementStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(AnnouncementStatus)
  status?: AnnouncementStatus;
}

export class UpdateAnnouncementDto extends PartialType(CreateAnnouncementDto) {}
