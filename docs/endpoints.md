# Companion Agent API Endpoints

---

## Storage

### GET /api/storage/folders
- Purpose: List immediate subfolders under the authenticated user's ImageKit root folder.
- Headers:
  - Authorization: Bearer <token>
- Response: `200 OK`
```json
{
  "root": "u_<userId>",
  "batch": ["project_one", "project_two"],
  "coverPhotos": ["2025-08-21", "fantasy_series"],
  "aPlusContent": ["princess-coloring-a-content"]
}
```
Notes:
- When `USE_IMAGEKIT` is disabled, returns empty arrays for `batch`, `coverPhotos`, and `aPlusContent`, plus a `warning` field.

### POST /api/storage/subfolders
- Purpose: List immediate subfolders under a user-relative path (e.g., `batch`, `cover-photos`, `batch/my-project`).
- Headers:
  - Authorization: Bearer <token>
  - Content-Type: application/json
- Body:
```json
{ "path": "batch/my-project" }
```
- Response: `200 OK`
```json
{
  "root": "u_<userId>",
  "subPath": "batch/my-project",
  "subfolders": ["v1", "v2", "drafts"]
}
```
Notes:
- You may also send `{ "folder": "..." }` instead of `path`.
- When `USE_IMAGEKIT` is disabled, returns `subfolders: []` and a `warning` field.
- The `path` is resolved relative to the user's ImageKit root: `/u_<userId>/<path>`.

### POST /api/storage/delete-folder
- Purpose: Delete a folder (and its contents) under the authenticated user's ImageKit root.
- Headers:
  - Authorization: Bearer <token>
  - Content-Type: application/json
- Body:
```json
{ "path": "batch/my-project" }
```
- Response: `200 OK`
```json
{ "root": "u_<userId>", "subPath": "batch/my-project", "deleted": true }
```
Notes:
- Protected folders cannot be deleted: `batch`, `cover-photos`, `a-plus-content` (top-level only).
- The `path` is user-relative: `/u_<userId>/<path>`.
- When `USE_IMAGEKIT` is disabled, returns `deleted: false` and a `warning` field.

### POST /api/storage/delete-file
- Purpose: Delete a single file under a user-relative folder in ImageKit.
- Headers:
  - Authorization: Bearer <token>
  - Content-Type: application/json
- Body:
```json
{ "path": "cover-photos/series-one", "fileName": "african_wildlife_coloring_book_1755791688297_1_pYJsIJPqa.png" }
```
- Response: `200 OK`
```json
{ "root": "u_<userId>", "subPath": "cover-photos/series-one", "fileName": "african_wildlife_coloring_book_1755791688297_1_pYJsIJPqa.png", "deleted": true, "fileId": "<ik_file_id>", "filePath": "/u_<userId>/cover-photos/series-one/african_wildlife_coloring_book_1755791688297_1_pYJsIJPqa.png" }
```
Notes:
- The `path` is resolved relative to the user's ImageKit root: `/u_<userId>/<path>`.
- Returns `404 Not Found` if the file cannot be located under the path.
- When `USE_IMAGEKIT` is disabled, returns `deleted: false` and a `warning` field.

### POST /api/storage/files
- Purpose: List immediate files under a user-relative path (e.g., `batch/my-project`).
- Headers:
  - Authorization: Bearer <token>
  - Content-Type: application/json
- Body:
```json
{ "path": "batch/my-project" }
```
- Response: `200 OK`
```json
{
  "root": "u_<userId>",
  "subPath": "batch/my-project",
  "files": [
    { "filePath": "https://ik.imagekit.io/<your_imagekit_id>/u_<userId>/batch/my-project/001.png" }
  ]
}
```
Notes:
- You may also send `{ "folder": "..." }` instead of `path`.
- When `USE_IMAGEKIT` is disabled, returns `files: []` and a `warning` field.
- The `path` is resolved relative to the user's ImageKit root: `/u_<userId>/<path>`.
 - Each `filePath` is an absolute ImageKit URL suitable for direct use in frontend components (e.g., ImageKit React `IKImage` via `src`).


Base URL: http://localhost:3000

All endpoints accept and return JSON unless noted.

Global headers:
- Content-Type: application/json
- Authorization: Bearer <token> (required for all non-auth routes)

---

## Auth

Authentication

- Public: `/api/auth/signup`, `/api/auth/login`
- Protected: all other `/api/*` and all `/agent/*` require `Authorization: Bearer <token>`
- Inactivity timeout: tokens expire after 15 minutes of inactivity (sliding window)

### POST /api/auth/login
- Purpose: Authenticate a user.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "email": "user@example.com",
  "password": "YourStrongPassword1!"
}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "YourStrongPassword1!"
  }'
```

### Password Recovery

#### POST /api/auth/recover/request
- Purpose: Request a password reset link. Responds 200 regardless of account existence.
- Headers:
  - Content-Type: application/json
- Body:
```json
{ "email": "user@example.com" }
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/auth/recover/request" \
  -H "Content-Type: application/json" \
  -d '{ "email": "user@example.com" }'
```

#### GET /api/auth/recover/validate
- Purpose: Optional UI pre-check to validate a token before showing reset form.
- Query:
  - `token=RAW_TOKEN`
- Example cURL:
```bash
curl -X GET "http://localhost:3000/api/auth/recover/validate?token=RAW_TOKEN"
```

#### POST /api/auth/recover/confirm
- Purpose: Confirm password reset with token and new password.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "token": "RAW_TOKEN",
  "newPassword": "NewStrongerPassword2!"
}
```
- Response: `200 OK`
```json
{ "message": "Password has been reset successfully." }
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/auth/recover/confirm" \
  -H "Content-Type: application/json" \
  -d '{
    "token": "RAW_TOKEN",
    "newPassword": "NewStrongerPassword2!"
  }'
```

### POST /api/auth/change-password
- Purpose: Change a user's password using their email, old password, and new password.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "email": "user@example.com",
  "oldPassword": "CurrentPassword1!",
  "newPassword": "NewStrongerPassword2!"
}
```
- Response: `200 OK`
```json
{ "message": "Password updated" }
```
- Errors:
  - `400 Bad Request` when required fields are missing
  - `401 Unauthorized` when credentials are invalid (unknown email or wrong old password)

- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/auth/change-password" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "oldPassword": "CurrentPassword1!",
    "newPassword": "NewStrongerPassword2!"
  }'
```

- Response: `201 Created`
```json
{
  "id": "<userId>",
  "role": "basic",
  "token": "<jwtBearerToken>"
}
```

### POST /api/auth/logout
- Purpose: Revoke the current session (requires Bearer token)
- Headers:
  - Content-Type: application/json
  - Authorization: Bearer <token>
- Body: none
- Response: `204 No Content`
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/auth/logout" \
  -H "Authorization: Bearer $TOKEN"
```

### POST /api/auth/signup
- Purpose: Register a new user.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "email": "newuser@example.com",
  "password": "ChooseAStrongPassword1!",
  "name": "New",
  "surname": "User",
  "dateOfBirth": "1990-01-01",
  "role": "basic"
}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/auth/signup" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "newuser@example.com",
    "password": "ChooseAStrongPassword1!",
    "name": "New",
    "surname": "User",
    "dateOfBirth": "1990-01-01",
    "role": "basic"
  }'
```

### GET (subscriptions)
- Purpose: List subscriptions.
- Note: The collection does not specify a URL for this request. If this endpoint exists, confirm the path (e.g., /api/auth/subscriptions or similar) in the server routes and call it accordingly.

---

## User

### GET /api/user/me
- Purpose: Return the authenticated user's data (sanitized, no password and no id).
- Headers:
  - Authorization: Bearer <token>
- Response: `200 OK`
```json
{
  "email": "user@example.com",
  "role": "basic",
  "name": "Jane",
  "surname": "Doe",
  "dateOfBirth": "1990-01-15",
  "theme": "dark",
  "city": "Bucharest"
}
```
- Example cURL:
```bash
curl -X GET "http://localhost:3000/api/user/me" \
  -H "Authorization: Bearer $TOKEN"
```

### PATCH /api/user/me
- Purpose: Update the authenticated user's properties. Password and role cannot be changed here.
- Notes:
  - Supports changing `email` (rotates token and returns a new `token`).
  - Accepts arbitrary top-level fields (e.g., `theme`, `city`), excluding forbidden keys: `_id`, `id`, `password`, `passwordHash`, `role`, `createdAt`, `passwordChangedAt`.
  - Disallows keys starting with `$` or containing `.`.
- Headers:
  - Content-Type: application/json
  - Authorization: Bearer <token>
- Body (example):
```json
{
  "name": "Jane",
  "theme": "light",
  "timezone": "Europe/Bucharest"
}
```
- Body (email change):
```json
{ "email": "new@example.com" }
```
- Response: `200 OK`
```json
{
  "success": true,
  "user": {
    "email": "new@example.com",
    "role": "basic",
    "name": "Jane",
    "surname": "Doe",
    "dateOfBirth": "1990-01-15",
    "theme": "light",
    "timezone": "Europe/Bucharest"
  },
  "token": "<present only when email changed>"
}
```

---

## Generation

### POST /api/generate-book-image
- Purpose: Generate a single book image from a prompt.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "prompt": "create me an image of a ninja standing on a vertical wood block on a night prowling. simple lines. suitable for kids 3-6 years old"
}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/generate-book-image" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "create me an image of a ninja standing on a vertical wood block on a night prowling. simple lines. suitable for kids 3-6 years old"
  }'
```

### POST /api/generate-batch-images
- Purpose: Generate multiple images in a batch.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "description": "wizards, magical creatures in different situations, witches, fairytales. no princesses",
  "folder": "princess_word_search",
  "count": 14
}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/generate-batch-images" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "wizards, magical creatures in different situations, witches, fairytales. no princesses",
    "folder": "princess_word_search",
    "count": 14
  }'
```

### POST /api/generate-word-search-puzzles
- Purpose: Generate multiple word-search puzzles.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "description": "adult-themed word search; use slang as appropriate; no duplicates or invented words",
  "puzzles": 70,
  "wordsPerPuzzle": 15,
  "nsfw": true
}
```
- Notes:
  - Set "nsfw" to true for adult themes; false or omit for standard themes.
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/generate-word-search-puzzles" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "adult-themed word search; use slang as appropriate; no duplicates or invented words",
    "puzzles": 70,
    "wordsPerPuzzle": 15,
    "nsfw": true
  }'
```

### POST /api/generate-a-plus-content
- Purpose: Generate A+ (enhanced) marketing content/assets.
- Headers:
  - Content-Type: application/json
  - Authorization: Bearer <token> (required for ImageKit upload)
- Body:
```json
{
  "productDescription": "a word puzzle coloring book for little kids; top-down view of an open book on a table",
  "niche": "princess niche coloring book for kids/girls",
  "folderName": "princess-coloring-a-content"
}
```
- Notes:
  - You may also send `folder` instead of `folderName`.
  - When `USE_IMAGEKIT=true` and authenticated, the generated image is uploaded to `/u_<userId>/a-plus-content/<folderName>`.
  - Response includes `imageKit` with `absolutePath` and `logicalPath` when uploaded.
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/generate-a-plus-content" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "productDescription": "a word puzzle coloring book for little kids; top-down view of an open book on a table",
    "niche": "princess niche coloring book for kids/girls",
    "folderName": "princess-coloring-a-content"
  }'
```

Notes:
- When `USE_IMAGEKIT=true`, images are uploaded under the authenticated user's ImageKit root folder:
  - Batch images: `/u_<userId>/batch/<folder>`
  - KDP covers: `/u_<userId>/cover-photos[/<folder>]`
  - A+ content: `/u_<userId>/a-plus-content/<folderName>`
- The database stores the logical `folderPath` relative to the user root, e.g.:
  - Batch: `batch/<folder>`
  - Cover: `cover-photos` or `cover-photos/<folder>`
  - A+ content: `a-plus-content/<folderName>`

### POST /api/generate-kdp-cover
- Purpose: Generate a KDP cover concept.
- Headers:
  - Content-Type: application/json
  - Authorization: Bearer <token> (required for ImageKit upload)
- Body:
```json
{
  "niche": "naughty word search",
  "description": "word search puzzle for adults with naughty words.",
  "author": "Fanny Finder",
  "title": "Princess Word Puzzle",
  "text": "Color Your Dreams!",
  "objects": [
    "funny character; implies something dirty; give it some character"
  ],
  "folder": "series-one" // optional; subfolder under cover-photos
}
```
- Notes:
  - When `USE_IMAGEKIT=true` and authenticated, the upscaled cover image is uploaded to `/u_<userId>/cover-photos[/<folder>]`.
  - Persistence uses logical `folderPath` of `cover-photos` or `cover-photos/<folder>`.
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/generate-kdp-cover" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "niche": "naughty word search",
    "description": "word search puzzle for adults with naughty words.",
    "author": "Fanny Finder",
    "title": "Princess Word Puzzle",
    "text": "Color Your Dreams!",
    "objects": [
      "funny character; implies something dirty; give it some character"
    ],
    "folder": "series-one"
  }'
```

### POST /api/suggest-category
- Purpose: Suggest a category for a given query.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "query": "coloring book"
}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/api/suggest-category" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "coloring book"
  }'
```

---

## Agent

### POST /agent/decide-on-categories
- Purpose: Agent decides on recommended categories.
- Headers: (as needed)
- Body: none
- Example cURL:
```bash
curl -X POST "http://localhost:3000/agent/decide-on-categories"
```

### POST /agent/suggest-niche
- Purpose: Agent suggests niche ideas.
- Headers:
  - Content-Type: application/json (if sending a body)
- Body: {}
```json
{}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/agent/suggest-niche" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### POST /agent/chroma-debug/query
- Purpose: Debug/search embeddings or vector store.
- Headers:
  - Content-Type: application/json
- Body:
```json
{
  "query": "word search book",
  "limit": 5
}
```
- Example cURL:
```bash
curl -X POST "http://localhost:3000/agent/chroma-debug/query" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "word search book",
    "limit": 5
  }'
```

---

## Notes
- All examples use http://localhost:3000. Adjust base URL/port for your environment.
- If your server enforces authentication, include: `Authorization: Bearer <token>` using the token obtained from the login endpoint.
- The Postman collection did not include response samples; consult server logs or code for exact response shapes.
- The "subscriptions" request in the collection is missing a URL; verify the exact route in your server configuration before calling.

### Image Storage & Persistence
- By default images are saved locally (see `.cache/`).
- If `USE_IMAGEKIT=true` and ImageKit credentials are configured, images are uploaded to ImageKit with `useUniqueFileName=true`.
- MongoDB persistence stores generation history documents with:
  - `userId` (if Bearer token provided)
  - `folderPath` (ImageKit folder name when uploading, otherwise normalized local folder name)
  - `descriptions` (appended)
  - `imageUrls` (appended; ImageKit URLs when uploading, local file paths otherwise)
  - `generationType` distinguishing features, e.g. `"bookImages"` for batch images and `"cover"` for KDP covers.

Env vars for ImageKit uploads:
```
USE_IMAGEKIT=true
IMAGEKIT_PUBLIC_KEY=...
IMAGEKIT_PRIVATE_KEY=...
IMAGEKIT_URL_ENDPOINT=...
```
