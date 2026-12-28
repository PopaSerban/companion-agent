import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const FONT_PACKAGE = '@expo-google-fonts/atkinson-hyperlegible';
const require = createRequire(import.meta.url);
const read = (file: string): Promise<Uint8Array> => readFile(require.resolve(`${FONT_PACKAGE}/${file}`));

export const readRegularFont = () => read('400Regular/AtkinsonHyperlegible_400Regular.ttf');
export const readBoldFont = () => read('700Bold/AtkinsonHyperlegible_700Bold.ttf');
