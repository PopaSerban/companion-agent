import puppeteer from 'puppeteer';

export type Page = { status: number; html: string };
export type OpenPage = (url: string, signal: AbortSignal) => Promise<Page>;

const LONGEST_WAIT_MS = 30_000;

/**
 * Opens one page in a fresh browser, as itself and without any disguise. Scripts and pictures are
 * off: the numbers are already in the page, and Amazon has less to send.
 */
export const openWithPuppeteer: OpenPage = async (url, signal) => {
  const browser = await puppeteer.launch({ headless: true });
  const close = () => void browser.close().catch(() => {});
  signal.addEventListener('abort', close, { once: true });
  try {
    signal.throwIfAborted();
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on('request', (request) => void (request.resourceType() === 'document' ? request.continue() : request.abort()).catch(() => {}));
    // Without this, Amazon shows prices in the money of the country where the server stands.
    await page.setCookie({ name: 'i18n-prefs', value: 'USD', domain: '.amazon.com' });

    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: LONGEST_WAIT_MS });
    return { status: response?.status() ?? 0, html: await page.content() };
  } finally {
    signal.removeEventListener('abort', close);
    await browser.close().catch(() => {});
  }
};
