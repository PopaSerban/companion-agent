
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

// Route imports
const stripeWebhookRoute = require('./routes/billing/stripeWebhookRoute');
const authRoute = require('./routes/auth/authRoute');
const recoverRoute = require('./routes/auth/recoverRoute');
const generateKdpCoverRoute = require('./routes/kdp/generateKdpCoverRoute');
const generateFalBookCoverRoute = require('./routes/kdp/generateFalBookCoverRoute');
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
const billingRoute = require('./routes/billing/billingRoute');
const dashboardRoute = require('./routes/dashboard/dashboardRoute');
const projectsRoute = require('./routes/projects/projectsRoute');
const imagesRoute = require('./routes/images/imagesRoute');

// Middleware imports
const authMiddleware = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const port = process.env.PORT || 3000;

// Stripe webhook (must receive raw body, before JSON parsing)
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
app.use('/api/auth', authRoute);
app.use('/api/auth', recoverRoute);
app.use('/api/auth', logoutRoute);

// Secure HTTP headers
app.use(helmet());

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  standardHeaders: true, // Return rate limit info in the RateLimit-* headers
  legacyHeaders: false, // Disable the X-RateLimit-* headers
  message: {
    error: 'Too many requests, please try again later.'
  }
});
app.use(apiLimiter);

// Auth middleware: apply globally (internal allowlist keeps public endpoints open)
app.use(authMiddleware);

// Register protected routes
app.use('/api', generateKdpCoverRoute);
app.use('/api', generateFalBookCoverRoute);
app.use('/api', generateBookImageRoute);
app.use('/api', generateBatchImagesRoute);
app.use('/api', kbiBatchGeneratorRoute);
app.use('/api', nanoBananaEditRoute);
app.use('/api', generateWordSearchPuzzlesRoute);
app.use('/api', generateAPlusContentRoute);
app.use('/api', storageRoute);
app.use('/api/user', userProfileRoute);
app.use('/api', dashboardRoute);
app.use('/api', projectsRoute);
app.use('/api', imagesRoute);
app.use('/agent', decideOnCategoriesRoute);
app.use('/agent', getNicheDataRoute);
app.use('/agent', suggestNicheAgentRoute);
app.use('/billing', billingRoute);

app.get('/', (req, res) => {
  res.send('Hello from Companion Agent!');
});

// Error-handling middleware (must be last)
app.use(errorHandler);

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
