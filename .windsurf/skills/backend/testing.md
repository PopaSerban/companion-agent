# Backend Testing Patterns

**Skills:** testing, unit-testing, integration-testing, jest, test-patterns

---

## Unit Testing Controllers

```javascript
// controllers/__tests__/userController.test.js
const userController = require('../userController');
const userService = require('../../services/userService');
const { NotFoundError } = require('../../utils/errors');

jest.mock('../../services/userService');

describe('UserController', () => {
  let req, res, next;
  
  beforeEach(() => {
    req = { params: {}, body: {}, user: { id: 'user123' } };
    res = {
      json: jest.fn(),
      status: jest.fn().mockReturnThis()
    };
    next = jest.fn();
  });
  
  afterEach(() => {
    jest.clearAllMocks();
  });
  
  describe('getUser', () => {
    it('should return user when found', async () => {
      const mockUser = { id: '1', name: 'John' };
      req.params.id = '1';
      userService.getUserById.mockResolvedValue(mockUser);
      
      await userController.getUser(req, res, next);
      
      expect(userService.getUserById).toHaveBeenCalledWith('1');
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockUser
      });
    });
    
    it('should call next with NotFoundError when user not found', async () => {
      req.params.id = '999';
      userService.getUserById.mockResolvedValue(null);
      
      await userController.getUser(req, res, next);
      
      expect(next).toHaveBeenCalledWith(expect.any(NotFoundError));
    });
  });
});
```

---

## Unit Testing Services

```javascript
// services/__tests__/userService.test.js
const userService = require('../userService');
const User = require('../../models/User');
const { ConflictError } = require('../../utils/errors');

jest.mock('../../models/User');

describe('UserService', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });
  
  describe('createUser', () => {
    it('should create user successfully', async () => {
      const userData = { email: 'test@example.com', name: 'Test' };
      const mockUser = { ...userData, id: '1' };
      
      User.findOne.mockResolvedValue(null);
      User.create.mockResolvedValue(mockUser);
      
      const result = await userService.createUser(userData);
      
      expect(User.findOne).toHaveBeenCalledWith({ email: userData.email });
      expect(User.create).toHaveBeenCalled();
      expect(result).toEqual(mockUser);
    });
    
    it('should throw ConflictError if email exists', async () => {
      const userData = { email: 'existing@example.com' };
      User.findOne.mockResolvedValue({ id: '1' });
      
      await expect(userService.createUser(userData))
        .rejects
        .toThrow(ConflictError);
    });
  });
});
```

---

## Integration Testing

```javascript
// routes/__tests__/userRoute.integration.test.js
const request = require('supertest');
const app = require('../../index');
const User = require('../../models/User');
const { generateToken } = require('../../services/auth/tokenService');

describe('User Routes Integration', () => {
  let authToken, testUser;
  
  beforeAll(async () => {
    await User.deleteMany({});
    testUser = await User.create({
      email: 'test@example.com',
      name: 'Test User',
      passwordHash: 'hashed'
    });
    authToken = generateToken({ id: testUser._id });
  });
  
  afterAll(async () => {
    await User.deleteMany({});
  });
  
  describe('GET /api/users/:id', () => {
    it('should return user when authenticated', async () => {
      const response = await request(app)
        .get(`/api/users/${testUser._id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.email).toBe('test@example.com');
    });
    
    it('should return 401 when not authenticated', async () => {
      await request(app)
        .get(`/api/users/${testUser._id}`)
        .expect(401);
    });
  });
});
```

---

## Testing Best Practices

### Test Structure
```javascript
describe('Feature', () => {
  beforeAll(() => {
    // Setup once before all tests
  });
  
  beforeEach(() => {
    // Setup before each test
  });
  
  afterEach(() => {
    // Cleanup after each test
    jest.clearAllMocks();
  });
  
  afterAll(() => {
    // Cleanup once after all tests
  });
  
  it('should do something', () => {
    // Arrange
    const input = { /* ... */ };
    
    // Act
    const result = functionToTest(input);
    
    // Assert
    expect(result).toBe(expected);
  });
});
```

### Mock External Dependencies
```javascript
// Mock database
jest.mock('../../models/User');

// Mock services
jest.mock('../../services/emailService');

// Mock environment variables
process.env.JWT_SECRET = 'test-secret';
```

### Test Error Scenarios
```javascript
it('should handle errors gracefully', async () => {
  User.findById.mockRejectedValue(new Error('DB Error'));
  
  await expect(userService.getUserById('1'))
    .rejects
    .toThrow('DB Error');
});
```

---

## Testing Checklist

- ✅ Write unit tests for all services
- ✅ Mock external dependencies
- ✅ Test happy path and error scenarios
- ✅ Test edge cases (null, undefined, empty)
- ✅ Integration tests for critical flows
- ✅ Test authentication/authorization
- ✅ Aim for >80% code coverage
- ✅ Use descriptive test names
- ✅ Clean up test data after tests
- ✅ Run tests in CI/CD pipeline
