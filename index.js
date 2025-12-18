require('dotenv').config();
const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

// Ensure DB indexes for active sessions (one document per user + TTL on expiresAt)
(async () => {
  try {
    const { ensureActiveSessionIndexes } = require('./services/mongoDb/sessionsService');
    const { ensureCreditTransactionsIndexes } = require('./services/mongoDb/creditsService');
    const { ensureBillingEventsIndexes } = require('./services/mongoDb/billingEventsService');
    await ensureActiveSessionIndexes();
    await ensureCreditTransactionsIndexes();
    await ensureBillingEventsIndexes();
    console.log('[startup] Active session indexes ensured');
    console.log('[startup] Credit and billing event indexes ensured');
  } catch (e) {
    console.warn('[startup] Failed to ensure active session indexes:', e.message);
  }
})();

// Stripe webhook (must receive raw body, before JSON parsing and auth)
const stripeWebhookRoute = require('./routes/billing/stripeWebhookRoute');
app.use('/webhook/stripe', stripeWebhookRoute);

// JSON parsing for all other routes
app.use(express.json());

// Dev CORS disable (for local frontend testing)
if (process.env.DISABLE_CORS === 'true') {
  app.use((req, res, next) => {
    const origin = req.headers.origin || '*';
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Vary', 'Origin');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });
}

// Public auth routes (signup/login) under /api/auth
const authRoute = require('./routes/auth/authRoute');
const recoverRoute = require('./routes/auth/recoverRoute');
app.use('/api/auth', authRoute);
app.use('/api/auth', recoverRoute);

// Secure HTTP headers
const helmet = require('helmet');
app.use(helmet());

// Rate limiting
const rateLimit = require('express-rate-limit');
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true, // Return rate limit info in the RateLimit-* headers
  legacyHeaders: false, // Disable the X-RateLimit-* headers
  message: {
    error: 'Too many requests, please try again later.'
  }
});
app.use(apiLimiter);

// Auth middleware: apply globally (internal allowlist keeps public endpoints open)
const authMiddleware = require('./middleware/auth');
app.use(authMiddleware);

// Register protected routes
const generateKdpCoverRoute = require('./routes/kdp/generateKdpCoverRoute');
const generateBookImageRoute = require('./routes/generateBookImageRoute');
const generateBatchImagesRoute = require('./routes/generateBatchImagesRoute');
const kbiBatchGeneratorRoute = require('./routes/kbiBatchGeneratorRoute');
const nanoBananaEditRoute = require('./routes/nanoBananaEditRoute');
const generateWordSearchPuzzlesRoute = require('./routes/generateWordSearchPuzzlesRoute');
const generateAPlusContentRoute = require('./routes/generateAPlusContentRoute');
const decideOnCategoriesRoute = require('./routes/decideOnCategoriesRoute');
const getNicheDataRoute = require('./routes/getNicheDataRoute');
const suggestNicheAgentRoute = require('./routes/suggestNicheAgentRoute');
const logoutRoute = require('./routes/auth/logoutRoute');
const userProfileRoute = require('./routes/user/userProfileRoute');
const storageRoute = require('./routes/storage/storageRoute');
const sessionRoute = require('./routes/session/sessionRoute');
const billingRoute = require('./routes/billing/billingRoute');
app.use('/api', generateKdpCoverRoute);
app.use('/api', generateBookImageRoute);
app.use('/api', generateBatchImagesRoute);
app.use('/api', kbiBatchGeneratorRoute);
app.use('/api', nanoBananaEditRoute);
app.use('/api', generateWordSearchPuzzlesRoute);
app.use('/api', generateAPlusContentRoute);
app.use('/api', storageRoute);
app.use('/api', sessionRoute);
app.use('/api', logoutRoute);
app.use('/api/user', userProfileRoute);
app.use('/agent', decideOnCategoriesRoute);
app.use('/agent', getNicheDataRoute);
app.use('/agent', suggestNicheAgentRoute);
app.use('/billing', billingRoute);

app.get('/', (req, res) => {
  res.send('Hello from Companion Agent!');
});

// Error-handling middleware (must be last)
const errorHandler = require('./middleware/errorHandler');
app.use(errorHandler);

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
