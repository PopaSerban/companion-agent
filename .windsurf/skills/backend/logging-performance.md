# Backend Logging & Performance

**Skills:** logging, structured-logging, performance-optimization, caching, monitoring

---

## Structured Logging

```javascript
// utils/logger.js
const winston = require('winston');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'api-service',
    environment: process.env.NODE_ENV
  },
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' })
  ]
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.simple()
  }));
}

module.exports = logger;
```

---

## Request Logging

```javascript
// middleware/requestLogger.js
const logger = require('../utils/logger');

const requestLogger = (req, res, next) => {
  const startTime = Date.now();
  
  res.on('finish', () => {
    logger.info('HTTP Request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${Date.now() - startTime}ms`,
      userId: req.user?.id
    });
  });
  
  next();
};
```

---

## Service Logging

```javascript
// ✅ GOOD: Log with context
const createUser = async (userData) => {
  logger.info('Creating user', { action: 'user.create', email: userData.email });
  
  try {
    const user = await User.create(userData);
    logger.info('User created', { action: 'user.create.success', userId: user.id });
    return user;
  } catch (error) {
    logger.error('Failed to create user', {
      action: 'user.create.error',
      email: userData.email,
      error: error.message
    });
    throw error;
  }
};
```

---

## Caching with Redis

```javascript
// services/cacheService.js
const Redis = require('ioredis');
const redis = new Redis(process.env.REDIS_URL);

class CacheService {
  async get(key) {
    const value = await redis.get(key);
    return value ? JSON.parse(value) : null;
  }
  
  async set(key, value, ttl = 3600) {
    await redis.setex(key, ttl, JSON.stringify(value));
  }
  
  async del(key) {
    await redis.del(key);
  }
  
  async getOrSet(key, fetchFn, ttl = 3600) {
    let value = await this.get(key);
    if (value === null) {
      value = await fetchFn();
      await this.set(key, value, ttl);
    }
    return value;
  }
}

module.exports = new CacheService();
```

**Usage:**
```javascript
const getUserById = async (userId) => {
  return await cacheService.getOrSet(
    `user:${userId}`,
    () => User.findById(userId).lean(),
    3600
  );
};
```

---

## Performance Optimization

### Database Query Optimization
```javascript
// ✅ Use projections + lean
const users = await User.find()
  .select('name email')
  .lean()
  .limit(100);

// ✅ Use indexes
userSchema.index({ email: 1 });

// ✅ Parallel queries
const [user, orders] = await Promise.all([
  User.findById(id),
  Order.find({ userId: id })
]);
```

### Response Compression
```javascript
// index.js
const compression = require('compression');
app.use(compression({ level: 6 }));
```

### Connection Pooling
```javascript
const dbOptions = {
  maxPoolSize: 10,
  minPoolSize: 2
};
mongoose.connect(process.env.MONGODB_URI, dbOptions);
```

---

## Health Check Endpoint

```javascript
// routes/health.js
router.get('/health', async (req, res) => {
  const health = {
    uptime: process.uptime(),
    timestamp: Date.now(),
    status: 'ok',
    checks: {
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      redis: await redis.ping() === 'PONG' ? 'connected' : 'disconnected'
    }
  };
  
  res.status(health.checks.database === 'connected' ? 200 : 503).json(health);
});
```

---

## Logging Rules

- ✅ Use structured logging (JSON format)
- ✅ Include context (userId, action, timestamp)
- ✅ Log errors with stack traces
- ✅ Never log sensitive data (passwords, tokens)
- ✅ Use appropriate log levels (info, warn, error)
- ✅ Log request/response with duration

## Performance Rules

- ✅ Cache expensive operations
- ✅ Use database query optimization
- ✅ Implement connection pooling
- ✅ Use compression
- ✅ Set request timeouts
- ✅ Monitor with health checks
