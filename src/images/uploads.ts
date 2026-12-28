import type { RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import sharp from 'sharp';
import { HttpError } from '../http/errors.ts';

const MOST_FILES = 8;
const MOST_MB = 15;
const MOST_FIELDS = 12;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp']);
const wrongType = () => new HttpError(400, 'wrong_file_type', 'Use PNG, JPEG or WebP pictures.');

const forms = multer({
  storage: multer.memoryStorage(),
  limits: { files: MOST_FILES, fileSize: MOST_MB * 1024 * 1024, fields: MOST_FIELDS, fieldSize: 16 * 1024 },
  fileFilter: (_req, { mimetype }, done) => {
    if (ALLOWED.has(mimetype)) done(null, true);
    else done(wrongType());
  },
});

/** Reads the pictures in one field of a form into memory. */
export const readPictures = (field: string): RequestHandler => (req, res, next) => {
  forms.array(field, MOST_FILES)(req, res, (error: unknown) => {
    next(error instanceof MulterError ? new HttpError(400, 'bad_upload', `${error.message}. Send up to ${MOST_FILES} pictures of ${MOST_MB} MB.`) : error);
  });
};

/** The browser only claims what a file is. This looks inside. */
export async function checkPicture(file: Buffer): Promise<void> {
  const { format } = await sharp(file).metadata().catch(() => ({ format: undefined }));
  if (!format || !ALLOWED.has(`image/${format}`)) throw wrongType();
}
