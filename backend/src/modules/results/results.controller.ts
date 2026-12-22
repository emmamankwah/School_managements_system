import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { CreateResultDto, UpdateResultDto } from './dto/result.dto';
import { ResultsService } from './results.service';

@ApiTags('Results')
@ApiBearerAuth()
@Controller('results')
export class ResultsController {
  constructor(private readonly resultsService: ResultsService) {}

  @Get()
  @Roles(Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT)
  @ApiOperation({ summary: 'List academic results (scoped for Student and Parent roles)' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.resultsService.findAll(user, query);
  }

  @Post()
  @Roles(Role.HEADMASTER, Role.TEACHER)
  @ApiOperation({ summary: 'Record a student result (server computes total & grade from school thresholds)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateResultDto) {
    return this.resultsService.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.HEADMASTER, Role.TEACHER)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateResultDto,
  ) {
    return this.resultsService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.HEADMASTER, Role.TEACHER)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.resultsService.remove(user, id);
  }
}
