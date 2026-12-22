import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateResultDto {
  @ApiProperty({ description: 'Student database ID' })
  @IsString()
  @IsNotEmpty()
  studentId: string;

  @ApiPropertyOptional({ example: 'Term 1' })
  @IsOptional()
  @IsString()
  term?: string;

  @ApiProperty({ example: 'Mathematics' })
  @IsString()
  @IsNotEmpty()
  subject: string;

  @ApiProperty({ example: 34, minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  caScore: number;

  @ApiProperty({ example: 52, minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  examScore: number;
}

export class UpdateResultDto extends PartialType(CreateResultDto) {}
