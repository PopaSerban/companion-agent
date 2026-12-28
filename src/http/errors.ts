import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

/** An error whose message is safe and useful for the person calling the API. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  /** The cause goes to the log only. */
  constructor(status: number, code: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export const unauthorized = () => new HttpError(401, 'unauthorized', 'Unauthorized');

type Answer = { status: number; code: string; error: string };

function toAnswer(error: unknown): Answer {
  if (error instanceof ZodError) {
    const problems = error.issues.map(({ path, message }) => (path.length ? `${path.join('.')}: ${message}` : message));
    return { status: 400, code: 'validation_error', error: problems.join('; ') };
  }
  if (error instanceof HttpError) return { status: error.status, code: error.code, error: error.message };

  // Express and its body parser also put a 4xx status on errors that the caller caused.
  const { status, code, message } = error as { status?: unknown; code?: unknown; message?: unknown };
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return { status, code: typeof code === 'string' ? code : 'request_error', error: String(message) };
  }
  return { status: 500, code: 'internal_error', error: 'Something went wrong on our side. Please try again.' };
}

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, 'not_found', 'Not found'));
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  const answer = toAnswer(error);
  if (answer.status >= 500) req.log.error({ err: error }, 'request failed');

  // Half an answer cannot become an error answer. Express closes the connection instead.
  if (res.headersSent) return next(error);
  res.status(answer.status).json({ error: answer.error, code: answer.code, requestId: req.id });
};
