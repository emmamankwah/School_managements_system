import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Min } from 'class-validator';

export class CreateReportSnapshotDto {
  @ApiProperty({ example: 'Term 1 Finance Collection Snapshot' })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty({ example: 'finance' })
  @IsString()
  @IsNotEmpty()
  tab: string;

  @ApiProperty({ example: 'Finance & Fees' })
  @IsString()
  @IsNotEmpty()
  tabLabel: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  summaryNote?: string;

  @ApiProperty({ example: 'Term 1 · All classes' })
  @IsString()
  @IsNotEmpty()
  filterSummary: string;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(0)
  rowCount: number;

  @ApiProperty({ type: Object })
  @IsObject()
  filters: Record<string, unknown>;

  @ApiProperty({ type: [Object] })
  @IsArray()
  kpis: Array<Record<string, unknown>>;
}
