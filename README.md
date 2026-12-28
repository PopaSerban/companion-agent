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

---

## 🗂️ Project Structure
```
src/           # The TypeScript server. New and rewritten code goes here
  main.ts      # Starts and stops the server
  app.ts       # Order of the middleware and routes
  config.ts    # Reads and checks the settings
  legacy.ts    # The old JavaScript routes that are still in use
test/          # Tests of the server, against a stand-in for Supabase
book-agent/    # Builds print-ready books from the command line
supabase/      # Database migrations
controllers/, routes/, services/, utils/, agents/   # Old JavaScript, moving to src/
```

Node 22.18 or newer runs the TypeScript directly, so there is no build step.

| Command | What it does |
| --- | --- |
| `npm start` | Starts the server |
| `npm run dev` | Starts it and restarts after each change |
| `npm run account -- you@example.com --credits 500 --role admin` | Shows or changes the credits and role of one account |
| `npm run typecheck` | Checks the types |
| `npm test` | Runs the tests |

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
     SUPABASE_URL=https://your-project.supabase.co
     SUPABASE_ANON_KEY=your_anon_key
     SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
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
