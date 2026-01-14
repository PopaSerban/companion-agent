---
name: backend-nodejs-express
description: Principal engineering best practices for Node.js Express backend development, covering architecture, error handling, async patterns, security, database optimization, API design, performance, and testing.
---

# Backend Node.js Express Best Practices

This skill provides comprehensive, principal-level engineering guidelines for building production-ready Node.js Express applications.

## When to use this skill

Use this skill when:
- Writing or refactoring Node.js Express backend code
- Designing API endpoints and routes
- Implementing authentication and authorization
- Optimizing database queries and performance
- Setting up error handling and logging
- Writing tests for backend services
- Reviewing code for best practices
- Building new features that require backend logic

## Skill Resources

This skill includes 7 focused modules, each covering a specific aspect of backend development:

### 1. Architecture & Code Organization
**File**: `architecture.md`

Learn about:
- Layered architecture (Controllers → Services → Models)
- File structure standards
- Module export patterns
- Function design principles
- Dependency injection
- Code quality rules

**When to reference**: Setting up new features, organizing code, refactoring structure

### 2. Error Handling
**File**: `error-handling.md`

Learn about:
- Custom error classes (ValidationError, NotFoundError, ConflictError, etc.)
- Centralized error handler middleware
- Controller error patterns (try-catch, asyncHandler)
- Service error patterns
- Error throwing conventions

**When to reference**: Handling errors, implementing error responses, debugging

### 3. Async/Await Patterns
**File**: `async-patterns.md`

Learn about:
- Parallel vs sequential execution
- Promise.all() vs Promise.allSettled()
- Error handling in async operations
- Async iteration patterns
- Common async mistakes to avoid

**When to reference**: Writing async code, optimizing performance, handling promises

### 4. Validation & Security
**File**: `validation-security.md`

Learn about:
- Input validation with Zod schemas
- JWT authentication and token management
- Password hashing with bcrypt
- Rate limiting strategies
- SQL/NoSQL injection prevention
- CORS configuration
- Security headers

**When to reference**: Implementing authentication, securing endpoints, validating inputs

### 5. Database Patterns
**File**: `database.md`

Learn about:
- MongoDB connection management
- Model design patterns
- Query optimization (projections, lean, indexes)
- Avoiding N+1 queries
- Transaction patterns
- Aggregation pipelines

**When to reference**: Writing database queries, optimizing performance, modeling data

### 6. API Design
**File**: `api-design.md`

Learn about:
- RESTful conventions
- Consistent response formats
- HTTP status codes
- Pagination patterns
- API versioning
- Query parameter validation

**When to reference**: Designing APIs, creating endpoints, implementing responses

### 7. Logging & Performance
**File**: `logging-performance.md`

Learn about:
- Structured logging with Winston
- Request logging middleware
- Caching strategies with Redis
- Database query optimization
- Response compression
- Health check endpoints

**When to reference**: Adding logging, optimizing performance, implementing caching

### 8. Testing
**File**: `testing.md`

Learn about:
- Unit testing controllers and services
- Integration testing with supertest
- Mocking dependencies with Jest
- Test structure and best practices
- Testing error scenarios

**When to reference**: Writing tests, testing new features, improving coverage

## How to use this skill

### For new features
1. Start with **architecture.md** to understand the layered pattern
2. Reference **validation-security.md** for input validation and auth
3. Check **database.md** for query patterns
4. Follow **api-design.md** for endpoint structure
5. Implement **error-handling.md** patterns
6. Add **logging-performance.md** for monitoring
7. Write tests following **testing.md**

### For code review
Check each module's "Checklist" section to verify:
- ✅ Layered architecture followed
- ✅ Input validation implemented
- ✅ Error handling with custom errors
- ✅ Security measures applied
- ✅ Database queries optimized
- ✅ RESTful conventions used
- ✅ Logging with context
- ✅ Tests written

### For debugging
1. Check **error-handling.md** for proper error patterns
2. Review **async-patterns.md** for promise issues
3. Check **database.md** for query optimization
4. Review **logging-performance.md** for monitoring

### For optimization
1. **database.md** - Query optimization, indexes, caching
2. **async-patterns.md** - Parallel execution patterns
3. **logging-performance.md** - Caching strategies, compression

## Quick Reference Patterns

### Controller Pattern
```javascript
exports.methodName = asyncHandler(async (req, res) => {
  const result = await service.method(req.body);
  res.json(ApiResponse.success(result));
});
```

### Service Pattern
```javascript
exports.method = async (data) => {
  // Validate
  // Process
  // Return sanitized data
};
```

### Error Throwing
```javascript
throw new NotFoundError('Resource');
throw new ConflictError('Already exists');
throw new ValidationError('Invalid', errors);
throw new UnauthorizedError();
```

### Route Pattern
```javascript
router.post('/', 
  authenticate, 
  validate(schema), 
  rateLimiter, 
  controller.method
);
```

## Integration with Your Workflow

This skill is organized to minimize context while maximizing usefulness:

- **Discovery**: Each module has clear skill tags that Windsurf can detect
- **Reference**: Link to specific modules based on your current task
- **Execution**: Copy patterns directly from examples
- **Validation**: Use checklists before committing code

## Key Principles

1. **Separation of Concerns**: Controllers handle HTTP, services handle logic
2. **Error Handling**: Use semantic errors, centralized handler
3. **Security First**: Validate inputs, authenticate requests, prevent injection
4. **Performance**: Optimize queries, cache results, use parallel execution
5. **Testing**: Unit test services, integration test critical flows
6. **Maintainability**: Clear structure, consistent patterns, thorough logging

---

**Pro Tip**: When starting a new endpoint, open `architecture.md`, `validation-security.md`, and `error-handling.md` together to follow the complete pattern from request to response.
