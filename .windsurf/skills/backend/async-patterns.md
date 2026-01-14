# Backend Async/Await Patterns

**Skills:** async-await, promise-patterns, parallel-execution, sequential-execution

---

## Core Rules

- ✅ **Always** use async/await (never mix promises and callbacks)
- ✅ Use `Promise.all()` for independent parallel operations
- ✅ Use `Promise.allSettled()` when some failures are acceptable
- ✅ Sequential execution ONLY when operations depend on each other
- ✅ Always handle errors in async functions

---

## Parallel vs Sequential Execution

### Parallel Execution ✅
Use when operations are **independent**:

```javascript
// ✅ GOOD: 3 operations run simultaneously
const getUserDashboard = async (userId) => {
  const [user, orders, notifications, preferences] = await Promise.all([
    User.findById(userId),
    Order.find({ userId }).limit(10),
    Notification.find({ userId, read: false }),
    UserPreferences.findOne({ userId })
  ]);
  
  return { user, orders, notifications, preferences };
};
```

**Performance:** ~200ms total (not 800ms sequential)

### Sequential Execution ✅
Use when operations **depend** on each other:

```javascript
// ✅ GOOD: Each operation needs previous result
const createOrderWithPayment = async (orderData, paymentData) => {
  // Must create order first
  const order = await Order.create(orderData);
  
  // Payment needs orderId
  const payment = await Payment.create({
    ...paymentData,
    orderId: order._id
  });
  
  // Update needs paymentId
  await order.updateOne({ paymentId: payment._id });
  
  return { order, payment };
};
```

### Bad Pattern ❌
```javascript
// ❌ BAD: Sequential when parallel would work (400ms vs 100ms)
const getUserDashboard = async (userId) => {
  const user = await User.findById(userId);
  const orders = await Order.find({ userId });
  const notifications = await Notification.find({ userId });
  return { user, orders, notifications };
};
```

---

## Promise.all vs Promise.allSettled

### Promise.all() - Fail Fast
All promises must succeed. If one fails, all fail:

```javascript
// ✅ Use when ALL operations are critical
const createUserProfile = async (userData) => {
  const [user, profile, settings] = await Promise.all([
    User.create(userData),
    Profile.create({ userId: userData.id }),
    Settings.create({ userId: userData.id })
  ]);
  
  return { user, profile, settings };
};
```

### Promise.allSettled() - Graceful Degradation
Some operations can fail without breaking everything:

```javascript
// ✅ Use when partial success is acceptable
const fetchMultipleResources = async (ids) => {
  const results = await Promise.allSettled(
    ids.map(id => fetchResource(id))
  );
  
  const successful = results
    .filter(r => r.status === 'fulfilled')
    .map(r => r.value);
    
  const failed = results
    .filter(r => r.status === 'rejected')
    .map(r => ({ id: r.reason.id, error: r.reason.message }));
  
  if (failed.length > 0) {
    logger.warn(`${failed.length} resources failed to fetch`, { failed });
  }
  
  return { successful, failed };
};
```

---

## Error Handling Patterns

### Try-Catch for Async Operations
```javascript
// ✅ GOOD: Catch and handle errors
const getUserProfile = async (userId) => {
  try {
    const user = await User.findById(userId);
    
    if (!user) {
      throw new NotFoundError('User');
    }
    
    return user;
  } catch (error) {
    logger.error('Failed to fetch user', { userId, error: error.message });
    throw error;
  }
};
```

### Graceful Degradation
```javascript
// ✅ GOOD: Non-critical operation can fail
const getUserWithExtras = async (userId) => {
  const user = await User.findById(userId);
  
  // Profile image is optional - don't fail if it errors
  let profileImage = null;
  try {
    profileImage = await imageService.getProfileImage(userId);
  } catch (error) {
    logger.warn('Failed to fetch profile image', { userId, error: error.message });
    // Continue without image
  }
  
  return { ...user.toObject(), profileImage };
};
```

### Error Handling in Promise.all
```javascript
// ✅ GOOD: Wrap individual operations
const fetchUserData = async (userId) => {
  const results = await Promise.all([
    User.findById(userId),
    Order.find({ userId }).catch(err => {
      logger.error('Failed to fetch orders', { userId, error: err });
      return []; // Return default value
    }),
    Profile.findOne({ userId }).catch(err => {
      logger.error('Failed to fetch profile', { userId, error: err });
      return null;
    })
  ]);
  
  return {
    user: results[0],
    orders: results[1],
    profile: results[2]
  };
};
```

---

## Async Iteration Patterns

### Process Array Items in Parallel
```javascript
// ✅ GOOD: Process all items simultaneously
const processAllUsers = async (userIds) => {
  return await Promise.all(
    userIds.map(id => processUser(id))
  );
};
```

### Process Array Items Sequentially
```javascript
// ✅ Use when order matters or rate limiting required
const processUsersSequentially = async (userIds) => {
  const results = [];
  
  for (const id of userIds) {
    const result = await processUser(id);
    results.push(result);
  }
  
  return results;
};
```

### Process in Batches
```javascript
// ✅ GOOD: Parallel batches to avoid overwhelming system
const processBatch = async (items, batchSize = 10) => {
  const results = [];
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(item => processItem(item))
    );
    results.push(...batchResults);
  }
  
  return results;
};
```

---

## Common Async Mistakes

### ❌ Forgetting to await
```javascript
// BAD: Function returns Promise, not user
const getUser = async (id) => {
  return User.findById(id); // Missing await
};
```

### ❌ Using async without await
```javascript
// BAD: Unnecessary async keyword
const calculateTotal = async (items) => {
  return items.reduce((sum, item) => sum + item.price, 0);
};

// GOOD: No async needed
const calculateTotal = (items) => {
  return items.reduce((sum, item) => sum + item.price, 0);
};
```

### ❌ forEach with async
```javascript
// BAD: forEach doesn't wait for async
userIds.forEach(async (id) => {
  await processUser(id);
});

// GOOD: Use for...of or map + Promise.all
for (const id of userIds) {
  await processUser(id);
}

// Or parallel:
await Promise.all(userIds.map(id => processUser(id)));
```

### ❌ Not returning promises
```javascript
// BAD: Promise not returned
const saveUser = async (user) => {
  user.save(); // Missing return/await
};

// GOOD
const saveUser = async (user) => {
  return await user.save();
};
```

---

## Performance Tips

- ✅ Use parallel execution whenever possible
- ✅ Batch operations to avoid overwhelming DB/APIs
- ✅ Set timeouts for external API calls
- ✅ Use Promise.allSettled for optional operations
- ✅ Cache expensive async operations
- ✅ Avoid N+1 queries (use populate/join instead)

### Timeout Pattern
```javascript
const withTimeout = (promise, ms) => {
  return Promise.race([
    promise,
    new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Timeout')), ms)
    )
  ]);
};

// Usage
const user = await withTimeout(
  User.findById(userId),
  5000 // 5 second timeout
);
```
