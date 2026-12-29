import { z } from 'zod';

// Everything in a form is text.

/** An empty field counts as missing. */
export const optionalText = (longest: number) =>
  z.string().trim().max(longest).optional().transform((text) => text || undefined);

/** Boolean("false") would be true. */
export const onOrOff = (standard: 'true' | 'false') =>
  z.enum(['true', 'false']).default(standard).transform((value) => value === 'true');
