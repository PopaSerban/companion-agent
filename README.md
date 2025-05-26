# Companion Agent

**Automate. Optimize. Scale.**

_Companion Agent is a modern platform designed to automate and accelerate Amazon KDP publishing workflows. Built for creators, publishers, and power users, it combines cutting-edge AI, scalable infrastructure, and robust modularity to supercharge your publishing pipeline._

---

## 🚀 Vision
Empower anyone to publish smarter, faster, and at scale on Amazon KDP—leveraging automation, intelligent agents, and seamless integrations.

---

## ✨ Core Features
- **AI-Powered Agents**: Generate book content, covers, categories, and more using advanced LangChain and OpenAI integrations.
- **Automated Niche Research**: Instantly analyze Amazon KDP niches and competition for data-driven publishing decisions.
- **Batch Image & Content Generation**: Create, upscale, and process images and text in bulk, ready for upload.
- **Word Search & Puzzle Creation**: Unique puzzle and activity book generation with customizable themes (including adult content support).
- **Role-Based User Management**: Secure authentication, granular access control, and scalable multi-user support.
- **Extensible Microservices**: Clean MVC architecture for rapid feature development and integration.
- **Advanced Security**: Multi-layered protection against prompt injection attacks with both pattern matching and AI verification.
- **Flexible Configuration**: Fine-tune security settings to balance safety and usability.

## 🛡️ Prompt Injection Protection

Our application includes a robust prompt injection protection system that uses a hybrid approach:

1. **Pattern Matching**: Fast, efficient detection of known injection patterns
2. **AI Verification**: Optional AI-based analysis for sophisticated attacks
3. **Configurable Thresholds**: Adjust sensitivity based on your needs

### Configuration Options

Set these environment variables to customize the protection:

```env
# Enable/disable the protection (default: true)
ENABLE_PROTECTION=true

# Enable AI verification (requires OPENAI_API_KEY)
ENABLE_AI_VERIFICATION=true

# Confidence threshold for AI verification (0-1, higher = more strict)
AI_VERIFICATION_THRESHOLD=0.7

# AI model to use for verification
AI_VERIFICATION_MODEL=gpt-3.5-turbo

# Maximum text length to send for AI verification
AI_MAX_TEXT_LENGTH=1000
```

---

## 🗂️ Project Structure
```
controllers/   # Feature logic (auth, kdp, batch, puzzles, etc.)
routes/        # Express routes, organized by feature
services/      # Business logic and integrations
models/        # Data models (User, Book, etc.)
utils/         # Utilities (db, jwt, scraping, image, etc.)
agents/        # LangChain-powered AI agent tools
```

---

## 🏆 Why Companion Agent?
- **Purpose-built for KDP automation**
- **AI-first, future-ready architecture**
- **Professional, maintainable, and scalable**
- **Open for extension: add your own agents, endpoints, and automations**

---

Learn more, contribute, or get in touch to see how Companion Agent can power your KDP publishing journey.
   npm install
   ```
2. **Configure environment**
   - Copy `.env.example` to `.env` and fill in:
     ```env
     MONGODB_URI=your_mongodb_atlas_uri
     JWT_SECRET=your_jwt_secret
     PORT=3000
     ```
3. **Start the server**
   ```bash
   npm start
   ```
   The server runs at `http://localhost:3000` by default.

---

## 🌟 Platform Features

- **Smart Niche & Category Suggestion:**
  - Instantly generate promising Amazon KDP niches and categories using AI-driven analysis.

- **KDP Book Data Scraping:**
  - Retrieve real-time Amazon KDP book data (title, price, reviews, links, etc.) for any niche.

- **Batch Image Generation:**
  - Mass-create and upscale images for books, covers, and activity pages with robust automation.

- **KDP Cover Generation:**
  - Generate professional KDP book covers with AI, including support for custom prompts and niche targeting.

- **Word Search Puzzle Creation:**
  - Automatically generate unique, themed word search puzzles—including adult content support—with strong uniqueness and customizable vocabulary.

- **A+ Content Image Generation:**
  - Create A+ marketing images tailored for Amazon product pages, optimized for niche and product context.

- **Agent-Based Automation:**
  - Modular LangChain-powered agents orchestrate complex publishing workflows, from research to content generation to upload preparation.

### Login
- **Endpoint:** `POST /api/auth/login`
- **Body:**
  ```json
  {
    "email": "user@example.com",
    "password": "YourPassword1!"
  }
  ```
- **Response:**
  ```json
  {
    "id": "...",
    "role": "basic",
    "token": "<jwt_token>"
  }
  ```

---

## Environment Variables
- `MONGODB_URI` - MongoDB Atlas connection string
- `JWT_SECRET`  - Secret for signing JWT tokens
- `PORT`        - (Optional) Server port (default: 3000)

---

## Extending
- Add new features by creating controllers, routes, and services in their respective subfolders.
- See `agents/` for LangChain-powered agent tools.

---

## License
MIT
