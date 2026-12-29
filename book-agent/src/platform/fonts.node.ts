import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import type { DisplayFont } from '../style.ts';

const require = createRequire(import.meta.url);
const read = (file: string): Promise<Uint8Array> => readFile(require.resolve(`@expo-google-fonts/${file}`));

const DISPLAY_FONT_FILES: Record<DisplayFont, string> = {
  bangers: 'bangers/400Regular/Bangers_400Regular.ttf',
  'bebas-neue': 'bebas-neue/400Regular/BebasNeue_400Regular.ttf',
  'berkshire-swash': 'berkshire-swash/400Regular/BerkshireSwash_400Regular.ttf',
  fredoka: 'fredoka/700Bold/Fredoka_700Bold.ttf',
  'lilita-one': 'lilita-one/400Regular/LilitaOne_400Regular.ttf',
  'patrick-hand': 'patrick-hand/400Regular/PatrickHand_400Regular.ttf',
  playfair: 'playfair-display/700Bold/PlayfairDisplay_700Bold.ttf',
};

export const readRegularFont = () => read('atkinson-hyperlegible/400Regular/AtkinsonHyperlegible_400Regular.ttf');
export const readBoldFont = () => read('atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf');
export const readDisplayFont = (name: DisplayFont) => read(DISPLAY_FONT_FILES[name]);
