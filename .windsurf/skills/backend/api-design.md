# Backend API Design Patterns

**Skills:** api-design, restful-api, response-format, http-methods, api-versioning

---

## RESTful Conventions

```javascript
// ✅ GOOD: RESTful resource naming
GET    /api/users              // List all users
GET    /api/users/:id          // Get specific user
POST   /api/users              // Create new user
PATCH  /api/users/:id          // Partial update user
DELETE /api/users/:id          // Delete user
GET    /api/users/:id/orders   // Nested resources

// ❌ BAD: Non-RESTful
GET    /api/getUser
POST   /api/createUser
```

---

## Response Format

```javascript
// utils/response.js
class ApiResponse {
  static success(data, message = 'Success') {
    return { success: true, message, data };
  }

  static error(message, errors = null) {
    return { success: false, message, ...(errors && { errors }) };
  }

  static paginated(data, pagination) {
    return {
      success: true,
      data,
      pagination: { page, limit, total, pages }
    };
  }
}
```

---

## HTTP Status Codes

- **200 OK**: Successful GET, PATCH
- **201 Created**: Successful POST
- **204 No Content**: Successful DELETE
- **400 Bad Request**: Validation error
- **401 Unauthorized**: Auth required
- **403 Forbidden**: Insufficient permissions
- **404 Not Found**: Resource not found
- **409 Conflict**: Resource conflict
- **500 Server Error**: Unexpected error

---

## Pagination Pattern

```javascript
exports.getUsers = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;
  
  const [data, total] = await Promise.all([
    User.find().skip(skip).limit(limit).lean(),
    User.countDocuments()
  ]);
  
  res.json(ApiResponse.paginated(data, {
    page: parseInt(page),
    limit: parseInt(limit),
    total,
    pages: Math.ceil(total / limit)
  }));
});
```

---

## API Versioning

```javascript
// index.js
app.use('/api/v1', v1Routes);
app.use('/api/v2', v2Routes);
```

---

## Checklist

- ✅ Use RESTful naming
- ✅ Consistent response format
- ✅ Proper status codes
- ✅ Pagination for lists
- ✅ Validate query params
- ✅ Version APIs
