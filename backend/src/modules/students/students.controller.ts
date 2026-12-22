import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { CreateStudentDto, UpdateStudentDto } from './dto/student.dto';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @Roles(Role.HEADMASTER, Role.TEACHER, Role.BURSAR, Role.STUDENT, Role.PARENT)
  @ApiOperation({ summary: 'List students (automatically scoped for Student and Parent roles)' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.studentsService.findAll(user, query);
  }

  @Get(':id')
  @Roles(Role.HEADMASTER, Role.TEACHER, Role.BURSAR, Role.STUDENT, Role.PARENT)
  @ApiOperation({ summary: 'Get a single student record' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.studentsService.findOne(user, id);
  }

  @Post()
  @Roles(Role.HEADMASTER, Role.BURSAR)
  @ApiOperation({ summary: 'Enroll a new student' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStudentDto) {
    return this.studentsService.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.HEADMASTER, Role.BURSAR)
  @ApiOperation({ summary: 'Update a student record' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.studentsService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.HEADMASTER)
  @ApiOperation({ summary: 'Delete a student record (Headmaster only)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.studentsService.remove(user, id);
  }
}
