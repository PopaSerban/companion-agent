import { createClient, isAuthRetryableFetchError, type AuthError, type Session, type User } from '@supabase/supabase-js';
import { HttpError, unauthorized } from '../http/errors.ts';

type Settings = { url: string; anonKey: string; resetPage: string };
type Credentials = { email: string; password: string };

const unavailable = () => new HttpError(503, 'auth_unavailable', 'The sign-in service does not answer. Please try again.');

function toHttpError(error: AuthError): HttpError {
  const { status, code, message } = error;
  if (isAuthRetryableFetchError(error) || !status || status >= 500) return unavailable();
  if (code === 'user_already_exists' || code === 'email_exists') {
    return new HttpError(409, 'email_taken', 'An account with this email already exists.');
  }
  return new HttpError(status, code ?? 'auth_error', message);
}

/** What people do with Supabase Auth before they are signed in, or with only their own token. */
export class SupabaseAuth {
  private readonly settings: Settings;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  /** The session is missing while the email address waits to be confirmed. */
  async signUp(credentials: Credentials): Promise<{ user: User; session: Session | null }> {
    const { data, error } = await this.connect().signUp(credentials);
    if (error) throw toHttpError(error);
    if (!data.user) throw unavailable();
    return { user: data.user, session: data.session };
  }

  async signIn(credentials: Credentials): Promise<Session> {
    const { data, error } = await this.connect().signInWithPassword(credentials);
    if (error) throw toHttpError(error);
    return data.session;
  }

  /** The answer must not tell whether the account exists, so the caller only logs the error. */
  async sendResetLink(email: string): Promise<AuthError | null> {
    const { error } = await this.connect().resetPasswordForEmail(email, { redirectTo: this.settings.resetPage });
    return error;
  }

  /**
   * Changes the email or password of the token's owner. supabase-js can do this only for somebody
   * it has signed in, and the server has just the token.
   */
  async updateOwner(token: string, changes: { email: string } | { password: string }): Promise<void> {
    const { url, anonKey } = this.settings;
    const response = await fetch(`${url}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    }).catch(() => { throw unavailable(); });
    if (response.ok) return;

    const { status } = response;
    if (status === 401 || status === 403) throw unauthorized();
    if (status >= 500) throw unavailable();
    const body = (await response.json().catch(() => ({}))) as { error_code?: string; msg?: string };
    if (body.error_code === 'email_exists') throw new HttpError(409, 'email_taken', 'An account with this email already exists.');
    throw new HttpError(status, body.error_code ?? 'auth_error', body.msg ?? 'The change was refused.');
  }

  /** A client remembers who signed in last, so sharing one would mix up users. */
  private connect() {
    return createClient(this.settings.url, this.settings.anonKey, { auth: { autoRefreshToken: false, persistSession: false } }).auth;
  }
}
