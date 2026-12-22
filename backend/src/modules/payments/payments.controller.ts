import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { CreatePaymentDto, UpdatePaymentStatusDto } from './dto/payment.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @Get()
  @Roles(Role.HEADMASTER, Role.BURSAR, Role.PARENT)
  @ApiOperation({ summary: 'List payments (Parent role scoped to linked children)' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.paymentsService.findAll(user, query);
  }

  @ApiBearerAuth()
  @Post()
  @Roles(Role.HEADMASTER, Role.BURSAR)
  @ApiOperation({ summary: 'Record a payment and atomically reconcile linked fee invoice' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.create(user, dto);
  }

  @ApiBearerAuth()
  @Patch(':id/status')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  @ApiOperation({ summary: 'Update payment status and reconcile linked invoice ledger' })
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdatePaymentStatusDto,
  ) {
    return this.paymentsService.updateStatus(user, id, dto);
  }

  @Public()
  @Post('webhooks/paystack')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Paystack HMAC-SHA512 verified webhook for Mobile Money & Card settlements' })
  paystackWebhook(
    @Headers('x-paystack-signature') signature: string | undefined,
    @Req() req: Request & { rawBody?: Buffer },
    @Body() body: Record<string, unknown>,
  ) {
    return this.paymentsService.handlePaystackWebhook(signature, req.rawBody, body);
  }
}
