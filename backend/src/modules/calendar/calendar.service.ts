import { Injectable, NotFoundException } from '@nestjs/common';
import { CalendarEventType, Prisma } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateCode } from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCalendarEventDto, UpdateCalendarEventDto } from './dto/calendar.dto';

@Injectable()
export class CalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const where: Prisma.CalendarEventWhereInput = { schoolId: user.schoolId };

    if (query.status && Object.values(CalendarEventType).includes(query.status as CalendarEventType)) {
      where.type = query.status as CalendarEventType;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { code: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
        { audience: { contains: q, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.pageSize;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.calendarEvent.findMany({
        where,
        orderBy: { eventDate: 'asc' },
        skip,
        take: query.pageSize,
      }),
      this.prisma.calendarEvent.count({ where }),
    ]);

    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
    };
  }

  create(user: AuthenticatedUser, dto: CreateCalendarEventDto) {
    return this.prisma.calendarEvent.create({
      data: {
        schoolId: user.schoolId,
        code: dto.code?.trim() || generateCode('EV'),
        title: dto.title.trim(),
        eventDate: new Date(dto.eventDate),
        type: dto.type ?? CalendarEventType.ACADEMIC,
        audience: dto.audience.trim(),
        createdByUserId: user.userId,
      },
    });
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateCalendarEventDto) {
    const existing = await this.prisma.calendarEvent.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Calendar event not found.');

    return this.prisma.calendarEvent.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.eventDate !== undefined && { eventDate: new Date(dto.eventDate) }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.audience !== undefined && { audience: dto.audience.trim() }),
      },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.calendarEvent.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Calendar event not found.');
    await this.prisma.calendarEvent.delete({ where: { id } });
    return { deleted: true, id };
  }
}
