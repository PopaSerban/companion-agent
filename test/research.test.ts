import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBlocked, readBook, readSearch } from '../src/research/amazonPages.ts';
import { AmazonShop } from '../src/research/bookShop.ts';
import { summarize, type NicheBook } from '../src/research/nicheReport.ts';
import { suggestNiche } from '../src/research/research.ts';
import { FakeShop, FakeText } from './support.ts';

const { signal } = new AbortController();

const item = (asin: string, extra = '', content = '') => `
  <div data-component-type="s-search-result" data-asin="${asin}" class="${extra}">
    <h2><span>Mazes &amp; more</span></h2><img class="s-image" src="https://m.example.com/1.jpg">
    <a class="a-text-bold">Paperback</a>${content}
  </div>`;
const searchPage = `<div data-component-type="s-result-info-bar">1-24 of over 50,000 results for "mazes"</div>
  ${item('B000000001', 'AdHolder')}
  ${item('B000000002', '', `<span class="a-price"><span class="a-offscreen">$8.99</span></span>
    <a aria-label="4.8 out of 5 stars, rating details"></a><a aria-label="2,018 ratings"></a>`)}
  ${item('B000000002')} ${item('B000000003', '', '<span class="a-price"><span class="a-offscreen">RON 30.05</span></span>')}`;
const bookPage = `<div id="detailBullets_feature_div"><ul>
  <li>Publisher \u200f : \u200e Independently published</li><li>Publication date : August 7, 2020</li><li>Print length : 109 pages</li>
  <li>Best Sellers Rank: #11,640 in Books (See Top 100 in Books) <ul><li>#1 in Children's Maze Books</li></ul></li></ul></div>`;

test('a search page gives each real result once, without the ads', () => {
  const { results, books } = readSearch(searchPage);
  assert.equal(results, 'over 50,000');
  assert.deepEqual(books.map(({ asin, price, stars, reviews }) => [asin, price, stars, reviews]), [
    ['B000000002', 8.99, 4.8, 2018],
    ['B000000003', null, null, 0],
  ]);
  assert.throws(() => readSearch('<p>something new</p>'), { code: 'amazon_unreadable' });
});

test('a book page gives the sales rank and the details', () => {
  assert.deepEqual(readBook(bookPage), {
    rank: 11640, store: 'Books', publisher: 'Independently published', published: 'August 7, 2020', pages: 109,
  });
  assert.equal(readBook('<p>no details</p>').rank, null);
});

test('pages are opened one at a time, with a pause, and only once a day', async () => {
  const opened: number[] = [];
  let open = 0;
  const shop = new AmazonShop(async () => {
    assert.equal(++open, 1);
    opened.push(Date.now());
    await new Promise((done) => setTimeout(done, 5));
    open--;
    return { status: 200, html: searchPage };
  }, { betweenPagesMs: 40 });
  await Promise.all([shop.search('mazes', signal), shop.search(' Mazes ', signal), shop.search('sudoku', signal)]);
  assert.equal(opened.length, 2);
  assert.ok(opened[1]! - opened[0]! >= 40);
});

test('after a captcha, nothing is opened for an hour', async () => {
  let opened = 0;
  const shop = new AmazonShop(async () => {
    opened++;
    return { status: 200, html: '<form action="/errors/validateCaptcha">' };
  }, { betweenPagesMs: 0 });
  await assert.rejects(shop.search('mazes', signal), { code: 'amazon_blocked' });
  await assert.rejects(shop.book('B000000002', signal), /60 minutes\. Your credits are back/);
  // The text model costs money, so it is not even asked.
  const text = new FakeText({ ideas: ['mazes'] });
  await assert.rejects(suggestNiche(text, shop, { interests: '' }, signal), { code: 'amazon_blocked' });
  assert.equal(text.inputs.length, 0);
  assert.equal(opened, 1);
});

test('words that a user typed never look like a block', () => {
  const typed = 'validateCaptcha api-services-support@amazon Robot Check continue shopping';
  assert.equal(isBlocked(200, `<title>Amazon.com : ${typed}</title><input value="${typed}">${searchPage}`), false);
  assert.equal(isBlocked(200, `<title>Amazon.com : ${typed}</title><p>No results for ${typed}</p>`), false);
  assert.equal(isBlocked(200, '<title>Robot Check</title>'), true);
  assert.equal(isBlocked(200, '<form><button>Continue shopping</button></form>'), true);
  assert.equal(isBlocked(503, ''), true);
});

test('the verdict needs books that sell with few reviews', () => {
  const book = (rank: number | null, reviews: number) => ({ rank, reviews, store: 'Books', price: 8 }) as NicheBook;
  const verdict = (...books: NicheBook[]) => summarize('mazes', '100', books).verdict;
  const easy = [book(9000, 20), book(90_000, 50), book(200_000, 99)];
  const hard = [book(900, 2000), book(800, 900), book(700, 300), book(600, 4000)];
  assert.equal(verdict(...easy, book(400_000, 5), book(1, 300)), 'go');
  assert.equal(verdict(...easy, ...hard), 'watch');
  assert.equal(verdict(...hard, book(500_000, 3)), 'skip');
  assert.equal(verdict(book(null, 5), book(null, 5), ...easy), 'unclear');
});

test('a suggestion reads the books of two ideas only and explains the better one', async () => {
  const shop = new FakeShop({ 'easy mazes': 40, 'hard mazes': 5000, 'cat mazes': 60 });
  const text = new FakeText({ ideas: ['hard mazes', 'easy mazes', 'cat mazes'] }, { reasoning: 'Few reviews.' });
  const { niche, reasoning, report, alsoLookedAt } = await suggestNiche(text, shop, { interests: 'mazes' }, signal);
  assert.deepEqual([niche, reasoning, report.verdict, report.books.length], ['easy mazes', 'Few reviews.', 'go', 10]);
  assert.deepEqual(alsoLookedAt.map((other) => [other.niche, other.medianReviews]), [['cat mazes', 60], ['hard mazes', 5000]]);
  assert.equal(shop.booksRead.filter((asin) => asin.startsWith('hard')).length, 0);
});

test('a suggestion goes on without an idea whose page is odd, but not without three', async () => {
  const search = FakeShop.prototype.search;
  const shop = Object.assign(new FakeShop(), {
    search: async (niche: string) => (niche.startsWith('odd') ? readSearch('<title>Odd</title>') : search.call(new FakeShop(), niche)),
  });
  const suggest = (...ideas: string[]) => suggestNiche(new FakeText({ ideas }, { reasoning: 'Good.' }), shop, { interests: '' }, signal);
  assert.equal((await suggest('odd 1', 'mazes', 'odd 2')).niche, 'mazes');
  await assert.rejects(suggest('odd 1', 'mazes', 'odd 2', 'odd 3'), { code: 'amazon_unreadable' });
});
