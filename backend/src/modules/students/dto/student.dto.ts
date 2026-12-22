import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { RecordStatus } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateStudentDto {
  @ApiPropertyOptional({ example: 'EP-2026-010' })
  @IsOptional()
  @IsString()
  studentCode?: string;

  @ApiProperty({ example: 'Ama Serwaa Mensah' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: 'JHS 2' })
  @IsString()
  @IsNotEmpty()
  className: string;

  @ApiProperty({ example: 'Kwame Mensah' })
  @IsString()
  @IsNotEmpty()
  guardianName: string;

  @ApiProperty({ example: '024 555 0182' })
  @IsString()
  @IsNotEmpty()
  guardianPhone: string;

  @ApiPropertyOptional({ enum: RecordStatus, default: RecordStatus.ACTIVE })
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class UpdateStudentDto extends PartialType(CreateStudentDto) {}
