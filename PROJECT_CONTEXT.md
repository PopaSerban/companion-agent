# PROJECT_CONTEXT.md

> **Purpose**: Provide AI assistants and developers with comprehensive context about the Companion Agent project architecture, integrations, and key patterns.

---

## Overview

**Companion Agent** is a Node.js/Express backend platform designed to automate Amazon KDP (Kindle Direct Publishing) workflows. It combines AI-powered content generation, image processing, and cloud storage to help publishers create books, covers, puzzles, and marketing content at scale.

- **Runtime**: Node.js (CommonJS modules)
- **Framework**: Express 5.x
- **Database**: MongoDB Atlas (native driver, no Mongoose)
- **Default Port**: 3000

---

## Folder Structure

```
companion-agent/
├── index.js                 # Express app entry point, route registration, middleware setup
├── config.js                # Centralized environment variable exports
├── config/
│   └── paths.js             # File system path constants (PATHS.IMAGES, etc.)
├── controllers/             # Request handlers (business logic orchestration)
│   ├── auth/                # Login, signup, logout, password recovery
│   ├── billing/             # Stripe checkout, subscription, credit pack handling
│   ├── storage/             # ImageKit folder listing
│   ├── user/                # User profile GET/PATCH
│   └── *.js                 # Feature controllers (batch images, KDP cover, word search, etc.)
├── routes/                  # Express route definitions (thin layer, delegates to controllers)
│   ├── auth/                # /api/auth/* routes
│   ├── billing/             # /billing/* and /webhook/stripe
│   ├── kdp/                 # /api/generate-kdp-cover
│   ├── session/             # /api/session/*
│   ├── storage/             # /api/storage/*
│   ├── user/                # /api/user/*
│   └── *.js                 # Feature routes
├── services/                # Business logic and external integrations
│   ├── mongoDb/             # MongoDB collections: users, sessions, generations, credits, billing events, password resets
│   ├── imagekit/            # ImageKit upload, folder management
│   ├── fal/                 # fal.ai image generation (Flux Pro model)
│   ├── billing/             # Stripe client and plan/pack configuration
│   ├── email/               # Nodemailer (Gmail SMTP) for password reset emails
│   └── *.js                 # Feature services (word search, A+ content, etc.)
├── agents/                  # LangChain-powered AI agents
│   ├── suggestNicheAgent.js # Orchestrates niche research workflow
│   ├── generateKdpCoverAgent.js
│   ├── langchainTools.js    # Custom LangChain tools
│   └── *Schema.js           # Zod schemas for structured LLM output
├── middleware/
│   ├── auth.js              # JWT + session validation (sliding window 15-min inactivity)
│   ├── errorHandler.js      # Global error handler
│   └── promptProtection.js  # Input sanitization for AI prompts
├── models/
│   └── User.js              # User document builder, role constants
├── utils/
│   ├── jwt/                 # JWT sign/verify helpers
│   ├── db/                  # Database utilities
│   ├── kdp/                 # KDP-specific helpers
│   ├── imageProcessing.js   # Image upscaling for KDP dimensions
│   ├── validation.js        # Zod schemas for request validation
│   ├── dictionaryFilter.js  # Word filtering for puzzles
│   ├── ldnoobw.js           # Adult word list loader (NSFW puzzles)
│   └── *Preprompt.js        # System prompts for various AI features
├── scripts/                 # Utility scripts (DB init, testing)
├── puppeteer/               # Puppeteer automation (Amazon scraping)
├── docs/                    # API documentation
├── .cache/                  # Temporary generated files (gitignored)
├── generated/               # Output directory for generated content
└── a-plus-content/          # A+ content templates/assets
```

---

## Architecture Patterns

### MVC-ish Structure
- **Routes** → thin layer, define endpoints and call controllers
- **Controllers** → orchestrate request handling, validation, call services
- **Services** → encapsulate business logic, external API calls, database operations

### Authentication Flow
1. **Signup/Login** (`/api/auth/signup`, `/api/auth/login`) → returns JWT token
2. **JWT contains**: `sub` (userId), `email`, `role`, `name`, `surname`, `jti` (session ID)
3. **Session stored in MongoDB** with `expiresAt` (15-min sliding window)
4. **Auth middleware** validates token + session on every protected request
5. **Session touch** on each request extends expiry (sliding window)

### User Roles
Defined in `models/User.js`: `admin`, `basic`, `pro`, `ultrapro`

### Credit System
- Users have `credits.total` and `credits.lifetimeSpent`
- Credits spent via `spendCredits()` in `services/mongoDb/creditsService.js`
- Insufficient credits returns HTTP 402
- Credits granted via Stripe subscription or credit pack purchase

---

## Third-Party Integrations

### 1. OpenAI
- **Package**: `openai`, `@langchain/openai`
- **Usage**: Text generation (GPT models), image generation (DALL-E, gpt-image-1)
- **Env vars**: `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_IMAGE_MODEL`, `OPENAI_WORDSEARCH_MODEL`
- **Features**: Niche suggestions, image descriptions, word search words, cover prompts

### 2. LangChain
- **Package**: `langchain`, `@langchain/core`, `@langchain/openai`
- **Usage**: AI agent orchestration, structured output parsing, tool-based workflows
- **Location**: `agents/` directory
- **Key agents**: `suggestNicheAgent.js` (niche research), `generateKdpCoverAgent.js`

### 3. MongoDB Atlas
- **Package**: `mongodb` (native driver)
- **Connection**: `services/mongoDb/mongoClient.js`
- **Database name**: `bookAgent` (configurable via `MONGODB_DB`)
- **Collections**:
  - `users` - user accounts, subscriptions, credits
  - `activeSessions` - JWT sessions with TTL index
  - `generations` - image generation history per user
  - `creditTransactions` - credit spend/grant audit log
  - `billingEvents` - Stripe webhook event log
  - `passwordResets` - password recovery tokens

### 4. Stripe
- **Package**: `stripe`
- **Usage**: Subscriptions, one-time credit pack purchases, webhooks
- **Env vars**: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`
- **Webhook endpoint**: `/webhook/stripe` (raw body, before JSON parsing)
- **Plans**: Starter (25 credits/mo), Pro (100), Business (200)
- **Packs**: Small (40), Medium (120), Large (260)

### 5. ImageKit
- **Package**: `imagekit`
- **Usage**: Cloud image storage, CDN delivery
- **Env vars**: `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`, `IMAGEKIT_ID`, `USE_IMAGEKIT`
- **Per-user folders**: `/u_<userId>/batch/<folder>`, `/u_<userId>/cover-photos`
- **Location**: `services/imagekit/`

### 6. fal.ai
- **Package**: `@fal-ai/serverless-client`
- **Usage**: Alternative image generation (Flux Pro model) for batch coloring book images
- **Env vars**: `FAL_KEY`, `FAL_MODEL`
- **Rate limiting**: Bottleneck (10 concurrent, 100ms min time)
- **Location**: `services/fal/`

### 7. Nodemailer (Gmail SMTP)
- **Package**: `nodemailer`
- **Usage**: Password reset emails, password change notifications
- **Env vars**: `SMTP_SERVICE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- **Location**: `services/email/emailService.js`

### 8. Puppeteer
- **Package**: `puppeteer`, `puppeteer-extra`, `puppeteer-extra-plugin-stealth`
- **Usage**: Amazon KDP book data scraping
- **Location**: `puppeteer/`

---

## Key API Endpoints

### Authentication (Public)
- `POST /api/auth/signup` - Create account
- `POST /api/auth/login` - Login, returns JWT
- `POST /api/auth/recover/request` - Request password reset email
- `GET /api/auth/recover/validate` - Validate reset token
- `POST /api/auth/recover/confirm` - Set new password

### User (Protected)
- `GET /api/user/me` - Get user profile (sanitized, no passwordHash)
- `PATCH /api/user/me` - Update user profile fields
- `POST /api/auth/change-password` - Change password (revokes sessions)
- `POST /api/logout` - Logout (revoke session)

### Image Generation (Protected)
- `POST /api/generate-batch-images` - Batch coloring book images
- `POST /api/generate-book-image` - Single book image
- `POST /api/generate-kdp-cover` - KDP book cover
- `POST /api/kbi-batch-generator` - KBI batch generation (fal.ai)

### Content Generation (Protected)
- `POST /api/generate-word-search-puzzles` - Word search puzzles
- `POST /api/generate-a-plus-content` - A+ marketing content

### AI Agents (Protected)
- `POST /agent/decide-on-categories` - Get niche suggestions
- `POST /agent/get-niche-data` - Scrape Amazon book data for niche
- `POST /agent/suggest-niche` - Full niche analysis workflow

### Storage (Protected)
- `GET /api/storage/folders` - List user's ImageKit subfolders

### Billing (Protected)
- `POST /billing/create-checkout-session` - Start Stripe checkout
- `GET /billing/subscription` - Get subscription status
- `POST /billing/cancel-subscription` - Cancel subscription
- `GET /billing/credits` - Get credit balance

### Webhook
- `POST /webhook/stripe` - Stripe webhook (raw body, public)

---

## Environment Variables

See `.env.example` for full list. Key variables:

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | JWT signing secret |
| `OPENAI_API_KEY` | OpenAI API key |
| `OPENAI_MODEL` | Default text model (gpt-3.5-turbo) |
| `OPENAI_IMAGE_MODEL` | Image model (gpt-image-1, dall-e-3) |
| `STRIPE_SECRET_KEY` | Stripe API key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signature secret |
| `IMAGEKIT_*` | ImageKit credentials |
| `USE_IMAGEKIT` | Enable ImageKit uploads (true/false) |
| `SAVE_LOCALLY` | Save generated images locally (true/false) |
| `STRIP_AI_METADATA` | Strip AI metadata from images (default: true) |
| `FAL_KEY` | fal.ai API key |
| `SMTP_*` | Email configuration |
| `FRONTEND_URL` | Frontend URL for CORS/redirects |
| `DISABLE_CORS` | Disable CORS for local dev (true/false) |

---

## Security Features

- **Helmet**: Secure HTTP headers
- **Rate Limiting**: 100 requests per 15 minutes per IP
- **JWT + Session**: Dual validation with sliding window expiry
- **Password Hashing**: bcrypt
- **Password Reset**: SHA-256 hashed tokens, 10-min TTL
- **Session Revocation**: On password change, all sessions revoked
- **Prompt Protection**: Input sanitization middleware for AI prompts
- **AI Metadata Stripping**: Removes all AI-generated metadata from images to prevent detection by Amazon KDP

---

## Database Indexes

Created on startup in `index.js`:
- `activeSessions`: TTL index on `expiresAt`, unique on `jti`
- `creditTransactions`: Compound index on `(userId, createdAt)`
- `billingEvents`: Index on `stripeEventId`
- `generations`: Compound unique index on `(userId, folderPath)`

---

## Image Processing Pipeline

1. **Generate** image via OpenAI or fal.ai
2. **Save locally** to `.cache/` or `generated/`
3. **Upscale** for KDP dimensions (`utils/imageProcessing.js`)
4. **🔒 Strip AI metadata** to prevent detection (`middleware/imageMetadataStripper.js`)
5. **Upload** upscaled version to ImageKit (if enabled)
6. **Persist** generation metadata to MongoDB
7. **Delete** local files after successful upload (for covers)

---

## AI Agent Workflow (Niche Suggestion)

1. `suggestNicheAgent` calls `decideOnCategoriesTool` → LLM generates 10 niches
2. For each niche, calls `getNicheDataTool` → Puppeteer scrapes Amazon
3. Aggregates data, sends to LLM for analysis
4. Returns structured JSON with best niche recommendation

---

## Validation

- **Zod** schemas in `utils/validation.js` for request body validation
- Structured output parsing for LLM responses via LangChain + Zod

---

## Notes for AI Assistants

- **CommonJS**: Use `require()`, not `import`
- **No Mongoose**: Direct MongoDB driver usage
- **Per-user isolation**: ImageKit folders prefixed with `u_<userId>`
- **Credit deduction**: Happens before generation, not after
- **Webhook order**: Stripe webhook route registered BEFORE `express.json()` middleware
- **Session sliding window**: 15 minutes of inactivity = session expires
- **Error handling**: Global error handler in `middleware/errorHandler.js`
- **AI Metadata Stripping**: All generated images have metadata stripped via Sharp before upload to prevent Amazon KDP detection. Feature controlled by `STRIP_AI_METADATA` env var (default: true). Removes all AI identifiers (Software, Make, Model, Creator, etc.) and adds clean EXIF DateTime with current time for authenticity. EXIF and file system timestamps are synchronized.
