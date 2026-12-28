import { z } from 'zod';

// Everything in a form is text.

/** An empty field counts as missing. */
export const optionalText = (longest: number) =>
  z.string().trim().max(longest).optional().transform((text) => text || undefined);

/** Boolean("false") would be true. */
export const onOrOff = (standard: 'true' | 'false') =>
  z.enum(['true', 'false']).default(standard).transform((value) => value === 'true');

function toList(text: unknown): unknown {
  if (typeof text !== 'string') return text ?? [];
  if (!text.trim().startsWith('[')) return text.split(',');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Either '["a cat","a tree"]' or "a cat, a tree". */
export const wordList = z
  .preprocess(toList, z.array(z.string().trim().max(200)).max(20))
  .transform((words) => words.filter(Boolean));
