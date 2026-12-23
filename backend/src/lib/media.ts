import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { MediaCategory } from '@prisma/client';
import { ApiError } from './http';

export const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const DOCUMENT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

export function getUploadsRootDir(): string {
  return path.resolve(process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads'));
}

export function isImageOnlyCategory(category: MediaCategory): boolean {
  return (
    category === MediaCategory.SCHOOL_LOGO ||
    category === MediaCategory.STUDENT_PHOTO ||
    category === MediaCategory.TEACHER_PHOTO
  );
}

/**
 * Verifies actual file magic bytes so spoofed HTML/SVG/JS uploads are rejected.
 */
export function detectVerifiedMimeType(buffer: Buffer, declaredMime?: string): string | null {
  if (buffer.length < 4) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  // DOCX (ZIP container): PK\x03\x04 — only accept when declared as DOCX
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04 &&
    declaredMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }

  return null;
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'file').replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  return base.slice(0, 120) || 'upload';
}

export function validateUploadBuffer(
  buffer: Buffer,
  category: MediaCategory,
  declaredMime?: string,
): { mimeType: string; extension: string } {
  const imageOnly = isImageOnlyCategory(category);
  const maxBytes = imageOnly ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;

  if (buffer.length === 0) {
    throw new ApiError(400, 'Uploaded file is empty.');
  }
  if (buffer.length > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new ApiError(413, `File exceeds the maximum allowed size of ${limitMb} MB.`);
  }

  const verifiedMime = detectVerifiedMimeType(buffer, declaredMime);
  const allowed = imageOnly ? IMAGE_MIME_TYPES : DOCUMENT_MIME_TYPES;

  if (!verifiedMime || !allowed.has(verifiedMime)) {
    throw new ApiError(
      400,
      imageOnly
        ? 'Only PNG, JPEG, or WebP images are allowed for logos and photos.'
        : 'Only PNG, JPEG, WebP, PDF, or DOCX files are allowed.',
    );
  }

  return {
    mimeType: verifiedMime,
    extension: MIME_TO_EXT[verifiedMime] || '.bin',
  };
}

export async function persistUploadFile(
  schoolId: string,
  category: MediaCategory,
  buffer: Buffer,
  extension: string,
): Promise<string> {
  const root = getUploadsRootDir();
  const safeSchool = schoolId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeCat = category.toLowerCase();
  const relDir = path.join(safeSchool, safeCat);
  const absDir = path.resolve(root, relDir);

  if (!absDir.startsWith(root)) {
    throw new ApiError(400, 'Invalid storage path.');
  }

  await fs.mkdir(absDir, { recursive: true });
  const fileName = `${Date.now()}-${crypto.randomUUID()}${extension}`;
  const absPath = path.join(absDir, fileName);
  await fs.writeFile(absPath, buffer);

  return path.join(relDir, fileName).replace(/\\/g, '/');
}

export function resolveStoredFilePath(storagePath: string): string {
  const root = getUploadsRootDir();
  const resolved = path.resolve(root, storagePath);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new ApiError(400, 'Invalid media storage path.');
  }
  return resolved;
}

export async function removeStoredFile(storagePath: string): Promise<void> {
  try {
    const absPath = resolveStoredFilePath(storagePath);
    await fs.unlink(absPath);
  } catch {
    // Ignore missing files during cleanup
  }
}
