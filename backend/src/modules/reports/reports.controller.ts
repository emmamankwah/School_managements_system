import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { CreateReportSnapshotDto } from './dto/report-snapshot.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  @ApiQuery({ name: 'term', required: false, example: 'Term 1' })
  @ApiOperation({
    summary: 'Aggregated analytics (Headmaster: all 5 domains; Bursar: strictly Finance & Payments)',
  })
  getAnalytics(@CurrentUser() user: AuthenticatedUser, @Query('term') term?: string) {
    return this.reportsService.getAnalytics(user, term);
  }

  @Get('snapshots')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  listSnapshots(@CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.listSnapshots(user);
  }

  @Post('snapshots')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  createSnapshot(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateReportSnapshotDto) {
    return this.reportsService.createSnapshot(user, dto);
  }

  @Delete('snapshots/:id')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  deleteSnapshot(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.reportsService.deleteSnapshot(user, id);
  }
}
