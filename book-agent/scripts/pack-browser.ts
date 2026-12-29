/**
 * Packs the puzzle and PDF code for the web app: one JavaScript file with everything inside, and its types.
 * What a settings form needs and the KDP numbers also get small files of their own, for pages that draw no PDF.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = `${root}dist/book-engine`;
const run = (command: string, args: string[], cwd: string) => execFileSync(command, args, { cwd, stdio: 'inherit' });

const TAKEOVER = 'this.initializeFromPort(self);';

/** pdfjs answers every message of the Web Worker it is loaded in. Those messages belong to the app. */
const keepMessagesForTheApp: Plugin = {
  name: 'keep-messages-for-the-app',
  setup({ onLoad }) {
    onLoad({ filter: /pdf\.worker\.mjs$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      if (source.split(TAKEOVER).length !== 2) throw new Error('pdfjs changed how it starts in a worker. Check pack-browser.ts.');
      return { contents: source.replace(TAKEOVER, ''), loader: 'js' };
    });
  },
};

/** The licenses of what the bundle contains ask for their text to travel with it. */
const BUNDLED_LICENSES = [
  '@cantoo/pdf-lib/LICENSE.md', 'fontkit/LICENSE', 'pdfjs-dist/LICENSE', 'sudoku-core/LICENSE', 'naughty-words/LICENSE',
  'nspell/license', 'dictionary-en/license', 'dictionary-en-gb/license',
  ...['atkinson-hyperlegible', 'bangers', 'bebas-neue', 'berkshire-swash', 'fredoka', 'lilita-one', 'patrick-hand', 'playfair-display']
    .map((font) => `@expo-google-fonts/${font}/LICENSE_FONT`),
];

const { version } = JSON.parse(await readFile(`${root}package.json`, 'utf8')) as { version: string };
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

await build({
  entryPoints: { index: `${root}src/index.ts`, form: `${root}src/form.ts`, kdp: `${root}src/kdp/rules.ts`, 'text-checks': `${root}src/text-checks.ts`, covers: `${root}src/covers.ts` },
  outdir: output,
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  loader: { '.ttf': 'binary', '.aff': 'binary', '.dic': 'binary' },
  // The app has zod already, and its schemas must come from the same copy.
  external: ['zod'],
  plugins: [keepMessagesForTheApp],
  legalComments: 'linked',
});
run('npx', ['tsc', '-p', 'tsconfig.browser.json'], root);

const manifest = {
  name: 'book-engine',
  version,
  private: true,
  type: 'module',
  exports: {
    '.': { types: './types/index.d.ts', default: './index.js' },
    './form': { types: './types/form.d.ts', default: './form.js' },
    './kdp': { types: './types/kdp/rules.d.ts', default: './kdp.js' },
    './covers': { types: './types/covers.d.ts', default: './covers.js' },
    './text-checks': { types: './types/text-checks.d.ts', default: './text-checks.js' },
  },
  dependencies: { zod: '^4.1.12' },
};
await writeFile(`${output}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
const notices = await Promise.all(
  BUNDLED_LICENSES.map(async (file) => `== ${file} ==\n\n${await readFile(`${root}node_modules/${file}`, 'utf8')}`),
);
await writeFile(`${output}/THIRD_PARTY_NOTICES.txt`, notices.join('\n\n'));
run('npm', ['pack', '--pack-destination', '..'], output);
