import type { RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import sharp, { type Metadata } from 'sharp';
import { HttpError } from '../http/errors.ts';

const MOST_FILES = 8;
const MOST_MB = 15;
/** A small file can unpack to gigabytes. Our largest cover has 18 million pixels. */
const MOST_PIXELS = 40_000_000;
const MOST_FIELDS = 12;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp']);
const wrongType = () => new HttpError(400, 'wrong_file_type', 'Use PNG, JPEG or WebP pictures.');

type Limits = { files: number; mb: number };

/** Reads the pictures in one field of a form into memory. */
export function readPictures(field: string, { files, mb }: Limits = { files: MOST_FILES, mb: MOST_MB }): RequestHandler {
  const form = multer({
    storage: multer.memoryStorage(),
    limits: { files, fileSize: mb * 1024 * 1024, fields: MOST_FIELDS, fieldSize: 16 * 1024 },
    fileFilter: (_req, { mimetype }, done) => {
      if (ALLOWED.has(mimetype)) done(null, true);
      else done(wrongType());
    },
  }).array(field, files);
  const advice = files === 1 ? `Send one picture of up to ${mb} MB.` : `Send up to ${files} pictures of ${mb} MB.`;

  return (req, res, next) => {
    form(req, res, (error: unknown) => {
      next(error instanceof MulterError ? new HttpError(400, 'bad_upload', `${error.message}. ${advice}`) : error);
    });
  };
}

/** The browser only claims what a file is. This looks inside. */
export async function inspectPicture(buffer: Buffer): Promise<{ format: string; hasAlpha: boolean }> {
  // This reads only the header, so a huge picture is refused before it is unpacked.
  const { format, hasAlpha = false, width = 0, height = 0 } = await sharp(buffer, { limitInputPixels: false })
    .metadata()
    .catch((): Partial<Metadata> => ({}));
  if (!format || !ALLOWED.has(`image/${format}`)) throw wrongType();
  if (width * height > MOST_PIXELS) throw new HttpError(400, 'picture_too_large', 'Use pictures of up to 40 megapixels.');
  return { format, hasAlpha };
}

/** Our own coloring pages are transparent, and a model may see that as black, so they get white paper. */
export async function preparePicture({ buffer, mimetype }: Express.Multer.File): Promise<{ data: Buffer; type: string }> {
  const { hasAlpha } = await inspectPicture(buffer);
  if (!hasAlpha) return { data: buffer, type: mimetype };
  return { data: await sharp(buffer, { limitInputPixels: MOST_PIXELS }).flatten({ background: 'white' }).png().toBuffer(), type: 'image/png' };
}
