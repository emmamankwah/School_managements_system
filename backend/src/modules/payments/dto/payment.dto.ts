import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod, PaymentStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreatePaymentDto {
  @ApiPropertyOptional({ example: 'TXN-88299' })
  @IsOptional()
  @IsString()
  receiptCode?: string;

  @ApiProperty({ description: 'Student database ID' })
  @IsString()
  @IsNotEmpty()
  studentId: string;

  @ApiPropertyOptional({ description: 'Optional FeeInvoice ID to reconcile automatically' })
  @IsOptional()
  @IsString()
  feeInvoiceId?: string;

  @ApiPropertyOptional({ example: 'Term 1' })
  @IsOptional()
  @IsString()
  term?: string;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @ApiProperty({ description: 'Payment amount in integer pesewas (e.g. 50000 = GHS 500)', example: 50000 })
  @IsInt()
  @Min(1)
  amountPesewas: number;

  @ApiPropertyOptional({ example: '2026-11-28T10:30:00Z' })
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @ApiPropertyOptional({ enum: PaymentStatus, default: PaymentStatus.SUCCESSFUL })
  @IsOptional()
  @IsEnum(PaymentStatus)
  status?: PaymentStatus;

  @ApiPropertyOptional({ description: 'External payment provider reference (Paystack / MoMo)' })
  @IsOptional()
  @IsString()
  providerRef?: string;
}

export class UpdatePaymentStatusDto {
  @ApiProperty({ enum: PaymentStatus })
  @IsEnum(PaymentStatus)
  status: PaymentStatus;
}
