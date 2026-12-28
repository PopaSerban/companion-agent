import { load } from 'cheerio';
import { HttpError } from '../http/errors.ts';

export type FoundBook = {
  asin: string;
  title: string;
  link: string;
  image: string | null;
  format: string | null;
  /** In US dollars. */
  price: number | null;
  stars: number | null;
  reviews: number;
};
export type SearchPage = { /** As Amazon says it, such as "over 50,000". */ results: string; books: FoundBook[] };
export type BookFacts = {
  /** Place in the Best Sellers list of its store. A low number means many sales. */
  rank: number | null;
  store: 'Books' | 'Kindle Store' | null;
  publisher: string | null;
  published: string | null;
  pages: number | null;
};

const number = (text = '') => {
  const digits = text.replace(/[^\d.]/g, '');
  return digits ? Number(digits) : null;
};
const tidy = (text: string) => text.replace(/[\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Amazon asks for a captcha, or tells us to go away. This looks at the build of the page and never
 * at its text, because a search page repeats the words that a user typed.
 */
export function isBlocked(status: number, html: string): boolean {
  if (status === 429 || status === 503) return true;
  const $ = load(html);
  if ($('[data-component-type="s-search-result"], #productTitle').length > 0) return false;
  const button = $('form button').toArray().some((element) => /^continue shopping$/i.test(tidy($(element).text())));
  return button || $('form[action*="validateCaptcha"]').length > 0 || /^(Robot Check|Sorry! Something went wrong)/.test(tidy($('title').first().text()));
}

/** Reads the books that Amazon itself puts on the page. Ads and repeated books are left out. */
export function readSearch(html: string): SearchPage {
  const $ = load(html);
  const books = new Map<string, FoundBook>();
  const items = $('[data-component-type="s-search-result"]');
  if (items.length === 0 && !/No results for/i.test($('body').text())) {
    const seen = new Error(`Page "${tidy($('title').first().text())}" with ${html.length} characters has no results`);
    throw new HttpError(502, 'amazon_unreadable', 'We could not read the page of Amazon. Your credits are back.', { cause: seen });
  }

  for (const element of items) {
    const item = $(element);
    const asin = item.attr('data-asin') ?? '';
    const isAd = item.hasClass('AdHolder') || item.find('[class*="sponsored-label"]').length > 0;
    if (isAd || books.has(asin) || !/^[A-Z0-9]{10}$/.test(asin)) continue;

    const price = item.find('.a-price .a-offscreen').first().text().trim();
    books.set(asin, {
      asin,
      title: tidy(item.find('h2').last().text()),
      link: `https://www.amazon.com/dp/${asin}`,
      image: item.find('img.s-image').attr('src') ?? null,
      format: tidy(item.find('a.a-text-bold').first().text()) || null,
      price: price.startsWith('$') ? number(price) : null,
      stars: number(item.find('[aria-label*="out of 5 stars"]').attr('aria-label')?.split(' out')[0]),
      reviews: number(item.find('[aria-label$=" ratings"], [aria-label$=" rating"]').attr('aria-label')) ?? 0,
    });
  }
  const results = /(?:of )?((?:over )?[\d,]+) results?/.exec(tidy($('[data-component-type="s-result-info-bar"]').text()))?.[1];
  return { results: results ?? String(books.size), books: [...books.values()] };
}

/** Reads the product details of one book. What Amazon does not show is null. */
export function readBook(html: string): BookFacts {
  const $ = load(html);
  $('script, style').remove();
  const details = $('#detailBulletsWrapper_feature_div, #detailBullets_feature_div, #prodDetails, #productDetailsTable');
  const text = tidy(details.text());
  const rank = /#([\d,]+) in (Books|Kindle Store)\b/.exec(text);
  const field = (name: string) => {
    const line = details.find('li, tr').toArray().map((row) => tidy($(row).text())).find((row) => row.startsWith(name));
    return line?.slice(name.length).replace(/^[\s:]+/, '') || null;
  };
  return {
    rank: number(rank?.[1]),
    store: (rank?.[2] as BookFacts['store']) ?? null,
    publisher: field('Publisher'),
    published: field('Publication date'),
    pages: number(field('Print length')?.split(' ')[0]),
  };
}
