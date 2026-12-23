import fs from 'node:fs/promises';
import { Role } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { NO_STORE_HEADERS, requireAuth } from '@/lib/auth';
import { ApiError, handleRoute } from '@/lib/http';
import { removeStoredFile, resolveStoredFilePath } from '@/lib/media';
import { prisma } from '@/lib/prisma';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const { id } = await context.params;

    const asset = await prisma.mediaAsset.findUnique({
      where: { id },
    });

    if (!asset || (user.role !== Role.SUPER_ADMIN && asset.schoolId !== user.schoolId)) {
      throw new ApiError(404, 'Media file not found.');
    }

    const absPath = resolveStoredFilePath(asset.storagePath);
    let data: Buffer;
    try {
      data = await fs.readFile(absPath);
    } catch {
      throw new ApiError(404, 'Stored media file is no longer available on disk.');
    }

    const safeFileName = asset.originalName.replace(/"/g, '');
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': asset.mimeType,
        'Content-Length': String(data.length),
        'Content-Disposition': `inline; filename="${safeFileName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return handleRoute(async () => {
    const user = await requireAuth(req);
    const { id } = await context.params;

    const asset = await prisma.mediaAsset.findUnique({
      where: { id },
    });
    if (!asset || (user.role !== Role.SUPER_ADMIN && asset.schoolId !== user.schoolId)) {
      throw new ApiError(404, 'Media file not found.');
    }

    if (
      user.role !== Role.HEADMASTER &&
      user.role !== Role.SUPER_ADMIN &&
      asset.uploadedByUserId !== user.userId
    ) {
      throw new ApiError(403, 'You do not have permission to delete this file.');
    }

    await prisma.mediaAsset.delete({ where: { id } });
    await removeStoredFile(asset.storagePath);

    return NextResponse.json({ deleted: true, id }, { headers: NO_STORE_HEADERS });
  });
}
