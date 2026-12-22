import { Role } from '@prisma/client';
import type { AuthenticatedUser } from './auth';
import { prisma } from './prisma';

/**
 * Returns restricted student IDs for STUDENT (own profile) and PARENT (verified GuardianStudent links).
 * Returns null for staff roles (HEADMASTER, TEACHER, BURSAR) who have school-wide visibility
 * on endpoints permitted by their role.
 */
export async function getScopedStudentIds(user: AuthenticatedUser): Promise<string[] | null> {
  if (user.role === Role.STUDENT) {
    const student = await prisma.student.findFirst({
      where: { schoolId: user.schoolId, userId: user.userId },
      select: { id: true },
    });
    return student ? [student.id] : [];
  }

  if (user.role === Role.PARENT) {
    const links = await prisma.guardianStudent.findMany({
      where: { guardianUserId: user.userId, student: { schoolId: user.schoolId } },
      select: { studentId: true },
    });
    return links.map((link) => link.studentId);
  }

  return null;
}
