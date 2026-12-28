---
name: word-search-book
description: Builds a print-ready word search book for Amazon KDP, with interior, cover and check report. Use when someone asks for a word search book, or wants to continue, rebuild or check one.
---

# Word search book

The tool in `book-agent/` does the work. Run its commands from that folder, and run `npm ci` first if `node_modules` is missing.

1. Settle the theme and the author name. Both must come from the person. Use the defaults for everything else unless they ask: adults, 60 puzzles, 18 words each, 8.5 x 11 inches, white paper.
2. Pick a short name with hyphens and create the book:

   ```bash
   node src/cli.ts new garden-birds --theme "garden birds" --author "Author Name"
   ```

3. Build it. This takes roughly 10 minutes for 60 puzzles, so run it in the background:

   ```bash
   node src/cli.ts build garden-birds
   ```

4. Read `books/<name>/report.md`. Tell the person whether every check passed, where `interior.pdf` and `cover.pdf` are, and what to declare to KDP about AI.

If the build stops, it says what to change. Fix that and run `build` again: finished steps are kept. To change words or titles by hand, edit `words.json` or `plan.json` and build again. Never edit the PDFs.

To show a finished book in the web app, run `node src/cli.ts publish <name>`. Do this only when the person asks for it. It needs `book-agent/.env`, which the person fills in. Never read or print that file.
