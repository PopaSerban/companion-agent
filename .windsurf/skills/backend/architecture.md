# Backend Architecture & Code Organization

**Skills:** backend-architecture, layered-architecture, code-organization, separation-of-concerns

---

## Layered Architecture Pattern

Separate concerns into distinct layers with clear responsibilities:

- **Controllers**: HTTP request/response handling ONLY
- **Services**: Business logic and orchestration
- **Models**: Database schemas and operations
- **Middleware**: Cross-cutting concerns (auth, logging, validation)
- **Utils**: Pure utility functions (no side effects)

### Controller Layer ✅
```javascript
// controllers/user/userController.js
exports.createUser = async (req, res, next) => {
  try {
    const user = await userService.createUser(req.body);
    res.status(201).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};
```

**Rules:**
- Controllers never touch models directly
- No business logic in controllers
- Only handle HTTP concerns
- Always use try-catch with next(error)

### Service Layer ✅
```javascript
// services/user/userService.js
exports.createUser = async (userData) => {
  // Validate business rules
  const validation = validateUserData(userData);
  if (!validation.valid) {
    throw new ValidationError(validation.errors);
  }
  
  // Check conflicts
  const existingUser = await User.findOne({ email: userData.email });
  if (existingUser) {
    throw new ConflictError('User already exists');
  }
  
  // Process
  const hashedPassword = await bcrypt.hash(userData.password, 12);
  const user = await User.create({ ...userData, password: hashedPassword });
  
  // Side effects
  await emailService.sendWelcomeEmail(user.email);
  
  return sanitizeUser(user);
};
```

**Rules:**
- All business logic lives here
- Call models for data operations
- Throw semantic errors (NotFoundError, ConflictError)
- Return sanitized data

### Bad Pattern ❌
```javascript
// DON'T: Mixed concerns
exports.createUser = async (req, res) => {
  const { email, password } = req.body;
  if (!email) return res.status(400).json({ error: 'Missing email' });
  const user = await User.create({ email, password });
  res.json(user);
};
```

---

## File Structure Standards

```
project/
├── controllers/
│   ├── auth/
│   │   ├── authController.js
│   │   └── passwordController.js
│   └── user/
│       └── userController.js
├── services/
│   ├── auth/
│   │   ├── authService.js
│   │   └── tokenService.js
│   └── user/
│       └── userService.js
├── models/
│   └── User.js
├── middleware/
│   ├── auth.js
│   └── validate.js
├── routes/
│   ├── auth/
│   └── user/
├── utils/
│   ├── errors.js
│   └── sanitize.js
├── validators/
│   └── userValidator.js
└── config/
    └── index.js
```

---

## Module Export Patterns

### Named Exports ✅ (Preferred)
```javascript
// Easy to refactor, tree-shakeable, testable
exports.createUser = async (userData) => { /* ... */ };
exports.updateUser = async (userId, updates) => { /* ... */ };
exports.deleteUser = async (userId) => { /* ... */ };
```

### Object Export ✅
```javascript
const authService = {
  login,
  logout,
  refreshToken,
  validateToken
};

module.exports = authService;
```

### Default Export ❌ (Avoid)
```javascript
// Makes refactoring harder
module.exports = async (userData) => { /* ... */ };
```

---

## Function Design

### Single Responsibility
```javascript
// ✅ GOOD: One clear purpose
const sendWelcomeEmail = async (email, name) => {
  const template = getEmailTemplate('welcome', { name });
  return await emailService.send(email, template);
};

// ❌ BAD: Multiple responsibilities
const createUserAndSendEmail = async (userData) => {
  const user = await User.create(userData);
  await sendEmail(user.email);
  await logActivity(user.id);
  return user;
};
```

### Keep Functions Small
- Max 50 lines per function
- Extract complex logic into helper functions
- One level of abstraction per function

---

## Dependency Injection Pattern

```javascript
// ✅ GOOD: Testable with DI
class UserService {
  constructor(userModel, emailService) {
    this.userModel = userModel;
    this.emailService = emailService;
  }
  
  async createUser(userData) {
    const user = await this.userModel.create(userData);
    await this.emailService.sendWelcome(user.email);
    return user;
  }
}

// In production
const userService = new UserService(User, emailService);

// In tests
const userService = new UserService(mockUser, mockEmail);
```

---

## Code Quality Rules

- ✅ Use meaningful variable names (not `data`, `temp`, `x`)
- ✅ Extract magic numbers to named constants
- ✅ Use early returns to reduce nesting
- ✅ No commented-out code
- ✅ No console.logs (use logger)
- ✅ Functions should be <50 lines
- ✅ Follow consistent naming conventions

### Naming Conventions
- **Variables/Functions**: camelCase (`getUserById`, `userEmail`)
- **Classes**: PascalCase (`UserService`, `AuthController`)
- **Constants**: SCREAMING_SNAKE_CASE (`MAX_RETRIES`, `API_VERSION`)
- **Private methods**: prefix with `_` (`_validateInput`)
- **Files**: kebab-case or camelCase (`userController.js`, `user-service.js`)
