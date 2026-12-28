import type { BookFacts, FoundBook } from './amazonPages.ts';
import type { BookShop } from './bookShop.ts';

export type Verdict = 'go' | 'watch' | 'skip' | 'unclear';
export type NicheBook = FoundBook & BookFacts;
export type NicheReport = {
  niche: string;
  verdict: Verdict;
  /** How many books Amazon finds, in its own words. */
  results: string;
  /** Books that sell. */
  sellers: number;
  /** Books that sell with few reviews. They show that a new book has a chance. */
  newcomers: number;
  /** Books with so many reviews that a new book can hardly pass them. */
  established: number;
  medianReviews: number;
  averagePrice: number | null;
  books: NicheBook[];
};

const LOOK_AT = 10;
// The limits come from github.com/Buoyairican/kdp-scraper, which uses them on bestseller lists.
const SELLS_BELOW_RANK = { Books: 300_000, 'Kindle Store': 70_000 };
const FEW_REVIEWS = 100;
const MANY_REVIEWS = 300;

const sells = ({ rank, store }: BookFacts) => rank !== null && store !== null && rank <= SELLS_BELOW_RANK[store];

export function median(numbers: number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function judge(books: NicheBook[], newcomers: number, established: number): Verdict {
  const ranked = books.filter(({ rank }) => rank !== null).length;
  if (ranked < 5) return 'unclear';
  if (newcomers >= 3 && established <= 3) return 'go';
  return newcomers >= 1 ? 'watch' : 'skip';
}

export function summarize(niche: string, results: string, books: NicheBook[]): NicheReport {
  const newcomers = books.filter((book) => sells(book) && book.reviews < FEW_REVIEWS).length;
  const established = books.filter(({ reviews }) => reviews >= MANY_REVIEWS).length;
  const prices = books.flatMap(({ price }) => price ?? []);
  const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;
  return {
    niche,
    verdict: judge(books, newcomers, established),
    results,
    sellers: books.filter(sells).length,
    newcomers,
    established,
    medianReviews: median(books.map(({ reviews }) => reviews)),
    averagePrice: prices.length ? Math.round(average * 100) / 100 : null,
    books,
  };
}

/** Looks at the first ten books for a niche and at how well each one sells. */
export async function researchNiche(shop: BookShop, niche: string, signal: AbortSignal): Promise<NicheReport> {
  const { results, books } = await shop.search(niche, signal);
  const detailed: NicheBook[] = [];
  for (const book of books.slice(0, LOOK_AT)) detailed.push({ ...book, ...(await shop.book(book.asin, signal)) });
  return summarize(niche, results, detailed);
}
