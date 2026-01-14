# Backend Validation & Security

**Skills:** input-validation, security-best-practices, authentication, authorization, zod-validation

---

## Input Validation with Zod

### Schema Definition
```javascript
// validators/userValidator.js
const { z } = require('zod');

const createUserSchema = z.object({
  email: z.string()
    .email('Invalid email format')
    .toLowerCase()
    .trim(),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain uppercase letter')
    .regex(/[a-z]/, 'Password must contain lowercase letter')
    .regex(/[0-9]/, 'Password must contain number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain special character'),
  name: z.string()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name must not exceed 50 characters')
    .trim(),
  age: z.number()
    .int('Age must be an integer')
    .min(18, 'Must be 18 or older')
    .optional()
});

const updateUserSchema = z.object({
  email: z.string().email().toLowerCase().trim().optional(),
  name: z.string().min(2).max(50).trim().optional(),
  age: z.number().int().min(18).optional()
}).refine(data => Object.keys(data).length > 0, {
  message: 'At least one field must be provided'
});

module.exports = {
  createUserSchema,
  updateUserSchema
};
```

### Validation Middleware
```javascript
// middleware/validate.js
const { ValidationError } = require('../utils/errors');

const validate = (schema) => {
  return (req, res, next) => {
    try {
      const validated = schema.parse(req.body);
      req.body = validated; // Replace with sanitized data
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors = error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message
        }));
        return next(new ValidationError('Validation failed', errors));
      }
      next(error);
    }
  };
};

module.exports = validate;
```

### Route Integration
```javascript
// routes/user/userRoute.js
const validate = require('../../middleware/validate');
const { createUserSchema } = require('../../validators/userValidator');

router.post('/', validate(createUserSchema), userController.createUser);
```

---

## Authentication Patterns

### JWT Token Service
```javascript
// services/auth/tokenService.js
const jwt = require('jsonwebtoken');

class TokenService {
  generateAccessToken(payload) {
    return jwt.sign(
      payload,
      process.env.JWT_SECRET,
      { 
        expiresIn: '15m', // Short expiry for security
        issuer: 'your-app-name',
        audience: 'your-app-users'
      }
    );
  }

  generateRefreshToken(payload) {
    return jwt.sign(
      payload,
      process.env.JWT_REFRESH_SECRET,
      { 
        expiresIn: '7d',
        issuer: 'your-app-name'
      }
    );
  }

  verifyAccessToken(token) {
    try {
      return jwt.verify(token, process.env.JWT_SECRET, {
        issuer: 'your-app-name',
        audience: 'your-app-users'
      });
    } catch (error) {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }

  verifyRefreshToken(token) {
    try {
      return jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    } catch (error) {
      throw new UnauthorizedError('Invalid refresh token');
    }
  }
}

module.exports = new TokenService();
```

### Password Hashing
```javascript
// ✅ ALWAYS use bcrypt with appropriate cost factor
const bcrypt = require('bcrypt');

const hashPassword = async (password) => {
  const saltRounds = 12; // Higher = more secure but slower
  return await bcrypt.hash(password, saltRounds);
};

const comparePassword = async (password, hash) => {
  return await bcrypt.compare(password, hash);
};

module.exports = { hashPassword, comparePassword };
```

### Authentication Middleware
```javascript
// middleware/auth.js
const tokenService = require('../services/auth/tokenService');
const { UnauthorizedError } = require('../utils/errors');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }
    
    const token = authHeader.substring(7);
    const decoded = tokenService.verifyAccessToken(token);
    
    req.user = decoded; // Attach user to request
    next();
  } catch (error) {
    next(new UnauthorizedError('Invalid or expired token'));
  }
};

// Optional authentication (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      req.user = tokenService.verifyAccessToken(token);
    }
  } catch (error) {
    // Silently fail for optional auth
  }
  next();
};

module.exports = { authenticate, optionalAuth };
```

---

## Authorization Patterns

### Role-Based Access Control
```javascript
// middleware/authorize.js
const { ForbiddenError, UnauthorizedError } = require('../utils/errors');

const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('Insufficient permissions'));
    }
    
    next();
  };
};

module.exports = authorize;
```

**Usage:**
```javascript
router.delete('/users/:id', 
  authenticate, 
  authorize('admin', 'moderator'), 
  userController.deleteUser
);
```

### Resource Ownership Check
```javascript
// middleware/checkOwnership.js
const { ForbiddenError } = require('../utils/errors');

const checkOwnership = (getResourceOwnerId) => {
  return async (req, res, next) => {
    try {
      const ownerId = await getResourceOwnerId(req);
      
      // Allow if user is owner or admin
      if (req.user.id !== ownerId && req.user.role !== 'admin') {
        throw new ForbiddenError('You can only modify your own resources');
      }
      
      next();
    } catch (error) {
      next(error);
    }
  };
};

// Usage
router.patch('/posts/:id',
  authenticate,
  checkOwnership(async (req) => {
    const post = await Post.findById(req.params.id);
    return post.authorId;
  }),
  postController.updatePost
);
```

---

## Rate Limiting

```javascript
// middleware/rateLimiter.js
const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const redis = require('../config/redis');

const createRateLimiter = (options = {}) => {
  return rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Max 100 requests per window
    standardHeaders: true,
    legacyHeaders: false,
    message: 'Too many requests from this IP',
    store: new RedisStore({
      client: redis,
      prefix: 'rl:'
    }),
    ...options
  });
};

// Specific rate limiters
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5, // Only 5 login attempts per 15 min
  message: 'Too many authentication attempts'
});

const apiLimiter = createRateLimiter({
  max: 100
});

module.exports = { authLimiter, apiLimiter };
```

**Usage:**
```javascript
const { authLimiter } = require('../middleware/rateLimiter');

router.post('/login', authLimiter, authController.login);
```

---

## Injection Prevention

### SQL Injection ✅
```javascript
// ✅ GOOD: Parameterized queries
const getUserByEmail = async (email) => {
  const query = 'SELECT * FROM users WHERE email = $1';
  const result = await db.query(query, [email]);
  return result.rows[0];
};

// ❌ BAD: String interpolation
const getUserByEmail = async (email) => {
  const query = `SELECT * FROM users WHERE email = '${email}'`;
  return await db.query(query);
};
```

### NoSQL Injection ✅
```javascript
// utils/sanitize.js
const sanitizeQuery = (query) => {
  if (typeof query !== 'object' || query === null) return {};
  
  const sanitized = {};
  for (const [key, value] of Object.entries(query)) {
    // Remove $ operators from keys
    if (!key.startsWith('$')) {
      sanitized[key] = value;
    }
  }
  return sanitized;
};

// Usage in service
exports.searchUsers = async (filters) => {
  const sanitized = sanitizeQuery(filters);
  return await User.find(sanitized);
};
```

---

## Security Headers

```javascript
// middleware/securityHeaders.js
const helmet = require('helmet');

const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
    },
  },
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  },
  noSniff: true,
  xssFilter: true,
  hidePoweredBy: true
});

module.exports = securityHeaders;
```

**Usage in index.js:**
```javascript
const securityHeaders = require('./middleware/securityHeaders');
app.use(securityHeaders);
```

---

## CORS Configuration

```javascript
// config/cors.js
const cors = require('cors');

const corsOptions = {
  origin: (origin, callback) => {
    const whitelist = process.env.ALLOWED_ORIGINS?.split(',') || [];
    
    // Allow requests with no origin (mobile apps, Postman)
    if (!origin) return callback(null, true);
    
    if (whitelist.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true, // Allow cookies
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

module.exports = cors(corsOptions);
```

---

## Security Checklist

- ✅ Validate ALL user inputs with Zod/Joi
- ✅ Use bcrypt for password hashing (saltRounds: 12)
- ✅ Implement JWT with short expiry (15m) + refresh tokens
- ✅ Apply rate limiting on all endpoints (especially auth)
- ✅ Prevent SQL/NoSQL injection (parameterized queries)
- ✅ Use Helmet for security headers
- ✅ Configure CORS with whitelist
- ✅ Never expose sensitive data in responses or logs
- ✅ Hash/encrypt sensitive data at rest
- ✅ Use HTTPS in production
- ✅ Implement CSRF protection for state-changing operations
- ✅ Sanitize user input before storing/displaying
- ✅ Log security events (failed logins, unauthorized access)
- ✅ Keep dependencies updated (npm audit)
