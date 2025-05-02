const puppeteer = require('puppeteer');

/**
 * Launches a headless browser, searches for books on Amazon KDP, and extracts book data.
 * @param {string} query - The search keyword(s) for books.
 * @returns {Promise<Array>} - List of books with title, author, and link.
 */
async function getNicheData(niche) {
  const query = niche; // for backward compatibility with scraping logic
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const searchUrl = `https://www.amazon.com/s?k=${encodeURIComponent(query)}&i=stripbooks`;
  await page.goto(searchUrl, { waitUntil: 'domcontentloaded' });

  // Wait for results to load
  await page.waitForSelector('div.s-main-slot');

  // Extract book data reliably
  const books = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('div.s-main-slot div[data-component-type="s-search-result"]'));
    return items.slice(0, 10).map(item => {
      // Title (robust: try multiple selectors)
      let title = '';
      const titleSelectors = [
        'h2 a span', // main selector
        'h2 span',   // fallback if no <a>
        'h2',        // fallback if just text
      ];
      for (const sel of titleSelectors) {
        const el = item.querySelector(sel);
        if (el && el.innerText) {
          title = el.innerText.trim();
          break;
        }
      }
      // Link (robust: try <a> in h2, or data-asin)
      let link = '';
      const aTag = item.querySelector('h2 a');
      if (aTag && aTag.getAttribute('href')) {
        link = 'https://www.amazon.com' + aTag.getAttribute('href');
      } else if (item.getAttribute('data-asin')) {
        link = 'https://www.amazon.com/dp/' + item.getAttribute('data-asin');
      }
      // Price (try Kindle, Paperback, Hardcover, etc.)
      let price = '';
      const priceSelectors = [
        '.a-price .a-offscreen',
        '.a-row.a-size-base.a-color-base span.a-offscreen',
        '.a-price-whole'
      ];
      for (const sel of priceSelectors) {
        const priceEl = item.querySelector(sel);
        if (priceEl && priceEl.innerText) {
          price = priceEl.innerText.trim();
          break;
        }
      }
      // Reviews count
      let reviews = '';
      const reviewsEl = item.querySelector('span[aria-label$=" ratings"], span[aria-label$=" rating"]');
      if (reviewsEl && reviewsEl.getAttribute('aria-label')) {
        reviews = reviewsEl.getAttribute('aria-label').replace(/[^\d]/g, '');
      } else {
        // Fallback: find review count visually
        const altReviews = item.querySelector('.a-size-base.s-underline-text');
        if (altReviews && altReviews.innerText) {
          reviews = altReviews.innerText.replace(/[^\d]/g, '');
        }
      }
      // Parse price as float, remove $ and commas
      let priceNum = 0;
      if (typeof price === 'string') {
        const priceMatch = price.replace(/[^\d.,]/g, '').replace(',', '.');
        priceNum = parseFloat(priceMatch);
        if (isNaN(priceNum)) priceNum = 0;
      }
      // Parse reviews as int
      let reviewsNum = 0;
      if (typeof reviews === 'string') {
        reviewsNum = parseInt(reviews.replace(/[^\d]/g, ''));
        if (isNaN(reviewsNum)) reviewsNum = 0;
      }
      return { title, price: priceNum, review_count: reviewsNum, link };
    });
  });

  await browser.close();
  return books;
}



module.exports = { getNicheData };
