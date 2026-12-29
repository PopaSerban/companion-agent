/** The rules and the words of a Hunspell dictionary. */
export type Dictionary = { aff: Uint8Array; dic: Uint8Array };

/** Loaded on first use, because most commands check no spelling. */
export async function readDictionaries(): Promise<Dictionary[]> {
  const [american, british] = await Promise.all([import('dictionary-en'), import('dictionary-en-gb')]);
  return [american.default, british.default];
}
