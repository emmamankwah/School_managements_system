import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class UpdateSchoolSettingsDto {
  // Profile
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  schoolName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  motto?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  headmasterName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bursarName?: string;

  @ApiPropertyOptional({ example: '#3177df' })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'brandColor must be a 6-digit hex color.' })
  brandColor?: string;

  // Academic
  @ApiPropertyOptional({ example: '2026/27' })
  @IsOptional()
  @IsString()
  academicYear?: string;

  @ApiPropertyOptional({ example: 'Term 1' })
  @IsOptional()
  @IsString()
  currentTerm?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  terms?: string[];

  @ApiPropertyOptional({ example: '2026-09-07' })
  @IsOptional()
  @IsDateString()
  termStartDate?: string;

  @ApiPropertyOptional({ example: '2026-12-18' })
  @IsOptional()
  @IsDateString()
  termEndDate?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  caWeight?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  examWeight?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 99 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  gradeAThreshold?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 98 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(98)
  gradeBThreshold?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 97 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(97)
  gradeCThreshold?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 96 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(96)
  gradeDThreshold?: number;

  // Finance
  @ApiPropertyOptional({ enum: ['GHS', 'USD', 'GBP', 'EUR'] })
  @IsOptional()
  @IsIn(['GHS', 'USD', 'GBP', 'EUR'])
  currencyCode?: string;

  @ApiPropertyOptional({ description: 'Default term fee in integer pesewas' })
  @IsOptional()
  @IsInt()
  @Min(0)
  defaultTermFeePesewas?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  paymentGraceDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowPartPayment?: boolean;

  @ApiPropertyOptional({ enum: PaymentMethod, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(PaymentMethod, { each: true })
  acceptedChannels?: PaymentMethod[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  momoProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  momoMerchantId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  invoicePrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  receiptPrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  lateFeePenaltyPercent?: number;

  // Controls
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  compactMode?: boolean;

  @ApiPropertyOptional({ enum: [10, 25, 50, 100] })
  @IsOptional()
  @IsIn([10, 25, 50, 100])
  rowsPerPageDefault?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableCsvExport?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  portalNotice?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  smsFeeReminders?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  smsAttendanceAlerts?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  emailWeeklyDigest?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  portalMaintenanceLock?: boolean;

  @ApiPropertyOptional({ description: 'Optional audit log section tag (e.g., academic, finance)' })
  @IsOptional()
  @IsString()
  section?: string;
}
