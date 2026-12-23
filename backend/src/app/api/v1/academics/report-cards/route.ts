import { AttendanceStatus, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { computeGrade, DEFAULT_GRADE_THRESHOLDS, formatOrdinal, gradeRemark } from '@/lib/domain';
import { ApiError, handleRoute } from '@/lib/http';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req, [Role.HEADMASTER, Role.TEACHER, Role.STUDENT, Role.PARENT]);

    const school = await prisma.school.findUnique({
      where: { id: user.schoolId },
      include: { settings: true },
    });
    if (!school) throw new ApiError(404, 'School not found.');

    const term =
      req.nextUrl.searchParams.get('term')?.trim() || school.settings?.currentTerm || 'Term 1';
    const requestedStudentParam = req.nextUrl.searchParams.get('studentId')?.trim() || undefined;
    const requestedClass = req.nextUrl.searchParams.get('className')?.trim() || undefined;

    // Determine allowed student scope based on RBAC
    let allowedStudentIds: string[] | null = null;
    if (user.role === Role.STUDENT) {
      const own = await prisma.student.findFirst({
        where: { schoolId: user.schoolId, userId: user.userId },
        select: { id: true },
      });
      allowedStudentIds = own ? [own.id] : [];
    } else if (user.role === Role.PARENT) {
      const links = await prisma.guardianStudent.findMany({
        where: { guardianUserId: user.userId, student: { schoolId: user.schoolId } },
        select: { studentId: true },
      });
      allowedStudentIds = links.map((l) => l.studentId);
    }

    const students = await prisma.student.findMany({
      where: {
        schoolId: user.schoolId,
        ...(allowedStudentIds !== null ? { id: { in: allowedStudentIds } } : {}),
        ...(requestedClass ? { className: requestedClass } : {}),
        ...(requestedStudentParam
          ? {
              OR: [{ id: requestedStudentParam }, { studentCode: requestedStudentParam }],
            }
          : {}),
      },
      orderBy: [{ className: 'asc' }, { fullName: 'asc' }],
    });

    if (students.length === 0) {
      return NextResponse.json({ term, data: [] }, { headers: NO_STORE_HEADERS });
    }

    // Fetch all results for the classes represented so we can compute accurate class ranks
    const classNames = Array.from(new Set(students.map((s) => s.className)));
    const [allClassStudents, allClassResults, attendanceRows, classrooms] = await Promise.all([
      prisma.student.findMany({
        where: { schoolId: user.schoolId, className: { in: classNames } },
        select: { id: true, className: true },
      }),
      prisma.result.findMany({
        where: { schoolId: user.schoolId, term, className: { in: classNames } },
        orderBy: { subject: 'asc' },
      }),
      prisma.attendance.findMany({
        where: {
          schoolId: user.schoolId,
          term,
          studentId: { in: students.map((s) => s.id) },
        },
      }),
      prisma.classroom.findMany({
        where: { schoolId: user.schoolId, name: { in: classNames } },
        select: { name: true, classTeacherName: true },
      }),
    ]);

    const classTeacherMap = new Map<string, string>();
    for (const cls of classrooms) {
      classTeacherMap.set(cls.name, cls.classTeacherName);
    }

    // Compute per-student averages across each class for ranking
    const resultsByStudent = new Map<string, typeof allClassResults>();
    for (const r of allClassResults) {
      const list = resultsByStudent.get(r.studentId) ?? [];
      list.push(r);
      resultsByStudent.set(r.studentId, list);
    }

    const classRankings = new Map<string, Map<string, { rank: number; classSize: number }>>();
    for (const clsName of classNames) {
      const peers = allClassStudents.filter((s) => s.className === clsName);
      const scored = peers.map((peer) => {
        const peerRes = resultsByStudent.get(peer.id) ?? [];
        const avg =
          peerRes.length > 0
            ? peerRes.reduce((sum, r) => sum + r.totalScore, 0) / peerRes.length
            : -1;
        return { studentId: peer.id, avg };
      });
      scored.sort((a, b) => b.avg - a.avg);

      const rankMap = new Map<string, { rank: number; classSize: number }>();
      let currentRank = 1;
      for (let i = 0; i < scored.length; i++) {
        if (i > 0 && scored[i].avg < scored[i - 1].avg) {
          currentRank = i + 1;
        }
        rankMap.set(scored[i].studentId, { rank: currentRank, classSize: peers.length });
      }
      classRankings.set(clsName, rankMap);
    }

    const thresholds = school.settings
      ? {
          gradeAThreshold: school.settings.gradeAThreshold,
          gradeBThreshold: school.settings.gradeBThreshold,
          gradeCThreshold: school.settings.gradeCThreshold,
          gradeDThreshold: school.settings.gradeDThreshold,
        }
      : DEFAULT_GRADE_THRESHOLDS;

    const cards = students.map((student) => {
      const studentResults = resultsByStudent.get(student.id) ?? [];
      const totalMarks =
        Math.round(studentResults.reduce((sum, r) => sum + r.totalScore, 0) * 10) / 10;
      const averageScore =
        studentResults.length > 0
          ? Math.round((totalMarks / studentResults.length) * 10) / 10
          : 0;
      const overallGrade = computeGrade(averageScore, thresholds);
      const rankInfo = classRankings.get(student.className)?.get(student.id) ?? {
        rank: 1,
        classSize: 1,
      };

      const studentAttend = attendanceRows.filter((a) => a.studentId === student.id);
      const present = studentAttend.filter((a) => a.status === AttendanceStatus.PRESENT).length;
      const absent = studentAttend.filter((a) => a.status === AttendanceStatus.ABSENT).length;
      const late = studentAttend.filter((a) => a.status === AttendanceStatus.LATE).length;
      const excused = studentAttend.filter((a) => a.status === AttendanceStatus.EXCUSED).length;
      const totalDays = studentAttend.length;
      const attendanceRate =
        totalDays > 0 ? Math.round(((present + late) / totalDays) * 1000) / 10 : 100;

      const headmasterRemark =
        averageScore >= thresholds.gradeAThreshold
          ? 'Outstanding academic performance. Keep up the exemplary standard!'
          : averageScore >= thresholds.gradeBThreshold
            ? 'Very good term performance. Consistent effort will yield top honors.'
            : averageScore >= thresholds.gradeCThreshold
              ? 'Good progress shown this term. Focus more on weaker subjects.'
              : averageScore >= thresholds.gradeDThreshold
                ? 'Satisfactory effort. Extra revision and guided study recommended.'
                : 'Needs closer academic supervision and structured remedial support.';

      return {
        school: {
          schoolName: school.schoolName,
          location: school.location,
          motto: school.motto,
          contactPhone: school.contactPhone,
          contactEmail: school.contactEmail,
          headmasterName: school.headmasterName,
          brandColor: school.brandColor,
          logoUrl: school.logoUrl,
          academicYear: school.settings?.academicYear ?? '2026/27',
          caWeight: school.settings?.caWeight ?? 40,
          examWeight: school.settings?.examWeight ?? 60,
          thresholds,
        },
        term,
        student: {
          id: student.id,
          studentCode: student.studentCode,
          fullName: student.fullName,
          className: student.className,
          guardianName: student.guardianName,
          guardianPhone: student.guardianPhone,
          status: student.status,
          classTeacherName: classTeacherMap.get(student.className) || 'Class Teacher',
        },
        summary: {
          subjectCount: studentResults.length,
          totalMarks,
          averageScore,
          overallGrade,
          overallRemark: gradeRemark(overallGrade),
          classRank: rankInfo.rank,
          classSize: rankInfo.classSize,
          positionLabel: `${formatOrdinal(rankInfo.rank)} of ${rankInfo.classSize}`,
          headmasterRemark,
        },
        attendance: {
          totalDays,
          present,
          absent,
          late,
          excused,
          ratePercent: attendanceRate,
        },
        subjects: studentResults.map((r) => ({
          id: r.id,
          subject: r.subject,
          caScore: r.caScore,
          examScore: r.examScore,
          totalScore: r.totalScore,
          grade: r.grade,
          remark: gradeRemark(r.grade),
        })),
      };
    });

    return NextResponse.json({ term, data: cards }, { headers: NO_STORE_HEADERS });
  });
}
