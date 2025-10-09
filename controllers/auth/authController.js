// controllers/auth/authController.js
const bcrypt = require('bcrypt');
const { connectToDatabase } = require('../../utils/db');
const { getUserCollection, buildUser, USER_ROLES } = require('../../models/User');
const { issueUserToken } = require('../../utils/jwt');
const { createSession, revokeAllSessionsForUser } = require('../../services/mongoDb/sessionsService');
const { sendPasswordChangedNotification } = require('../../services/email/emailService');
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
    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const existing = await users.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'User already exists.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = buildUser({ email, passwordHash, name, surname, dateOfBirth, role });
    await users.insertOne(user);
    const { passwordHash: _, ...userSafe } = user;
    // Issue token and create session (sliding inactivity handled by middleware)
    const { token, jti } = issueUserToken({ ...userSafe, _id: user._id });
    await createSession({ userId: user._id, jti });

    // Best-effort, non-blocking initialization of per-user ImageKit folders
    if (USE_IMAGEKIT) {
      (async () => {
        try {
          const folderService = require('../../services/imagekit/folderService');
          const u = { id: user._id };
          const root = folderService.getUserRootFolderName(u);
          // Ensure root and required subfolders exist
          await folderService.ensureFolderPath([root]);
          await Promise.all([
            folderService.ensureFolderPath([root, 'cover-photos']),
            folderService.ensureFolderPath([root, 'batch']),
            folderService.ensureFolderPath([root, 'a-plus-content']),
          ]);
          console.log('[SIGNUP] Initialized ImageKit folders for user', String(user._id));
        } catch (e) {
          console.warn('[SIGNUP] ImageKit folder init failed:', e.message);
        }
      })();
    }

    res.status(201).json({ id: user._id, role: user.role, token });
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
    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const user = await users.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const { passwordHash, ...userSafe } = user;
    const { token, jti } = issueUserToken({ ...userSafe, _id: user._id });
    await createSession({ userId: user._id, jti });
    res.json({ id: user._id, role: user.role, token });
  } catch (err) {
    next(err);
  }
}

// POST /change-password
async function changePassword(req, res, next) {
  try {
    const { email, oldPassword, newPassword } = req.body || {};
    if (!email || !oldPassword || !newPassword) {
      return res.status(400).json({ error: 'Email, oldPassword and newPassword are required.' });
    }

    const db = await connectToDatabase();
    const users = getUserCollection(db);
    const user = await users.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const ok = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await users.updateOne(
      { _id: user._id },
      { $set: { passwordHash: newHash, passwordChangedAt: new Date() } }
    );

    // Invalidate all existing sessions for this user
    await revokeAllSessionsForUser(user._id);

    // // Notify user (non-blocking best-effort)
    // try {
    //   await sendPasswordChangedNotification(user.email, {
    //     ip: req.ip,
    //     userAgent: req.headers['user-agent'],
    //     time: new Date().toISOString()
    //   });
    // } catch (e) {
    //   // Swallow email errors to not block password change
    // }

    return res.status(200).json({ message: 'Password updated' });
  } catch (err) {
    next(err);
  }
}

module.exports = { signup, login, changePassword };
