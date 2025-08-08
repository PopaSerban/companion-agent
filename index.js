require('dotenv').config();
const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

// Main API router for all /api endpoints (including /api/generate-kdp-cover)
const apiRouter = require('./routes');
app.use('/api', apiRouter);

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

// Register routes
const generateBookImageRoute = require('./routes/generateBookImageRoute');
const generateBatchImagesRoute = require('./routes/generateBatchImagesRoute');
const generateWordSearchPuzzlesRoute = require('./routes/generateWordSearchPuzzlesRoute');
const generateAPlusContentRoute = require('./routes/generateAPlusContentRoute');
const decideOnCategoriesRoute = require('./routes/decideOnCategoriesRoute');
const getNicheDataRoute = require('./routes/getNicheDataRoute');
const suggestNicheAgentRoute = require('./routes/suggestNicheAgentRoute');
app.use('/api', generateBookImageRoute);
app.use('/api', generateBatchImagesRoute);
app.use('/api', generateWordSearchPuzzlesRoute);
app.use('/api', generateAPlusContentRoute);
app.use('/agent', decideOnCategoriesRoute);
app.use('/agent', getNicheDataRoute);
app.use('/agent', suggestNicheAgentRoute);

app.get('/', (req, res) => {
  res.send('Hello from Companion Agent!');
});

// Error-handling middleware (must be last)
const errorHandler = require('./middleware/errorHandler');
app.use(errorHandler);

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
