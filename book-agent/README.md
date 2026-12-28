# Book agent

Builds print-ready books for Amazon KDP from the command line. The first book type is a word search book.

## Requirements

- Node 22.18 or newer
- [Claude Code](https://code.claude.com), signed in. It writes the words, so no API key is needed.

## Use

```bash
npm ci
node src/cli.ts new garden-birds --theme "garden birds" --author "Author Name"
node src/cli.ts build garden-birds
```

Each book is a folder in `books/`:

| File | Content |
|---|---|
| `book.json` | The settings from `new` |
| `plan.json` | Title, subtitle, back cover text and puzzle themes |
| `words.json` | The words of each finished puzzle |
| `interior.pdf`, `cover.pdf` | The files to upload to KDP |
| `report.md`, `checks.json` | The KDP checks, for people and for programs |
| `calls.jsonl` | Model, tokens and cost of each call |

Building again skips finished steps. Edit `plan.json` or `words.json` to change the text, or delete one to have it written again. If you delete `plan.json`, delete `words.json` too.

## Structure

| Folder | Job |
|---|---|
| `src/kdp` | KDP's print rules. No other file holds these numbers |
| `src/words` | Planning, writing and checking words |
| `src/puzzles` | Puzzle engines |
| `src/pdf` | Drawing the interior and the cover |
| `src/preflight` | Reading the finished files back and checking them |
| `src/run` | The book folder and the report |
| `prompts`, `skills` | What the models are told |

## Development

```bash
npm run typecheck
npm test
npm run install-skill
```

The last command installs the word-writing skill for every project on your computer. Run `git config core.hooksPath .githooks` once per clone.

Database tables live in `../supabase/migrations`. Their access rules are tested against a local Postgres in `test/migration.test.ts`.
