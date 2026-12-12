const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function run() {
  const url = new URL(process.env.SIMONA_TEST_URL || 'http://127.0.0.1:4173/');
  const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  const browser = await chromium.launch({ executablePath: process.env.SIMONA_CHROMIUM });
  try {
    const page = await browser.newPage();
    const errors = [];
    await page.route('**/*', route => {
      return new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort();
    });
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      const status = response.status();
      if (status < 400) return;
      if (local && [404, 405, 501].includes(status) && new URL(response.url()).pathname === '/api/progress') return;
      errors.push(status + ' ' + response.url());
    });
    await page.goto(url.href);
    const question = page.locator('#question');
    const answers = page.locator('#answers button');
    await question.waitFor({ state: 'visible' });
    await page.locator('#scenery').evaluate(image => image.decode());
    const [a, b] = (await question.textContent()).match(/\d+/g).map(Number);
    const choices = await answers.locator('span').allTextContents();
    const answer = choices.indexOf(String(a * b));
    assert(answer >= 0, 'The game offers a correct answer');
    await answers.nth(answer).click();
    await page.locator('#settingsOpen').click();
    assert(await page.getByRole('dialog').isVisible());
    assert.deepEqual(errors, []);
    console.log('The game loads, accepts an answer, and opens its settings.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
