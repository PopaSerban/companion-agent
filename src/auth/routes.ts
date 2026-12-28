import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import { z } from 'zod';
import type { Profiles } from '../account/profiles.ts';
import { HttpError, unauthorized } from '../http/errors.ts';
import { tokenOf } from './requireUser.ts';
import type { SupabaseAuth } from './supabaseAuth.ts';

const Login = z.object({ email: z.string().trim().email(), password: z.string().min(1) });
const Signup = Login.extend({
  name: z.string().trim().min(1).max(200),
  surname: z.string().trim().min(1).max(200),
  dateOfBirth: z.string().date(),
});
const ResetRequest = z.object({ email: z.string().trim().email() });
const NewPassword = z.object({ newPassword: z.string().min(8) });

/** The routes that work without being signed in. */
export function authRoutes(auth: SupabaseAuth, admin: SupabaseClient, profiles: Profiles): Router {
  const router = Router();

  router.post('/api/auth/signup', async (req, res) => {
    const { email, password, ...person } = Signup.parse(req.body);
    const { user, session } = await auth.signUp({ email, password });
    try {
      await profiles.create({ id: user.id, email, ...person });
    } catch (error) {
      // Only a new account gets a session here. Without its profile it could never sign up again.
      if (session) await admin.auth.admin.deleteUser(user.id);
      throw error;
    }
    const message = session ? undefined : 'Signup successful. Please check your email to confirm your account.';
    res.status(201).json({ id: user.id, role: 'basic', token: session?.access_token ?? null, message });
  });

  router.post('/api/auth/login', async (req, res) => {
    const { user, access_token: token } = await auth.signIn(Login.parse(req.body));
    const { role } = await profiles.get(user.id);
    res.json({ id: user.id, role, token });
  });

  router.post('/api/auth/logout', async (req, res) => {
    const token = tokenOf(req);
    if (!token) throw unauthorized();
    // "local" leaves the other devices of this person signed in.
    const { error } = await admin.auth.admin.signOut(token, 'local');
    const isOver = !error || [401, 403, 404].includes(error.status ?? 0);
    if (!isOver) throw isAuthRetryableFetchError(error) ? new HttpError(503, 'auth_unavailable', 'We cannot sign you out right now. Please try again.') : error;
    res.json({ message: 'Successfully logged out' });
  });

  router.post('/api/auth/recover/request', async (req, res) => {
    const { email } = ResetRequest.parse(req.body);
    const error = await auth.sendResetLink(email);
    if (error) req.log.warn({ err: error }, 'could not send a reset link');
    res.json({ message: 'If an account with that email exists, a password reset link will be sent.' });
  });

  router.post('/api/auth/recover/confirm', async (req, res) => {
    const { token } = req.body ?? {};
    if (typeof token !== 'string' || !token) throw unauthorized();
    await auth.updateOwner(token, { password: NewPassword.parse(req.body).newPassword });
    res.json({ message: 'Password has been reset successfully.' });
  });

  return router;
}
