import { Router } from 'express';
import { z } from 'zod';
import { tokenOf, userOf, type SignedInUser } from '../auth/requireUser.ts';
import type { SupabaseAuth } from '../auth/supabaseAuth.ts';
import type { Profile, Profiles } from './profiles.ts';

/** Everything a user may change. Zod drops all other fields, such as credits and role. */
const Changes = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  surname: z.string().trim().min(1).max(200).optional(),
  dateOfBirth: z.string().date().optional(),
  email: z.string().trim().email().optional(),
});

/** Supabase Auth holds the confirmed address, so it wins over the copy in the profile. */
const withEmail = (profile: Profile, user: SignedInUser) => ({ ...profile, email: user.email ?? profile.email });

export function accountRoutes(profiles: Profiles, auth: SupabaseAuth): Router {
  const router = Router();

  router.get('/api/dashboard', async (req, res) => {
    res.json(await profiles.dashboard(userOf(req).id));
  });

  router.get('/api/user/me', async (req, res) => {
    const user = userOf(req);
    res.json(withEmail(await profiles.get(user.id), user));
  });

  router.patch('/api/user/me', async (req, res) => {
    const user = userOf(req);
    const { email, dateOfBirth, ...names } = Changes.parse(req.body);
    // Supabase may ask the person to confirm the new address first.
    if (email && email !== user.email) await auth.updateOwner(tokenOf(req)!, { email });

    const changes = { ...names, ...(dateOfBirth && { date_of_birth: dateOfBirth }) };
    const hasChanges = Object.keys(changes).length > 0;
    const profile = hasChanges ? await profiles.update(user.id, changes) : await profiles.get(user.id);
    res.json({ success: true, user: withEmail(profile, user) });
  });

  return router;
}
