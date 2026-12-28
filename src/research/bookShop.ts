import { setTimeout as sleep } from 'node:timers/promises';
import { HttpError } from '../http/errors.ts';
import { isBlocked, readBook, readSearch, type BookFacts, type SearchPage } from './amazonPages.ts';
import type { OpenPage } from './browser.ts';

/** Where the research gets its numbers. A paid data service could take this place. */
export interface BookShop {
  /** Throws while the shop does not answer, so nobody starts work that must fail. */
  mustBeOpen(): void;
  search(keyword: string, signal: AbortSignal): Promise<SearchPage>;
  book(asin: string, signal: AbortSignal): Promise<BookFacts>;
}

const HOUR_MS = 60 * 60 * 1000;
const KEEP_MS = 24 * HOUR_MS;
const MOST_KEPT = 2_000;
const DEFAULTS = { betweenPagesMs: 4_000, restMs: HOUR_MS };

/**
 * Reads public pages of Amazon, one at a time and slowly, and remembers them for a day.
 * When Amazon blocks us, it stops for an hour. It never tries to get around a block.
 */
export class AmazonShop implements BookShop {
  private readonly open: OpenPage;
  private readonly options: typeof DEFAULTS;
  private readonly known = new Map<string, { value: unknown; until: number }>();
  private line: Promise<unknown> = Promise.resolve();
  private nextPageAt = 0;
  private restUntil = 0;

  constructor(open: OpenPage, options: Partial<typeof DEFAULTS> = {}) {
    this.open = open;
    this.options = { ...DEFAULTS, ...options };
  }

  search(keyword: string, signal: AbortSignal): Promise<SearchPage> {
    const words = keyword.trim().toLowerCase().replace(/\s+/g, ' ');
    return this.read(`https://www.amazon.com/s?${new URLSearchParams({ k: words, i: 'stripbooks' })}`, readSearch, signal);
  }

  book(asin: string, signal: AbortSignal): Promise<BookFacts> {
    return this.read(`https://www.amazon.com/dp/${encodeURIComponent(asin)}`, readBook, signal);
  }

  mustBeOpen(): void {
    const minutes = Math.ceil((this.restUntil - Date.now()) / 60_000);
    if (minutes > 0) {
      throw new HttpError(503, 'amazon_blocked', `Amazon does not want more questions right now. Try again in ${minutes} minutes. Your credits are back.`);
    }
  }

  /** Everybody waits in one line, so many users do not mean many pages at once. */
  private read<T>(url: string, parse: (html: string) => T, signal: AbortSignal): Promise<T> {
    const turn = this.line.then(() => this.take(url, parse, signal));
    this.line = turn.catch(() => {});
    return turn;
  }

  private async take<T>(url: string, parse: (html: string) => T, signal: AbortSignal): Promise<T> {
    signal.throwIfAborted();
    const known = this.known.get(url);
    if (known && known.until > Date.now()) return known.value as T;
    this.mustBeOpen();

    await sleep(Math.max(0, this.nextPageAt - Date.now()), undefined, { signal });
    const { status, html } = await this.open(url, signal).finally(() => {
      this.nextPageAt = Date.now() + this.options.betweenPagesMs;
    });
    if (isBlocked(status, html)) this.restUntil = Date.now() + this.options.restMs;
    this.mustBeOpen();
    if (status !== 200) throw new HttpError(502, 'amazon_unavailable', 'Amazon did not answer. Your credits are back.');

    const value = parse(html);
    this.remember(url, value);
    return value;
  }

  private remember(url: string, value: unknown) {
    this.known.delete(url);
    this.known.set(url, { value, until: Date.now() + KEEP_MS });
    // A Map keeps its order, so the first one is the oldest.
    if (this.known.size > MOST_KEPT) this.known.delete(this.known.keys().next().value!);
  }
}
