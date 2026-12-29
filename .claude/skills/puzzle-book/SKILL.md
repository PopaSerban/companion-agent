---
name: puzzle-book
description: Builds a print-ready word search, crossword, sudoku, maze, cryptogram, connect-the-dots, number search, word scramble, missing vowels, hangman or coloring book for Amazon KDP, with interior, cover and check report. Use when someone asks for a puzzle book, or wants to continue, rebuild or check one.
---

# Puzzle book

The tool in `book-agent/` does the work. Run its commands from that folder, and run `npm ci` first if `node_modules` is missing.

1. Settle the theme. It must come from the person. The author name does too: `books/author.json` holds the one they saved. If that file is missing, ask for the name and save it with `node src/cli.ts author "Their Name"`. Never make one up. Use the defaults for everything else unless they ask: adults, 60 puzzles, 18 words in each word search, 16 in each crossword, 8.5 x 11 inches, white paper.
2. Pick a short name with hyphens and create the book:

   ```bash
   node src/cli.ts new garden-birds --theme "garden birds"
   ```

   Add `--author "Pen Name"` only when this book needs another name than the saved one.
   Add `--kind crossword`, `--kind sudoku`, `--kind maze`, `--kind cryptogram`, `--kind connect-dots`, `--kind number-search`, `--kind word-scramble`, `--kind missing-vowels` or `--kind hangman` for those books. Hangman takes `--words 1`, `2` or `4` for the words on a page. Connect-the-dots books hold up to 69 (easy), 80 (medium) or 84 (hard) different animals, and the person cannot choose which ones. Suggest a theme that names no group of animals, or the cover promises something the book does not hold. For cryptograms, ask the person to read `texts.json` before they publish: the texts are new, but a check can miss a known quote. Never add quotes to it unless the person has checked the wording, the source and the rights. For a word search in a shape, add `--shape heart` (or circle, star, tree, diamond). For a sudoku or maze book, `--per-page 2` or `4` makes it shorter and cheaper to print. Add `--large-print` when the person wants large print. For word searches, scrambles, missing vowels and hangman, `--level smart` uses cheaper models. Leave it out unless the person asks: the default, expert, suits books for sale. For a coloring book, add `--kind coloring --drawings 30 --detail simple` (or `medium`, `detailed`).
   For a book like the successful ones in shops, suggest these and explain them in a sentence: `--trim 6x9 --shape heart --grid 13 --words 9 --letters large` for few words in big letters, `--font fredoka` for a playful heading, `--name-page --thank-you` for ready pages, `--facing-drawings --detail medium --look storybook` for a drawing to color beside every puzzle, and `--cover banner --motif hearts --colors rose` for a cover that shows a real puzzle. `node src/cli.ts` lists all choices.
   The first build of a book with drawings stops and says what they may cost. Tell the person that amount and wait for their yes before you build with `--image-cost`.

3. Build it. Sixty word searches take roughly 10 minutes and sixty crosswords about 20, so run it in the background. Sudoku, maze, number search and connect-the-dots books take about a minute:

   ```bash
   node src/cli.ts build garden-birds
   ```

4. Read `books/<name>/report.md`. Tell the person whether every check passed, where `interior.pdf` and `cover.pdf` are, and what to declare to KDP about AI.

5. When the person wants to upload the book, run `node src/cli.ts listing <name>` and give them `books/<name>/listing.md`. It holds the description, keywords and other answers for KDP's form. They upload the book themselves.

If the build stops, it says what to change. Fix that and run `build` again: finished steps are kept. To change words or titles by hand, edit `words.json`, `clues.json`, `texts.json` or `plan.json` and build again. Never edit the PDFs.

To change the author of a book, run `node src/cli.ts author "New Name" --book <name>`. It makes the files and the listing again.

To show a finished book in the web app, run `node src/cli.ts publish <name>`. Do this only when the person asks for it. The web app keeps four books, so a fifth removes the oldest one there. Tell the person which book was removed. It needs `book-agent/.env`, which the person fills in. Never read or print that file.
