import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import type { Request, RequestHandler } from 'express';
import { HttpError, unauthorized } from '../http/errors.ts';

export type SignedInUser = { id: string; email?: string };

declare global {
  namespace Express {
    interface Request {
      user?: SignedInUser;
    }
  }
}

/** The signed-in user of a request that has passed requireUser. */
export function userOf(req: Request): SignedInUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

const BEARER = /^Bearer (\S+)$/;
export const tokenOf = (req: Request): string | undefined => BEARER.exec(req.headers.authorization ?? '')?.[1];
const READS = new Set(['GET', 'HEAD']);

/** An outage must not look like an expired login, or the web app would sign everybody out. */
function refusal(error: unknown): HttpError {
  return isAuthRetryableFetchError(error)
    ? new HttpError(503, 'auth_unavailable', 'We cannot check your login right now. Please try again.')
    : unauthorized();
}

/**
 * Lets only signed-in users through.
 *
 * getClaims checks the token's signature here with Supabase's public key, which it caches, so
 * reading costs no extra network call. Anything that can change data also asks Supabase whether
 * the session still exists. A token copied before a logout can then read until it expires, but
 * it cannot spend credits or delete files.
 */
export function requireUser(supabase: SupabaseClient): RequestHandler {
  return async (req, _res, next) => {
    const token = tokenOf(req);
    if (!token) throw unauthorized();

    const { data, error } = await supabase.auth.getClaims(token).catch((cause: unknown) => ({ data: null, error: cause }));
    // The project's public key is also a valid token, but it belongs to nobody.
    if (error || !data || data.claims.role !== 'authenticated') throw refusal(error);

    if (!READS.has(req.method)) {
      const session = await supabase.auth.getUser(token);
      if (session.error) throw refusal(session.error);
    }

    const { sub, email } = data.claims;
    req.user = { id: sub, email };
    next();
  };
}
