import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { CreateFeeDto, UpdateFeeDto } from './dto/fee.dto';
import { FeesService } from './fees.service';

@ApiTags('Fees')
@ApiBearerAuth()
@Controller('fees')
export class FeesController {
  constructor(private readonly feesService: FeesService) {}

  @Get()
  @Roles(Role.HEADMASTER, Role.BURSAR, Role.PARENT)
  @ApiOperation({ summary: 'List fee invoices (Parent role scoped to linked children)' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.feesService.findAll(user, query);
  }

  @Post()
  @Roles(Role.HEADMASTER, Role.BURSAR)
  @ApiOperation({ summary: 'Create a fee invoice in integer pesewas' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateFeeDto) {
    return this.feesService.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateFeeDto,
  ) {
    return this.feesService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.feesService.remove(user, id);
  }
}
