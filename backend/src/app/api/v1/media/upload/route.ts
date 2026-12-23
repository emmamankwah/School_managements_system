import { MediaCategory, Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute } from '@/lib/http';
import {
  persistUploadFile,
  sanitizeOriginalFilename,
  validateUploadBuffer,
} from '@/lib/media';
import { prisma } from '@/lib/prisma';

const CATEGORY_ALLOWED_ROLES: Record<MediaCategory, readonly Role[]> = {
  [MediaCategory.SCHOOL_LOGO]: [Role.HEADMASTER],
  [MediaCategory.STUDENT_PHOTO]: [Role.HEADMASTER, Role.TEACHER, Role.BURSAR],
  [MediaCategory.TEACHER_PHOTO]: [Role.HEADMASTER],
  [MediaCategory.ASSIGNMENT_FILE]: [Role.HEADMASTER, Role.TEACHER],
  [MediaCategory.SUBMISSION_FILE]: [Role.HEADMASTER, Role.TEACHER, Role.STUDENT],
  [MediaCategory.DOCUMENT]: [Role.HEADMASTER, Role.TEACHER, Role.BURSAR],
};

export async function POST(req: NextRequest) {
  return handleRoute(async () => {
    const user = await requireAuth(req);

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new ApiError(400, 'Request must be multipart/form-data containing a file.');
    }

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      throw new ApiError(400, 'Missing file field in multipart upload.');
    }

    const rawCategory = String(formData.get('category') || 'DOCUMENT').trim().toUpperCase();
    if (!Object.values(MediaCategory).includes(rawCategory as MediaCategory)) {
      throw new ApiError(400, `Unsupported media category "${rawCategory}".`);
    }
    const category = rawCategory as MediaCategory;
    assertRole(user, CATEGORY_ALLOWED_ROLES[category]);

    const entityId = String(formData.get('entityId') || '').trim() || undefined;
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const { mimeType, extension } = validateUploadBuffer(buffer, category, fileEntry.type);
    const originalName = sanitizeOriginalFilename(fileEntry.name || `upload${extension}`);

    const storagePath = await persistUploadFile(user.schoolId, category, buffer, extension);

    const asset = await prisma.mediaAsset.create({
      data: {
        schoolId: user.schoolId,
        uploadedByUserId: user.userId,
        category,
        originalName,
        mimeType,
        sizeBytes: buffer.length,
        storagePath,
      },
    });

    const url = `/api/v1/media/${asset.id}`;

    // Automatically attach URL when uploading a school logo or student/teacher passport photo
    if (category === MediaCategory.SCHOOL_LOGO) {
      await prisma.school.update({
        where: { id: user.schoolId },
        data: { logoUrl: url },
      });
    } else if (category === MediaCategory.STUDENT_PHOTO && entityId) {
      await prisma.student.updateMany({
        where: {
          schoolId: user.schoolId,
          OR: [{ id: entityId }, { studentCode: entityId }],
        },
        data: { photoUrl: url },
      });
    } else if (category === MediaCategory.TEACHER_PHOTO && entityId) {
      await prisma.teacher.updateMany({
        where: {
          schoolId: user.schoolId,
          OR: [{ id: entityId }, { teacherCode: entityId }],
        },
        data: { photoUrl: url },
      });
    }

    return NextResponse.json(
      {
        id: asset.id,
        url,
        category: asset.category,
        originalName: asset.originalName,
        mimeType: asset.mimeType,
        sizeBytes: asset.sizeBytes,
        createdAt: asset.createdAt,
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  });
}
