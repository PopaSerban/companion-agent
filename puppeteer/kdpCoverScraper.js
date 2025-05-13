// Scrapes Amazon KDP for a given niche, returns top 10 books with cover image, title, reviews, stars, and link
// Enhanced Puppeteer scraping with stealth and explicit waits
const puppeteer = require('puppeteer');

/**
 * Scrape Amazon KDP for top books in a niche
 * @param {string} niche
 * @returns {Promise<Array<{title: string, image: string, reviews: number, stars: number, link: string}>>}
 */
async function scrapeKdpTopBooks(niche) {
  console.log(`[KDP SCRAPER] Launching browser for niche: ${niche}`);
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  let url = `https://www.amazon.com/s?k=${encodeURIComponent(niche)}&i=stripbooks`;
  console.log(`[KDP SCRAPER] Navigating to URL: ${url}`);
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
  await page.setUserAgent(userAgent);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  // Add a random delay to look more human
  await new Promise(res => setTimeout(res, 500 + Math.random() * 1000));

  let books = [];
  let botDetected = false;
  let errorPage = false;
  let pageTitle = '';
  let htmlSnippet = '';
  try {
    console.log('[KDP SCRAPER] Waiting for main results container to load...');
    await page.waitForSelector('div.s-main-slot', { timeout: 10000 });
    console.log('[KDP SCRAPER] Main slot loaded. Scraping...');
    books = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('div.s-main-slot div[data-component-type="s-search-result"]'));
      return items.slice(0, 10).map(item => {
        // Title (robust: try multiple selectors)
        let title = '';
        const titleSelectors = [
          'h2 a span',
          'h2 span',
          'h2',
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
        // Image
        let image = '';
        const imgTag = item.querySelector('img');
        if (imgTag && imgTag.src) image = imgTag.src;
        // Reviews count
        let reviews = '';
        const reviewsEl = item.querySelector('span[aria-label$=" ratings"], span[aria-label$=" rating"]');
        if (reviewsEl && reviewsEl.getAttribute('aria-label')) {
          reviews = reviewsEl.getAttribute('aria-label').replace(/[^\d]/g, '');
        } else {
          const altReviews = item.querySelector('.a-size-base.s-underline-text');
          if (altReviews && altReviews.innerText) {
            reviews = altReviews.innerText.replace(/[^\d]/g, '');
          }
        }
        let reviewsNum = 0;
        if (typeof reviews === 'string') {
          reviewsNum = parseInt(reviews.replace(/[^\d]/g, ''));
          if (isNaN(reviewsNum)) reviewsNum = 0;
        }
        // Stars
        let stars = 0;
        const starsEl = item.querySelector('[aria-label*="out of 5 stars"]');
        if (starsEl) {
          const match = starsEl.getAttribute('aria-label').match(/([0-9.]+) out of 5 stars/);
          if (match) stars = parseFloat(match[1]);
        }
        return { title, image, reviews: reviewsNum, stars, link };
      });
    });
    pageTitle = await page.title();
    htmlSnippet = await page.content();
  } catch (err) {
    pageTitle = await page.title();
    htmlSnippet = await page.content();
    if (pageTitle && (pageTitle.includes('Sorry! Something went wrong!') || pageTitle.toLowerCase().includes('robot') || htmlSnippet.includes('To discuss automated access to Amazon data'))) {
      botDetected = true;
      errorPage = true;
      console.warn('[KDP SCRAPER] Amazon is blocking automated access (bot detected / CAPTCHA / error page).');
    } else {
      errorPage = true;
      console.warn('[KDP SCRAPER] Unexpected error page or no results.');
    }
  }
  await browser.close();
  return {
    books,
    botDetected,
    errorPage,
    pageTitle,
    htmlSnippet: htmlSnippet ? htmlSnippet.slice(0, 1000) : '',
    attemptedUrl: url
  };
}

module.exports = { scrapeKdpTopBooks };
