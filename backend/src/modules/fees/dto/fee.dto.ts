import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { FeeStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateFeeDto {
  @ApiPropertyOptional({ example: 'INV-101' })
  @IsOptional()
  @IsString()
  invoiceCode?: string;

  @ApiProperty({ description: 'Student database ID' })
  @IsString()
  @IsNotEmpty()
  studentId: string;

  @ApiPropertyOptional({ example: 'Term 1' })
  @IsOptional()
  @IsString()
  term?: string;

  @ApiProperty({ description: 'Invoice total in integer pesewas (e.g. 125000 = GHS 1,250)', example: 125000 })
  @IsInt()
  @Min(0)
  amountPesewas: number;

  @ApiPropertyOptional({ description: 'Initial paid amount in pesewas', default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  paidPesewas?: number;

  @ApiPropertyOptional({ example: '2026-10-01' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ enum: FeeStatus })
  @IsOptional()
  @IsEnum(FeeStatus)
  status?: FeeStatus;
}

export class UpdateFeeDto extends PartialType(CreateFeeDto) {}
