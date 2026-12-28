import type { SupabaseClient } from '@supabase/supabase-js';
import type { RequestHandler } from 'express';
import { unauthorized } from '../http/errors.ts';

export type SignedInUser = { id: string; email?: string };

declare global {
  namespace Express {
    interface Request {
      user?: SignedInUser;
    }
  }
}

const BEARER = /^Bearer (\S+)$/;

/**
 * Lets only signed-in users through.
 *
 * getClaims checks the token's signature here with Supabase's public key, which it caches.
 * Asking Supabase about every request would add a network call to each one. The price is that
 * a token still works after logout until it expires, one hour at most by default.
 */
export function requireUser(supabase: SupabaseClient): RequestHandler {
  return async (req, _res, next) => {
    const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw unauthorized();

    const { data, error } = await supabase.auth.getClaims(token).catch(() => ({ data: null, error: true }));
    // The project's public key is also a valid token, but it belongs to nobody.
    if (error || !data || data.claims.role !== 'authenticated') throw unauthorized();

    const { sub, email } = data.claims;
    req.user = { id: sub, email };
    next();
  };
}
