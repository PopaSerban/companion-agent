# Companion Agent

The backend of a set of tools for publishing books on Amazon KDP. It makes coloring pages, covers, A+ pictures and puzzle word lists, compares niches, keeps each user's gallery, and sells credits.

## Run it
You need Node 22.18 or newer. It runs the TypeScript directly, so there is no build step.

```bash
npm install
cp .env.example .env   # then fill in the settings; each one is explained there
npm run dev
```

Finding the subject of a picture with a model on this server (`src/cutout`) is off for now, because it needs up to 9 GB of memory for each picture. The lines for it in `src/app.ts` are commented out. To use it again, bring them back and run `npm run model` once (115 MB).

The server listens on `http://localhost:3000`. `GET /health` says whether it runs.

| Command | What it does |
| --- | --- |
| `npm start` | Starts the server |
| `npm run dev` | Starts it and restarts after each change |
| `npm run account -- you@example.com --credits 500 --role admin` | Shows or changes the credits and role of one account |
| `npm run model` | Downloads the model for `src/cutout`, which is off for now |
| `npm run typecheck` | Checks the types |
| `npm test` | Runs the tests, without the network and without costs |

## Where things are
```
src/
  main.ts      Starts and stops the server
  app.ts       Order of the middleware and routes
  config.ts    Reads and checks the settings
  auth/        Sign-up, login and the check of each request
  account/     Profile and dashboard
  billing/     Plans and credit packs with Stripe
  gallery/     Files and folders on ImageKit
  images/      Pictures from fal.ai
  cutout/      Off for now: finds the subject of a picture, with a model on this server
  jobs/        Queue for slow work
  text/        Questions to the text model
  words/       Word lists for puzzles
  research/    Niche ideas and reports from public Amazon pages
test/          Tests, against stand-ins for the outside services
supabase/      Database migrations
book-agent/    Builds print-ready books from the command line
```

## API
Send `Authorization: Bearer <Supabase access token>` with every request, except for sign-up, login and password reset.

| Route | Purpose |
| --- | --- |
| `/api/auth/signup`, `login`, `logout`, `recover/request`, `recover/confirm` | Accounts |
| `/api/user/me`, `/api/dashboard` | Profile and numbers |
| `/api/images`, `/api/projects`, `/api/storage/*` | Gallery. `POST /api/images` saves a `picture` with a `name` in a `folder` |
| `/api/images/subject-mask` | Takes a `picture`, answers with a gray PNG of the same size: white is the subject. Free, nothing is saved |
| `/api/images/generate-batch`, `/api/edit-image-pro`, `/api/remove-background`, `/api/generate-a-plus-content` | Pictures |
| `/api/cover-fronts` | Draws one front cover in a `style`, with the `title` as part of the art. 2 credits. The web app adds the spine and the back |
| `/api/generate-word-search-puzzles` | Word lists |
| `/api/word-lists` | One reviewed word list with a title for each puzzle, at the level `smart` or `expert` |
| `/api/jobs/:id` | State and result of a queued job |
| `/api/research/ideas`, `/api/research/niche`, `/api/research/suggestion` | Niche ideas, a report on one niche, the best of eight ideas |
| `/billing/create-subscription`, `create-credit-pack`, `portal` | Payments |

Errors always look like `{ "error": "text for people", "code": "text_for_programs", "requestId": "..." }`. The same ID is in the server's log.

Queued work waits for the result by default. Send `Prefer: respond-async` to get the job at once, and ask `/api/jobs/:id` later. With an `Idempotency-Key` header, a repeated request does not cost credits twice.

For the drawings of a puzzle book, send `themes: [{ title, words }]` to `/api/images/generate-batch`, one for each puzzle. Page 1 belongs to the first theme, and so on. Add `style` (`storybook`, `cute`, `natural` or `ornamental`) to give all pages one look: the first good drawing becomes the reference for the others. Add `fills` with the size of the book, such as `6x9`, for drawings that run to the cut edge. They include the bleed: 6.125 x 9.25 inches for a 6 x 9 book.

`/api/word-lists` takes `{ theme, puzzles, wordsPerPuzzle, gridSize, audience, level }` and answers with `{ total, puzzles: [{ title, words }] }`. It runs the word list agent of `book-agent/` with an API key, because a product may not send its users' work through a personal Claude plan. Smart costs 1 credit per 25 puzzles, Expert 3 credits per 10. While the job runs, `puzzles` grows by five at a time. When the agent has to stop early, it delivers the finished puzzles, and only those cost credits. Each user can place 10 orders an hour.

A coloring page batch saves its progress. While it runs, the `result` of its job is `{ folder, total, failed, files }`, and `files` grows as pages finish. A page that fails or has a flaw is drawn a second time. If the flaw stays, the page is kept and its `problems` say what is wrong. When a server dies, the next one keeps the finished pages and collects the pictures that were already ordered.

## Amazon pages
Niche research opens public search and book pages of Amazon with Puppeteer: one page every 4 seconds for the whole server, each page at most once a day. It does not hide that it is an automated browser. When Amazon shows a captcha or refuses, all research stops for an hour and the credits go back.

Amazon's terms do not allow automated reading, so treat this as a tool for small volumes. For many users, put a paid data service behind the `BookShop` interface in `src/research/bookShop.ts`.
