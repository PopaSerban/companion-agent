import type { RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { HttpError } from '../http/errors.ts';

const MOST_FILES = 8;
const MOST_MB = 15;
const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp']);

const read = multer({
  storage: multer.memoryStorage(),
  limits: { files: MOST_FILES, fileSize: MOST_MB * 1024 * 1024 },
  fileFilter: (_req, { mimetype }, done) => {
    if (ALLOWED.has(mimetype)) done(null, true);
    else done(new HttpError(400, 'wrong_file_type', 'Use PNG, JPEG or WebP pictures.'));
  },
}).array('images', MOST_FILES);

/** Reads the pictures of a form into memory. */
export const readPictures: RequestHandler = (req, res, next) => {
  read(req, res, (error: unknown) => {
    next(error instanceof MulterError ? new HttpError(400, 'bad_upload', `${error.message}. Send up to ${MOST_FILES} pictures of ${MOST_MB} MB.`) : error);
  });
};
