import { MAX_DESCRIPTION_LENGTH, MAX_KEYWORD_LENGTH, MAX_KEYWORDS, MAX_TITLE_LENGTH } from '../kdp/rules.ts';
import { checkAuthorName, type Check } from '../preflight/check.ts';
import { findBlocked, isBlocked } from '../words/blocked.ts';
import { descriptionHtml, type ListedBook, type Listing } from './listing.ts';

// KDP names these kinds of wording in its metadata, keyword and description rules.
const SALES_CLAIMS = [
  'best', 'bestseller', 'bestselling', 'best seller', 'best selling', '#1', 'number one', 'top rated', 'award winning',
  'free', 'sale', 'discount', 'bargain', 'cheap', 'limited time', 'available now', 'coming soon', 'new release',
];
const KEYWORDS_ONLY = ['new', 'book', 'books', 'kindle', 'kdp', 'amazon', 'prime', 'amazing', 'greatest', 'perfect'];
const HEALTH_CLAIMS = ['dementia', 'alzheimer', "alzheimer's", 'memory loss', 'therapy', 'cure'];

const CONTACT_DETAILS = /https?:|www\.|\b[\w-]+\.(?:com|net|org|io|co)\b|\S+@\S+|\+?\d[\d ().-]{8,}\d/i;
const PRICE = /[$£€]\s?\d|\b\d+(?:\.\d+)?\s?(?:usd|dollars|cents)\b/i;
const REVIEW_REQUEST = /\b(?:leave|write|post)\b.{0,30}\breviews?\b|\brate this book\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const LARGE_PRINT = /\blarge[- ]print\b/i;

/** Checks a listing against KDP's published rules and against the finished book. */
export function checkListing(listing: Listing, { cover, author, facts }: ListedBook): Check[] {
  const titleText = [cover.title, cover.subtitle ?? ''].join(' ').trim();
  const titleLength = cover.title.length + (cover.subtitle?.length ?? 0);
  const description = [listing.opening, ...listing.paragraphs, ...listing.features].join('\n');
  const htmlLength = descriptionHtml(listing).length;
  const everything = [description, ...listing.keywords].join('\n');

  return [
    limit('Title length', titleLength, MAX_TITLE_LENGTH, 'characters in title and subtitle'),
    noneOf('Title wording', phrasesIn(titleText, SALES_CLAIMS), 'Change the title in plan.json and build again.'),
    checkAuthorName(author),
    limit('Description length', htmlLength, MAX_DESCRIPTION_LENGTH, 'characters with HTML'),
    noneOf('Description wording', [
      ...phrasesIn(description, [...SALES_CLAIMS, ...HEALTH_CLAIMS]),
      ...matches(description, [CONTACT_DETAILS, PRICE, REVIEW_REQUEST, EMOJI]),
      ...findBlocked(description),
    ], 'KDP does not allow this. Write it another way.'),
    noneOf('Facts', wrongFacts(everything, titleText, facts), 'Use only numbers and features the book really has.'),
    {
      name: 'Number of keywords',
      passed: listing.keywords.length === MAX_KEYWORDS,
      detail: `${listing.keywords.length} of ${MAX_KEYWORDS}`,
      ...(listing.keywords.length !== MAX_KEYWORDS && { fix: `Give exactly ${MAX_KEYWORDS} keywords.` }),
    },
    noneOf('Keywords', listing.keywords.flatMap((keyword, index) => {
      const problem = keywordProblem(keyword, listing.keywords.slice(0, index), titleText);
      return problem ? [`"${keyword}" ${problem}`] : [];
    }), 'Replace these keywords.'),
  ];
}

function keywordProblem(keyword: string, earlier: readonly string[], titleText: string): string | undefined {
  if (keyword.length > MAX_KEYWORD_LENGTH) return `is longer than ${MAX_KEYWORD_LENGTH} characters`;
  if (!/^[\p{L}\p{N}' -]+$/u.test(keyword)) return 'has more than letters, digits, hyphens and apostrophes';
  const [claim] = phrasesIn(keyword, [...SALES_CLAIMS, ...KEYWORDS_ONLY, ...HEALTH_CLAIMS]);
  if (claim) return `uses "${claim}"`;
  if (isBlocked(keyword)) return 'has an offensive word';
  if (earlier.some((other) => variant(other) === variant(keyword))) return 'repeats another keyword';
  const inTitle = new Set(stems(titleText));
  if (stems(keyword).every((word) => inTitle.has(word))) return 'only repeats the title';
  return undefined;
}

function wrongFacts(text: string, titleText: string, facts: ListedBook['facts']): string[] {
  const known = new Set(numbersIn([titleText, ...Object.values(facts)].join(' ')));
  const unknown = numbersIn(text).filter((number) => !known.has(number));
  return [...new Set(unknown), ...(facts.large_print === 'no' && LARGE_PRINT.test(text) ? ['large print'] : [])];
}

const numbersIn = (text: string) => text.match(/\d+(?:\.\d+)?/g) ?? [];

/** Whole words only, so "carefree" and "stress-free" stay allowed. */
function phrasesIn(text: string, phrases: readonly string[]): string[] {
  const spaced = text.toLowerCase();
  return phrases.filter((phrase) => {
    const pattern = phrase.replaceAll(' ', '[ -]');
    return new RegExp(`(?<![\\p{L}\\p{N}-])${pattern}(?![\\p{L}\\p{N}])`, 'u').test(spaced);
  });
}

function matches(text: string, patterns: readonly RegExp[]): string[] {
  return patterns.flatMap((pattern) => pattern.exec(text)?.[0] ?? []);
}

/** A rough singular is enough to see that "puzzle" and "puzzles" are one word. */
function stems(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.map((word) => (word.length > 3 ? word.replace(/ies$/, 'y').replace(/(?<!s)s$/, '') : word));
}

const variant = (keyword: string) => stems(keyword).join('');

function limit(name: string, actual: number, max: number, unit: string): Check {
  const passed = actual <= max;
  return { name, passed, detail: `${actual} ${unit}; the limit is ${max}`, ...(!passed && { fix: 'Shorten it.' }) };
}

function noneOf(name: string, found: readonly string[], fix: string): Check {
  if (found.length === 0) return { name, passed: true, detail: 'nothing to change' };
  return { name, passed: false, detail: `found ${found.join(', ')}`, fix };
}
