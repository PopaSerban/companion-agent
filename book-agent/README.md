# Book agent

Builds print-ready books for Amazon KDP from the command line. It makes word search, crossword, sudoku, maze, cryptogram, connect-the-dots, number search, word scramble, missing vowels, hangman and coloring books.

## Requirements

- Node 22.18 or newer
- [Claude Code](https://code.claude.com), signed in. It writes the words, so no API key is needed.

## Use

```bash
npm ci
node src/cli.ts author "Your Name"   # once, for all new books
node src/cli.ts new garden-birds --theme "garden birds"
node src/cli.ts build garden-birds
```

For another kind of puzzle, add `--kind crossword`, `--kind sudoku`, `--kind maze`, `--kind cryptogram`, `--kind connect-dots`, `--kind number-search`, `--kind word-scramble`, `--kind missing-vowels` or `--kind hangman`. Run `node src/cli.ts` to see every option.

To put another name on one book, add `--author "Pen Name"` to `new`. To change a book you already have, run `node src/cli.ts author "Pen Name" --book garden-birds`. It makes the files again and keeps the words, the drawings and the puzzles. A book with a placeholder such as "Sample Author" fails its KDP checks.

**Shorter books.** `--per-page 2` or `--per-page 4` puts more sudokus or mazes on a page. Eighty sudokus take 102 pages one by one, and 42 pages four by four. Each page adds to the printing cost.

**Shapes.** `--shape heart` puts the letters of a word search in a heart. Circle, star, tree and diamond work too. A shape has less room than a square, so it starts with 20 letters per side and 12 words. A small heart of 13 by 13 letters holds up to 10 words. The agent says so when the words would not fit.

**Spelling.** The title, subtitle and back cover text are checked against American and British dictionaries, and the build mentions words it does not know. If a word is right, such as a name, add it to `"knownWords": ["…"]` in `book.json`. Text in another language is not checked. The report also mentions names of well-known characters and brands in the word lists. Both are only hints and never stop a book.

**Style.** `--font` picks the font of the title and headings: atkinson, bangers, bebas-neue, berkshire-swash, fredoka, lilita-one, patrick-hand or playfair. All may be used in books that are sold. A heading with a letter that its font lacks is printed in Atkinson. `--heading` and `--word-size` set the largest sizes, `--weight regular` prints lighter grids, `--letters large` fills more of each cell, and `--no-outline` leaves out the line around a grid. `--solutions 1` prints each solution on its own page, which makes the book longer and costs more to print. A word search then has its word list again, and gray bands behind the words. The choices are saved as `style` in `book.json`. Without one, books look as they always did.

**Ready pages.** `--name-page` adds a page with "This book belongs to", and `--thank-you` adds a last page that thanks the reader and asks for a review. `--no-how-to` leaves out the how-to page. To print other words, set `thankYouText` below `readyPages` in `book.json`. KDP does not allow a book to offer anything for a review.

**Drawings beside the puzzles.** `--facing-drawings --detail medium` puts a drawing to color on the right of every page of puzzles, for up to 100 drawings in a book. Claude writes a scene from the title and words of each puzzle. The drawings run to the cut edge, so set the KDP form to "bleed", as `listing.md` says. `--no-bleed` keeps them inside the margins. `--look storybook`, `cute`, `natural` or `ornamental` gives all drawings one look: the first good drawing is sent along as the example for the others. The drawings are ordered and paid for like those of a [coloring book](#coloring-books). A puzzle is on the back of each drawing, so heavy markers can show through.

**Covers.** `--cover banner`, `card` or `frame` makes a cover with a pattern, the title, the first puzzle with some words marked, badges with the numbers of the book, and two of its pages on the back. `--motif` and `--colors` change the pattern and the colors. A book without a letter grid shows one of its pages in place of the puzzle. A heart or a diamond leaves the lower corners free, so the first two badges go there and the puzzle gets larger. The back shows up to three. Without `--cover` a book has the plain cover.

**Cryptograms.** `--kind cryptogram` hides one short text per puzzle. Claude writes new texts, because a wrong or protected quote in a sold book is a real problem. Code turns down quotation marks, digits and repeats, and a second call flags anything that resembles a known quote. Read `texts.json` yourself before you publish.

**Connect the dots.** `--kind connect-dots` hides a different animal on each page. There are 69 animals for easy books, 80 for medium and 84 for hard ones, so two books of the same difficulty share most of them. You cannot choose the animals, and the theme only sets the tone of the cover. Pick one that names no group, such as "friendly animals" and not "farm animals".

**Number search.** `--kind number-search` is a word search with digits. The agent makes the numbers up, so the theme only sets the tone of the cover.

**Word scramble and missing vowels.** `--kind word-scramble` mixes the letters of each word, and `--kind missing-vowels` takes A, E, I, O and U out. Claude writes a themed list for each puzzle. Two words of one puzzle never share a solution, such as "listen" and "silent". A word that is not in the list may still fit, and the title of the puzzle settles which one is meant.

**Hangman.** `--kind hangman` is a game for two: one player looks the word up at the back and the other one guesses. `--words` sets how many words are on a page: 1, 2 or 4.

**Levels.** `--level smart` or `expert` sets the models behind the word lists of word searches, scrambles, missing vowels and hangman. Expert is the default. At every level code checks the words, two readers review them, rejected words go back to the writer with the reason, and a final editor reads the whole book. Each level has a spending limit, counted at API prices. A build that reaches it keeps the finished puzzles, and `--max-cost` raises it.

**Large print.** `--large-print` refuses a book whose puzzle text would be under 16 pt, and says what to change. Without it the agent still finds out by itself whether a book may be called large print.

Each book is a folder in `books/`:

| File | Content |
|---|---|
| `book.json` | The settings from `new` |
| `plan.json` | Title, subtitle, back cover text and, for books made from words, puzzle themes |
| `words.json` | The words of each finished word search, word scramble, missing vowels or hangman page |
| `edits.json` | What the final editor changed in those words |
| `texts.json` | The hidden text and hint of each finished cryptogram |
| `clues.json` | The answers and clues of each finished crossword, with a few spare ones |
| `interior.pdf`, `cover.pdf` | The files to upload to KDP |
| `report.md`, `checks.json` | The KDP checks, for people and for programs |
| `listing.json`, `listing.md` | The Amazon description and keywords, and everything to type into the KDP form |
| `calls.jsonl` | Model, tokens and cost of each call |

Building again skips finished steps. Edit `plan.json`, `words.json` or `clues.json` to change the text, or delete one to have it written again. If you delete `plan.json`, delete `words.json` or `clues.json` too. New words are read by the final editor again.

## Write the KDP listing

```bash
node src/cli.ts listing garden-birds
```

`listing.md` then holds the answers for KDP's form in its own order: description, seven keywords, category ideas, print options and the AI answers. Code checks the text against KDP's published rules and against the book, so a wrong puzzle count is found. To change something, edit `listing.json` and run the command again. It checks your text and asks Claude nothing.

The wording rules follow [kdp-listing-check](https://github.com/mfahryf/kdp-listing-check), written again in TypeScript. We added the comparison with the finished book.

## Show a book in the web app

Copy `.env.example` to `.env`, fill it in, then run:

```bash
node src/cli.ts publish garden-birds
```

This uploads the files, the check results and a preview of every page. Publishing again replaces the files of the same book.

Four books stay online, to save storage. A fifth one removes the oldest from the web app, but only if its original is still in `books/`.

## Structure

| Folder | Job |
|---|---|
| `src/kdp` | KDP's print rules. No other file holds these numbers |
| `src/words` | Planning, writing and checking words |
| `src/puzzles` | Puzzle engines |
| `src/pdf` | Drawing the interior and the cover |
| `src/preflight` | Reading the finished files back and checking them |
| `src/listing` | Writing and checking the Amazon listing |
| `src/run` | The book folder and the report |
| `src/library` | Uploading finished books |
| `src/platform` | The few parts that differ between Node and the browser |
| `prompts`, `skills` | What the models are told |

## Use in the web app

`src/index.ts` lists what the web app may use. It runs the same code as the command line, so both make the same pages and the same checks. Pack it with:

```bash
npm run pack-browser
```

Spelling and known names have an entry of their own, `book-engine/text-checks`, because the dictionaries take 1.5 MB.

A browser cannot clean drawings, so `makeInterior` takes finished ones for a book with `facingDrawings`. `makePreview` works without them and leaves their pages empty.

`book-engine/covers` has the cover templates without any PDF code. `layOutCover` returns a list of marks, which the screen and the PDF file both draw. We looked at three cover generators on GitHub. They paste finished pictures into KDP's size, so the layouts are our own, on the list of marks that the web app's cover designer already had.

Commit `dist/book-engine-<version>.tgz` to the web app and raise the version in `package.json` with every change. Run it in a Web Worker, because drawing a book takes a few seconds.

## Coloring books

```bash
node src/cli.ts new farm --kind coloring --theme "farm animals" --audience kids --drawings 30 --detail simple
node src/cli.ts build farm                 # plans the book, then says what the drawings may cost
node src/cli.ts build farm --image-cost 6.00 # orders them from fal.ai, up to this total for the book
```

- **Nothing is paid without `--image-cost`.** Every order is written to `image-orders.json` before it is sent, and counts against the limit even if it fails. The costs are upper estimates, not the invoice.
- **A crash does not cost twice.** The next build collects what was already ordered. Only an order that fal.ai never confirmed is sent again, and both then count against the limit.
- **Your own drawings** work too: save them as `drawings/01.png`, `drawings/02.png` and so on in the book's folder.
- **To replace a drawing**, delete its file and build again.
- **Two image models.** GPT Image draws simple pages, Nano Banana draws the more detailed ones. They did best in a comparison of four models on ten scenes.
- **Cleaning.** Every drawing becomes pure black on white, loses its dirt and uneven margins, gets a thin frame if its scene ends in a straight cut, and is enlarged to 600 dots per inch. The build reports drawings with cut edges, shading or large black areas.

[kdp-coloring-book-maker](https://github.com/stickmancolorstudio/kdp-coloring-book-maker) gave the page order: one drawing per sheet with an empty back.

## Where the puzzles come from

- **Word searches** come from our own engine, which proves that every word is in the grid exactly once. For a shape, one outline decides where letters may go and is also the printed border, so no letter can cross it. The idea of a mask comes from [word-search-generator](https://github.com/joshbduncan/word-search-generator).
- **Number searches** use the word search engine with digits. A separate check reads every row, column and diagonal of the finished grid. We compared [Number-Search-Puzzle-Generator](https://github.com/SKR-35/Number-Search-Puzzle-Generator), which proves the same in Python.
- **Word scrambles, missing vowels and hangman** come from our own small engines, each with a check that compares the printed letters with the answers. [word-scrambler](https://github.com/bebinhio/word-scrambler) prints scrambles through a browser and checks nothing. We found no open-source project that prints the other two.
- **Cryptograms** come from our own engine. Every letter gets another one from a shuffled circle, so none stands for itself. A separate check reads the printed puzzle back against its solution. Open-source projects we compared, such as [cryptograms](https://github.com/crystalreef22/cryptograms), take their texts from quote websites or shift the alphabet, which one solved letter gives away.
- **Connect-the-dots pictures** are traced from [Fluent Emoji](https://github.com/microsoft/fluentui-emoji), whose MIT License allows them in products that are sold. The license is printed in the book. `scripts/trace-pictures.ts` traces them once into `pictures.json`. Our own code places the dots and the numbers, and a separate check measures the result: no number touches a line, a dot or another number, and the finished lines look like the animal. We compared [Connect-The-Dots-Generator](https://github.com/cuSTEMized/Connect-The-Dots-Generator), where a person moves the numbers by hand, and [dot-to-dot](https://github.com/ostenbom/dot-to-dot), which makes huge puzzles from photos.
- **Crosswords** come from our own engine. It makes 30 layouts, or up to 600 when the words are hard to join, and keeps the one with the most crossings, with the scoring idea of [Crossword-Layout-Generator](https://github.com/MichaelWehar/Crossword-Layout-Generator). That package takes no seed and no largest size, and may leave words out. The finished grid is read back to prove that every word connects and has a clue.
- **Word directions** are spread evenly: each word first tries the axis that was used least, an idea from [Lernkicker](https://github.com/dapplo/Lernkicker), and the most even of up to 40 layouts is kept. Titles are broken into lines of about the same length, as [react-wrap-balancer](https://github.com/shuding/react-wrap-balancer) does. Both need `"layoutVersion": 2` in `book.json`, which every new book has. A book without it was made before, and keeps its puzzles and pages when it is built again.
- **Sudokus** come from [sudoku-core](https://github.com/komeilmehranfar/sudoku-core). It rates a puzzle by the techniques a person needs, and a seed always gives the same puzzle. The tests prove the single solution with a separate solver.
- **Mazes** use the recursive backtracker, as [mazes101](https://github.com/nmanumr/mazes101) does. That package takes no seed, so a book could not be rebuilt with it.

**Spelling** uses [nspell](https://github.com/wooorm/nspell) with the [Hunspell dictionaries](https://github.com/wooorm/dictionaries) of American and British English. It is small and runs in a browser too. We compared typo-js, which does the same with one dictionary, and cspell, which is made for source code and has far more parts.

## Development

```bash
npm run typecheck
npm test
npm run install-skill
node scripts/compare-levels.ts "garden birds"   # the same 10 puzzles at every level, for a blind comparison
```

`install-skill` installs the two writing skills, `puzzle-words` and `puzzle-clues`, for every project on your computer. Run `git config core.hooksPath .githooks` once per clone.

Database tables live in `../supabase/migrations`. Their access rules are tested against a local Postgres in `test/migration.test.ts`.
