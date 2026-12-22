import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { RecordStatus } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateTeacherDto {
  @ApiPropertyOptional({ example: 'T-030' })
  @IsOptional()
  @IsString()
  teacherCode?: string;

  @ApiProperty({ example: 'Esi Addo' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: 'Mathematics' })
  @IsString()
  @IsNotEmpty()
  subject: string;

  @ApiProperty({ example: 'JHS 2' })
  @IsString()
  @IsNotEmpty()
  className: string;

  @ApiProperty({ example: '024 621 0918' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ enum: RecordStatus, default: RecordStatus.ACTIVE })
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class UpdateTeacherDto extends PartialType(CreateTeacherDto) {}
