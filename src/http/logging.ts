import { randomUUID } from 'node:crypto';
import { pino, type DestinationStream, type Logger } from 'pino';
import { pinoHttp } from 'pino-http';

type AnyError = { type?: string; name?: string; message?: string; code?: unknown; status?: unknown; requestId?: unknown; stack?: string };

/** Errors of outside services can hold what a user wrote or a whole database row, so only these fields are logged. */
const err = ({ type, name, message, code, status, requestId, stack }: AnyError) =>
  ({ type: type ?? name, message, code, status, requestId, stack });

export function createLogger(level: string, destination?: DestinationStream): Logger {
  return pino({ level, serializers: { err } }, destination);
}

/** Gives each request an ID and logs one line when it ends. Bodies, headers and query strings may be private. */
export function logRequests(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    serializers: {
      err,
      req: ({ id, method, url }: { id: string; method: string; url: string }) => ({ id, method, path: url.split('?')[0] }),
      res: ({ statusCode }: { statusCode: number }) => ({ status: statusCode }),
    },
    customLogLevel: (_req, res, error) => (error || res.statusCode >= 500 ? 'error' : 'info'),
    autoLogging: { ignore: (req) => req.url?.startsWith('/health') ?? false },
  });
}
