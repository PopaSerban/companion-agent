import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { loadConfig } from '../config.ts';
import { ROLES, findAccount, setCredits, setRole } from './accounts.ts';

// Runs only where the .env file with the secret key is, so no web address can change credits or roles.
const HELP = `Shows or changes one account.

  npm run account -- you@example.com
  npm run account -- you@example.com --credits 500 --role admin

  --credits  the new balance, 0 or more
  --role     ${ROLES.join(', ')}`;

const Options = z.object({
  credits: z.coerce.number().int().min(0).max(100_000).optional(),
  role: z.enum(ROLES).optional(),
});

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { credits: { type: 'string' }, role: { type: 'string' } },
  });
  const [email] = positionals;
  if (!email || positionals.length > 1) throw new Error(HELP);
  const { credits, role } = Options.parse(values);

  const { url, serviceRoleKey } = loadConfig(process.env).supabase;
  const supabase = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const account = await findAccount(supabase, email);
  if (credits !== undefined) await setCredits(supabase, account, credits);
  if (role) await setRole(supabase, account, role);

  const now = await findAccount(supabase, email);
  console.log(`${now.email}: ${now.credits?.total ?? 0} credits, role ${now.role}`);
} catch (error) {
  const problem = error instanceof z.ZodError ? `${error.issues[0]?.path}: ${error.issues[0]?.message}\n\n${HELP}` : (error as Error).message;
  console.error(problem);
  process.exitCode = 1;
}
