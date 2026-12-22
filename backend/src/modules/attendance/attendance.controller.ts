import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { AttendanceService } from './attendance.service';
import { CreateAttendanceDto, UpdateAttendanceDto } from './dto/attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get()
  @Roles(Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT)
  @ApiOperation({ summary: 'List attendance records (scoped for Student and Parent roles)' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.attendanceService.findAll(user, query);
  }

  @Post()
  @Roles(Role.HEADMASTER, Role.TEACHER)
  @ApiOperation({ summary: 'Record or update attendance for a student on a date' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateAttendanceDto) {
    return this.attendanceService.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.HEADMASTER, Role.TEACHER)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateAttendanceDto,
  ) {
    return this.attendanceService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.HEADMASTER, Role.TEACHER)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.attendanceService.remove(user, id);
  }
}
