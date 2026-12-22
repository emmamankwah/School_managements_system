import { Injectable, NotFoundException } from '@nestjs/common';
import { AnnouncementStatus, Prisma, Role } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/auth-user.type';
import { generateCode } from '../../common/utils/domain.utils';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcement.dto';

@Injectable()
export class AnnouncementsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: AuthenticatedUser, query: PaginationQueryDto) {
    const where: Prisma.AnnouncementWhereInput = { schoolId: user.schoolId };

    // Non-staff roles only see published announcements
    if (user.role === Role.STUDENT || user.role === Role.PARENT) {
      where.status = AnnouncementStatus.PUBLISHED;
    } else if (
      query.status &&
      Object.values(AnnouncementStatus).includes(query.status as AnnouncementStatus)
    ) {
      where.status = query.status as AnnouncementStatus;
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
      this.prisma.announcement.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.pageSize,
      }),
      this.prisma.announcement.count({ where }),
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

  create(user: AuthenticatedUser, dto: CreateAnnouncementDto) {
    return this.prisma.announcement.create({
      data: {
        schoolId: user.schoolId,
        code: dto.code?.trim() || generateCode('AN'),
        title: dto.title.trim(),
        body: dto.body?.trim() ?? '',
        audience: dto.audience.trim(),
        publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : new Date(),
        status: dto.status ?? AnnouncementStatus.PUBLISHED,
        createdByUserId: user.userId,
      },
    });
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateAnnouncementDto) {
    const existing = await this.prisma.announcement.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Announcement not found.');

    return this.prisma.announcement.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.body !== undefined && { body: dto.body.trim() }),
        ...(dto.audience !== undefined && { audience: dto.audience.trim() }),
        ...(dto.publishedAt !== undefined && { publishedAt: new Date(dto.publishedAt) }),
        ...(dto.status !== undefined && { status: dto.status }),
      },
    });
  }

  async remove(user: AuthenticatedUser, id: string) {
    const existing = await this.prisma.announcement.findFirst({
      where: { id, schoolId: user.schoolId },
    });
    if (!existing) throw new NotFoundException('Announcement not found.');
    await this.prisma.announcement.delete({ where: { id } });
    return { deleted: true, id };
  }
}
