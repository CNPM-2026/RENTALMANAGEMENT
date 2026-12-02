import { describe, expect, it, vi } from 'vitest';
import { validateUploadedImages } from '../../src/config/multer';

describe('validateUploadedImages with upload.single (req.file)', () => {
  it('rejects a non-image file uploaded in req.file (avatar)', async () => {
    const req = {
      file: {
        originalname: 'avatar.png',
        buffer: Buffer.from('not-a-real-png'),
      },
    };
    const next = vi.fn();

    await validateUploadedImages(req, {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );
  });

  it('allows a valid PNG file uploaded in req.file', async () => {
    const req = {
      file: {
        originalname: 'avatar.png',
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      },
    };
    const next = vi.fn();

    await validateUploadedImages(req, {}, next);

    expect(next).toHaveBeenCalledWith();
  });
});
