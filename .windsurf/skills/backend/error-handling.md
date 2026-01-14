# Backend Error Handling Patterns

**Skills:** error-handling, custom-errors, error-middleware, express-errors

---

## Custom Error Classes

Create semantic error types for better error handling:

```javascript
// utils/errors.js
class AppError extends Error {
  constructor(message, statusCode, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.timestamp = new Date().toISOString();
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, errors = []) {
    super(message, 400);
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

class NotFoundError extends AppError {
  constructor(resource) {
    super(`${resource} not found`, 404);
    this.name = 'NotFoundError';
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
    this.name = 'UnauthorizedError';
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403);
    this.name = 'ForbiddenError';
  }
}

class ConflictError extends AppError {
  constructor(message) {
    super(message, 409);
    this.name = 'ConflictError';
  }
}

module.exports = {
  AppError,
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError
};
```

---

## Centralized Error Handler

```javascript
// middleware/errorHandler.js
const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  // Set defaults
  err.statusCode = err.statusCode || 500;
  err.message = err.message || 'Internal Server Error';

  // Log error with context
  logger.error('Error occurred', {
    timestamp: new Date().toISOString(),
    error: err.name,
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    userId: req.user?.id,
    statusCode: err.statusCode
  });

  // Operational errors (expected) - send to client
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        message: err.message,
        ...(err.errors && { errors: err.errors })
      }
    });
  }

  // Programming errors (unexpected) - don't leak details
  if (process.env.NODE_ENV === 'production') {
    return res.status(500).json({
      success: false,
      error: { message: 'An unexpected error occurred' }
    });
  }

  // Development: send full error details
  res.status(err.statusCode).json({
    success: false,
    error: {
      message: err.message,
      stack: err.stack,
      ...(err.errors && { errors: err.errors })
    }
  });
};

module.exports = errorHandler;
```

**Register it last in index.js:**
```javascript
// All routes first
app.use('/api', routes);

// Error handler MUST be last
app.use(errorHandler);
```

---

## Controller Error Pattern

### Basic Try-Catch ✅
```javascript
exports.getUser = async (req, res, next) => {
  try {
    const userId = req.params.id;
    const user = await userService.getUserById(userId);
    
    if (!user) {
      throw new NotFoundError('User');
    }
    
    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};
```

### Async Handler Wrapper ✅ (Better)
```javascript
// utils/asyncHandler.js
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
```

**Usage:**
```javascript
const asyncHandler = require('../utils/asyncHandler');

exports.getUser = asyncHandler(async (req, res) => {
  const userId = req.params.id;
  const user = await userService.getUserById(userId);
  
  if (!user) {
    throw new NotFoundError('User');
  }
  
  res.json({ success: true, data: user });
});
```

---

## Service Error Patterns

### Throw Semantic Errors ✅
```javascript
exports.getUserById = async (userId) => {
  const user = await User.findById(userId);
  
  if (!user) {
    throw new NotFoundError('User');
  }
  
  return sanitizeUser(user);
};

exports.createUser = async (userData) => {
  const existing = await User.findOne({ email: userData.email });
  
  if (existing) {
    throw new ConflictError('User with this email already exists');
  }
  
  return await User.create(userData);
};

exports.updateUser = async (userId, updates) => {
  // Validate ownership or permissions
  if (!canUpdate) {
    throw new ForbiddenError('You do not have permission to update this user');
  }
  
  const user = await User.findByIdAndUpdate(userId, updates, { new: true });
  
  if (!user) {
    throw new NotFoundError('User');
  }
  
  return sanitizeUser(user);
};
```

---

## Error Throwing Quick Reference

```javascript
// Resource not found
throw new NotFoundError('User');
throw new NotFoundError('Order');

// Resource already exists
throw new ConflictError('User with this email already exists');
throw new ConflictError('Username is taken');

// Invalid input
throw new ValidationError('Invalid input', [
  { field: 'email', message: 'Invalid email format' },
  { field: 'age', message: 'Must be 18 or older' }
]);

// Authentication required
throw new UnauthorizedError('Invalid credentials');
throw new UnauthorizedError('Token expired');

// Insufficient permissions
throw new ForbiddenError('Admin access required');
throw new ForbiddenError('You can only edit your own profile');

// Generic operational error
throw new AppError('Payment processing failed', 402);
```

---

## Error Handling Rules

- ✅ **Always** use try-catch in controllers or asyncHandler wrapper
- ✅ **Always** pass errors to next() middleware: `next(error)`
- ✅ **Never** swallow errors silently
- ✅ **Never** send error stack traces in production
- ✅ **Always** log errors with context
- ✅ Use semantic error classes (NotFoundError, ConflictError)
- ✅ Return consistent error response format
- ✅ Distinguish operational vs programming errors

---

## Common Mistakes to Avoid

### ❌ Don't Return in Catch
```javascript
// BAD: Bypasses centralized error handler
try {
  // ...
} catch (error) {
  return res.status(500).json({ error: error.message });
}
```

### ❌ Don't Swallow Errors
```javascript
// BAD: Error is lost
try {
  await dangerousOperation();
} catch (error) {
  console.log('Oops');
}
```

### ❌ Don't Mix Error Styles
```javascript
// BAD: Inconsistent error responses
if (!user) {
  return res.status(404).json({ message: 'Not found' });
}

if (!valid) {
  throw new ValidationError('Invalid');
}
```

**Always throw errors and let the centralized handler manage responses.**
