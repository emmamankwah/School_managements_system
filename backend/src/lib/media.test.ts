import { MediaCategory } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ApiError } from './http';
import {
  detectVerifiedMimeType,
  sanitizeOriginalFilename,
  validateUploadBuffer,
} from './media';

describe('media upload magic-byte verification & sanitization', () => {
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const pdfBuf = Buffer.from('%PDF-1.7\n1 0 obj\n', 'ascii');
  const htmlSpoofBuf = Buffer.from('<script>alert(1)</script>', 'utf8');

  it('detects real PNG, JPEG, and PDF signatures and rejects spoofed HTML/SVG', () => {
    expect(detectVerifiedMimeType(pngBuf)).toBe('image/png');
    expect(detectVerifiedMimeType(jpegBuf)).toBe('image/jpeg');
    expect(detectVerifiedMimeType(pdfBuf)).toBe('application/pdf');
    expect(detectVerifiedMimeType(htmlSpoofBuf, 'image/png')).toBeNull();
  });

  it('enforces image-only restrictions on logos/photos and allows PDF on assignments', () => {
    expect(validateUploadBuffer(pngBuf, MediaCategory.SCHOOL_LOGO)).toEqual({
      mimeType: 'image/png',
      extension: '.png',
    });

    expect(() => validateUploadBuffer(pdfBuf, MediaCategory.STUDENT_PHOTO)).toThrow(ApiError);
    expect(() =>
      validateUploadBuffer(htmlSpoofBuf, MediaCategory.ASSIGNMENT_FILE, 'image/png'),
    ).toThrow(ApiError);

    expect(validateUploadBuffer(pdfBuf, MediaCategory.ASSIGNMENT_FILE)).toEqual({
      mimeType: 'application/pdf',
      extension: '.pdf',
    });
  });

  it('sanitizes path traversal characters from uploaded filenames', () => {
    expect(sanitizeOriginalFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeOriginalFilename('report <2026>.pdf')).toBe('report _2026_.pdf');
  });
});
