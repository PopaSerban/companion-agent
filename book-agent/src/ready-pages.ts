import { z } from 'zod';

/** Pages without a puzzle. A part that is left out takes its default. */
export const readyPagesSchema = z.strictObject({
  /** "This book belongs to", with a line to write on. */
  name: z.boolean().optional(),
  howToPlay: z.boolean().optional(),
  /** The last page of the book. */
  thankYou: z.boolean().optional(),
  /** Printed below "Thank you!" instead of our own words. */
  thankYouText: z.string().trim().min(1).max(500).optional(),
});
export type ReadyPages = z.infer<typeof readyPagesSchema>;

/** KDP lets a book ask for a review, as long as it offers nothing for one. */
export const DEFAULT_READY_PAGES = {
  name: false,
  howToPlay: true,
  thankYou: false,
  thankYouText: 'We hope you had a good time with this book.\n\nIf you did, a short review helps other people find it.',
} as const satisfies Required<ReadyPages>;

export function readyPagesOf({ readyPages }: { readyPages?: ReadyPages | undefined }): Required<ReadyPages> {
  return { ...DEFAULT_READY_PAGES, ...readyPages } as Required<ReadyPages>;
}
