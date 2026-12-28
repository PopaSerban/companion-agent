// The browser bundle contains the font files themselves.
import regular from '@expo-google-fonts/atkinson-hyperlegible/400Regular/AtkinsonHyperlegible_400Regular.ttf';
import bold from '@expo-google-fonts/atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf';

export const readRegularFont = async (): Promise<Uint8Array> => regular;
export const readBoldFont = async (): Promise<Uint8Array> => bold;
