# Backend Database Patterns

**Skills:** database-optimization, mongodb-patterns, query-optimization, transactions, connection-pooling

---

## Connection Management

```javascript
// config/database.js
const mongoose = require('mongoose');

class DatabaseConnection {
  constructor() {
    this.connection = null;
  }

  async connect() {
    if (this.connection) {
      return this.connection;
    }

    try {
      const options = {
        maxPoolSize: 10, // Max connections in pool
        minPoolSize: 2,  // Min connections maintained
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        family: 4 // Use IPv4
      };

      this.connection = await mongoose.connect(
        process.env.MONGODB_URI,
        options
      );

      console.log('✅ Database connected');

      // Handle connection events
      mongoose.connection.on('error', (err) => {
        console.error('❌ Database error:', err);
      });

      mongoose.connection.on('disconnected', () => {
        console.warn('⚠️  Database disconnected');
      });

      return this.connection;
    } catch (error) {
      console.error('❌ Failed to connect:', error);
      process.exit(1);
    }
  }

  async disconnect() {
    if (this.connection) {
      await mongoose.disconnect();
      this.connection = null;
    }
  }
}

module.exports = new DatabaseConnection();
```

---

## Model Design Patterns

```javascript
// models/User.js
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true // Index for fast queries
    },
    passwordHash: {
      type: String,
      required: true,
      select: false // NEVER include by default
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    role: {
      type: String,
      enum: ['user', 'admin', 'moderator'],
      default: 'user'
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    lastLogin: {
      type: Date
    }
  },
  {
    timestamps: true, // createdAt, updatedAt
    toJSON: {
      transform: (doc, ret) => {
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      }
    }
  }
);

// Compound indexes for common queries
userSchema.index({ email: 1, isActive: 1 });
userSchema.index({ createdAt: -1 });

// Virtual properties
userSchema.virtual('profile', {
  ref: 'Profile',
  localField: '_id',
  foreignField: 'userId',
  justOne: true
});

// Instance methods
userSchema.methods.updateLastLogin = async function() {
  this.lastLogin = new Date();
  return await this.save();
};

// Static methods
userSchema.statics.findActive = function() {
  return this.find({ isActive: true });
};

// Pre-save hooks
userSchema.pre('save', function(next) {
  if (this.isModified('email')) {
    this.email = this.email.toLowerCase();
  }
  next();
});

module.exports = mongoose.model('User', userSchema);
```

---

## Query Optimization

### Use Projections ✅
```javascript
// ✅ GOOD: Only fetch needed fields (faster)
const getUsers = async () => {
  return await User.find()
    .select('name email createdAt')
    .lean() // Return plain objects (no Mongoose overhead)
    .limit(100);
};

// ❌ BAD: Fetches ALL fields including passwordHash
const getUsers = async () => {
  return await User.find();
};
```

### Pagination Pattern ✅
```javascript
const searchUsers = async (searchTerm, page = 1, limit = 20) => {
  const skip = (page - 1) * limit;
  
  // Run query and count in parallel
  const [users, total] = await Promise.all([
    User.find({ name: new RegExp(searchTerm, 'i') })
      .select('name email')
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments({ name: new RegExp(searchTerm, 'i') })
  ]);
  
  return {
    users,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
};
```

### Avoid N+1 Queries ❌
```javascript
// ❌ BAD: N+1 queries (1 + N queries)
const getUsersWithOrders = async () => {
  const users = await User.find();
  
  for (const user of users) {
    user.orders = await Order.find({ userId: user._id });
  }
  
  return users;
};

// ✅ GOOD: Use populate (1 query with join)
const getUsersWithOrders = async () => {
  return await User.find()
    .populate('orders')
    .lean();
};

// ✅ BETTER: Fetch separately and map
const getUsersWithOrders = async () => {
  const users = await User.find().lean();
  const userIds = users.map(u => u._id);
  
  const orders = await Order.find({ userId: { $in: userIds } }).lean();
  
  const ordersByUser = orders.reduce((acc, order) => {
    acc[order.userId] = acc[order.userId] || [];
    acc[order.userId].push(order);
    return acc;
  }, {});
  
  return users.map(user => ({
    ...user,
    orders: ordersByUser[user._id] || []
  }));
};
```

---

## Aggregation Pipeline

```javascript
// Complex queries with aggregation
const getUserStats = async (userId) => {
  return await Order.aggregate([
    // Filter
    { $match: { userId: mongoose.Types.ObjectId(userId) } },
    
    // Group and calculate
    {
      $group: {
        _id: '$userId',
        totalOrders: { $sum: 1 },
        totalSpent: { $sum: '$amount' },
        avgOrderValue: { $avg: '$amount' },
        lastOrderDate: { $max: '$createdAt' }
      }
    },
    
    // Lookup user data
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user'
      }
    },
    
    // Unwind array
    { $unwind: '$user' },
    
    // Project final shape
    {
      $project: {
        _id: 0,
        userName: '$user.name',
        totalOrders: 1,
        totalSpent: 1,
        avgOrderValue: 1,
        lastOrderDate: 1
      }
    }
  ]);
};
```

---

## Transactions Pattern

Use transactions for multi-step operations that must all succeed or all fail:

```javascript
const createOrderWithPayment = async (userId, orderData, paymentData) => {
  const session = await mongoose.startSession();
  
  try {
    session.startTransaction();
    
    // Create order
    const order = await Order.create([orderData], { session });
    
    // Process payment
    const payment = await Payment.create([{
      ...paymentData,
      orderId: order[0]._id
    }], { session });
    
    // Update user stats
    await User.updateOne(
      { _id: userId },
      { 
        $inc: { 
          totalOrders: 1, 
          totalSpent: orderData.amount 
        } 
      },
      { session }
    );
    
    // Update inventory
    await Inventory.updateMany(
      { productId: { $in: order[0].items.map(i => i.productId) } },
      { $inc: { quantity: -1 } },
      { session }
    );
    
    // Commit if all succeeded
    await session.commitTransaction();
    
    return { order: order[0], payment: payment[0] };
    
  } catch (error) {
    // Rollback on any error
    await session.abortTransaction();
    throw error;
  } finally {
    // Always end session
    session.endSession();
  }
};
```

---

## Indexing Strategy

### Create Indexes
```javascript
// Single field index
userSchema.index({ email: 1 });

// Compound index (order matters!)
userSchema.index({ category: 1, createdAt: -1 });

// Text index for search
productSchema.index({ name: 'text', description: 'text' });

// Unique index
userSchema.index({ username: 1 }, { unique: true });

// Sparse index (only index documents with field)
userSchema.index({ referralCode: 1 }, { sparse: true });
```

### Index Best Practices
- ✅ Index fields used in queries frequently
- ✅ Index fields used in sorting
- ✅ Create compound indexes for common query patterns
- ✅ Put equality conditions before range conditions in compound indexes
- ✅ Monitor index usage with `.explain()`
- ❌ Don't over-index (slows writes)
- ❌ Don't index fields with low cardinality (boolean)

---

## Query Performance Tips

### Use lean() for Read-Only
```javascript
// ✅ 5x faster for read-only operations
const users = await User.find().lean();

// Only use full documents when you need methods/virtuals
const user = await User.findById(id); // Has .save(), virtuals
```

### Limit Results
```javascript
// ✅ ALWAYS limit results
const users = await User.find().limit(100);

// ❌ NEVER fetch unlimited results
const users = await User.find(); // Could return millions!
```

### Use Select Wisely
```javascript
// ✅ Include only needed fields
const users = await User.find().select('name email');

// ✅ Exclude specific fields
const users = await User.find().select('-passwordHash -__v');
```

### Cache Expensive Queries
```javascript
const cacheService = require('../services/cacheService');

const getPopularProducts = async () => {
  const cacheKey = 'popular-products';
  
  return await cacheService.getOrSet(
    cacheKey,
    async () => {
      return await Product.find({ views: { $gt: 1000 } })
        .sort({ views: -1 })
        .limit(10)
        .lean();
    },
    3600 // Cache for 1 hour
  );
};
```

---

## Common Mistakes

### ❌ Not Using Indexes
```javascript
// Slow without index on email
const user = await User.findOne({ email: 'test@example.com' });

// Solution: Add index
userSchema.index({ email: 1 });
```

### ❌ Selecting Password Fields
```javascript
// DANGEROUS: Includes password
const user = await User.findById(id);

// Solution: Use projection or set select: false in schema
const user = await User.findById(id).select('-passwordHash');
```

### ❌ Not Handling Bulk Operations
```javascript
// BAD: N queries
for (const userId of userIds) {
  await User.updateOne({ _id: userId }, { isActive: false });
}

// GOOD: 1 query
await User.updateMany(
  { _id: { $in: userIds } },
  { isActive: false }
);
```

---

## Database Checklist

- ✅ Use connection pooling (maxPoolSize: 10)
- ✅ Always use projections `.select()`
- ✅ Use `.lean()` for read-only queries
- ✅ Add indexes on frequently queried fields
- ✅ Avoid N+1 queries (use populate or batching)
- ✅ Use transactions for multi-step operations
- ✅ Set `select: false` for sensitive fields
- ✅ Always limit query results
- ✅ Use aggregation for complex queries
- ✅ Cache expensive queries
- ✅ Monitor query performance with `.explain()`
