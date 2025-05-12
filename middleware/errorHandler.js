// middleware/errorHandler.js
// Express error-handling middleware for consistent error responses

function errorHandler(err, req, res, next) {
  const isDev = process.env.NODE_ENV !== 'production';
  let status = 500;
  let code = 'internal_error';
  let message = 'Internal server error';
  let details = undefined;

  // Zod validation errors
  if (err && err.name === 'ZodError') {
    status = 400;
    code = 'validation_error';
    message = err.errors?.map(e => e.message).join('; ') || 'Invalid input';
    details = err.errors;
  } else if (err && err.status) {
    // Custom error with status
    status = err.status;
    code = err.code || 'custom_error';
    message = err.message || 'An error occurred';
    details = err.details;
  } else if (err && err.name === 'UnauthorizedError') {
    // JWT/authorization errors
    status = 401;
    code = 'unauthorized';
    message = err.message || 'Unauthorized';
  } else if (err && err.name === 'NotFoundError') {
    status = 404;
    code = 'not_found';
    message = err.message || 'Not found';
  } else if (err && err.message) {
    message = err.message;
  }

  // Log error with request context
  console.error('[Error]', {
    method: req.method,
    url: req.originalUrl,
    body: req.body,
    status,
    code,
    message,
    stack: err.stack
  });

  const response = { error: message, code };
  if (isDev && err.stack) response.stack = err.stack;
  if (isDev && details) response.details = details;

  res.status(status).json(response);
}


module.exports = errorHandler;
