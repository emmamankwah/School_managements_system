import type { Prisma } from '@prisma/client';

export const USER_SAFE_SELECT = {
  id: true,
  schoolId: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  studentProfile: {
    select: { id: true, studentCode: true, fullName: true, className: true },
  },
  teacherProfile: {
    select: { id: true, teacherCode: true, fullName: true, subject: true, className: true },
  },
  guardianLinks: {
    select: {
      studentId: true,
      relationship: true,
      student: {
        select: { id: true, studentCode: true, fullName: true, className: true },
      },
    },
  },
} satisfies Prisma.UserSelect;
