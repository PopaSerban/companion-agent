// The browser bundle contains the font files themselves.
import regular from '@expo-google-fonts/atkinson-hyperlegible/400Regular/AtkinsonHyperlegible_400Regular.ttf';
import bold from '@expo-google-fonts/atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf';
import bangers from '@expo-google-fonts/bangers/400Regular/Bangers_400Regular.ttf';
import bebasNeue from '@expo-google-fonts/bebas-neue/400Regular/BebasNeue_400Regular.ttf';
import berkshireSwash from '@expo-google-fonts/berkshire-swash/400Regular/BerkshireSwash_400Regular.ttf';
import fredoka from '@expo-google-fonts/fredoka/700Bold/Fredoka_700Bold.ttf';
import lilitaOne from '@expo-google-fonts/lilita-one/400Regular/LilitaOne_400Regular.ttf';
import patrickHand from '@expo-google-fonts/patrick-hand/400Regular/PatrickHand_400Regular.ttf';
import playfair from '@expo-google-fonts/playfair-display/700Bold/PlayfairDisplay_700Bold.ttf';
import type { DisplayFont } from '../style.ts';

const DISPLAY_FONTS: Record<DisplayFont, Uint8Array> = {
  bangers, 'bebas-neue': bebasNeue, 'berkshire-swash': berkshireSwash, fredoka, 'lilita-one': lilitaOne, 'patrick-hand': patrickHand, playfair,
};

export const readRegularFont = async (): Promise<Uint8Array> => regular;
export const readBoldFont = async (): Promise<Uint8Array> => bold;
export const readDisplayFont = async (name: DisplayFont): Promise<Uint8Array> => DISPLAY_FONTS[name];
