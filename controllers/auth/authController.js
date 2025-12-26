// controllers/auth/authController.js
const supabase = require('../../services/supabase/supabaseClient');
const { USER_ROLES } = require('../../models/User');
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

// POST /signup
async function signup(req, res, next) {
  try {
    const { email, password, name, surname, dateOfBirth, role } = req.body;
    if (!email || !password || !name || !surname || !dateOfBirth || !role) {
      return res.status(400).json({ error: 'All fields are required.' });
    }
    if (!USER_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
    });

    if (authError) {
      if (authError.message.includes('User already registered')) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      return res.status(authError.status || 500).json({ error: authError.message });
    }
    
    if (!authData.user) {
        return res.status(400).json({ error: 'Signup failed, please try again.' });
    }

    const { data: userData, error: userError } = await supabase
      .from('users')
      .insert([
        { id: authData.user.id, email, name, surname, date_of_birth: dateOfBirth, role, credits: { total: 0, lifetimeSpent: 0, lastUpdated: new Date() } }
      ]).select();

    if (userError) {
      // This can happen if the auth user was created but the profile insertion failed.
      // A more robust implementation might delete the auth user here.
      if (userError.code === '23505') { // Postgres unique violation
        return res.status(409).json({ error: 'A user with this ID already has a profile.' });
      }
      return res.status(500).json({ error: `Failed to create user profile: ${userError.message}` });
    }


    // Best-effort, non-blocking initialization of per-user ImageKit folders
    if (USE_IMAGEKIT) {
      (async () => {
        try {
          const folderService = require('../../services/imagekit/folderService');
          const u = { id: authData.user.id };
          const root = folderService.getUserRootFolderName(u);
          // Ensure root and required subfolders exist
          await folderService.ensureFolderPath([root]);
          await Promise.all([
            folderService.ensureFolderPath([root, 'cover-photos']),
            folderService.ensureFolderPath([root, 'batch']),
            folderService.ensureFolderPath([root, 'a-plus-content']),
          ]);
          console.log('[SIGNUP] Initialized ImageKit folders for user', String(authData.user.id));
        } catch (e) {
          console.warn('[SIGNUP] ImageKit folder init failed:', e.message);
        }
      })();
    }

    const newUser = userData && userData[0] ? userData[0] : null;
    if (!newUser) {
      return res.status(500).json({ error: 'Failed to retrieve user profile after creation.' });
    }

    if (authData.session) {
      // User is signed in (e.g., auto-confirmation is enabled)
      res.status(201).json({ 
        id: newUser.id,
        role: newUser.role,
        token: authData.session.access_token,
      });
    } else {
      // User needs to confirm their email
      res.status(201).json({
        id: newUser.id,
        role: newUser.role,
        token: null,
        message: 'Signup successful. Please check your email to confirm your account.'
      });
    }
  } catch (err) {
    next(err);
  }
}

// POST /login
async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return res.status(error.status || 401).json({ error: error.message });
    }
    
    const { data: user, error: userError } = await supabase
        .from('users')
        .select('id, role')
        .eq('id', data.user.id)
        .single();

    if (userError) {
        return res.status(500).json({ error: userError.message });
    }

    res.json({ id: data.user.id, role: user.role, token: data.session.access_token });
  } catch (err) {
    next(err);
  }
}

module.exports = { signup, login };
