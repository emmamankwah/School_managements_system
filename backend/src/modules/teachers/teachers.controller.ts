import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { CreateTeacherDto, UpdateTeacherDto } from './dto/teacher.dto';
import { TeachersService } from './teachers.service';

@ApiTags('Teachers')
@ApiBearerAuth()
@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachersService: TeachersService) {}

  @Get()
  @Roles(Role.HEADMASTER, Role.TEACHER, Role.BURSAR)
  @ApiOperation({ summary: 'List teachers in the institution' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PaginationQueryDto) {
    return this.teachersService.findAll(user, query);
  }

  @Get(':id')
  @Roles(Role.HEADMASTER, Role.TEACHER, Role.BURSAR)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.teachersService.findOne(user, id);
  }

  @Post()
  @Roles(Role.HEADMASTER)
  @ApiOperation({ summary: 'Add a teacher (Headmaster only)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateTeacherDto) {
    return this.teachersService.create(user, dto);
  }

  @Patch(':id')
  @Roles(Role.HEADMASTER)
  @ApiOperation({ summary: 'Update a teacher (Headmaster only)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateTeacherDto,
  ) {
    return this.teachersService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(Role.HEADMASTER)
  @ApiOperation({ summary: 'Delete a teacher (Headmaster only)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.teachersService.remove(user, id);
  }
}
