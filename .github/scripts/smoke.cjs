const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function checkScenery(page) {
  const original = page.viewportSize();
  async function measure(width, height, panoramic) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(wide => {
      const img = document.querySelector('#scenery');
      return img.complete && img.naturalHeight && (img.naturalWidth / img.naturalHeight > 2) === wide;
    }, panoramic);
    return page.evaluate(() => {
      const scene = document.querySelector('#scene');
      const img = document.querySelector('#scenery');
      const art = img.getBoundingClientRect();
      const hero = document.querySelector('#hero').getBoundingClientRect();
      return {
        aspect: art.width / art.height,
        sourceAspect: img.naturalWidth / img.naturalHeight,
        visible: scene.clientWidth / art.width,
        feet: (hero.bottom - art.top) / art.height,
        onScreen: hero.left >= 0 && hero.right <= innerWidth && hero.top >= art.top && hero.bottom <= art.bottom
      };
    });
  }
  const tablet = await measure(768, 1024, false);
  const desktop = await measure(1560, 900, true);
  const wide = await measure(1960, 900, true);
  for (const view of [tablet, desktop, wide]) {
    assert(Math.abs(view.aspect - view.sourceAspect) < .01, 'The painting keeps its proportions');
    assert(view.onScreen, 'Simona stays in the scene');
    assert(Math.abs(view.feet - tablet.feet) < .005, 'Simona stays on the same ground');
  }
  assert(wide.visible > desktop.visible, 'Widening the window reveals more of the painting');
  await page.setViewportSize(original);
}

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
    await checkScenery(page);
    const operations = [];
    for (let example = 0; example < 2; example++) {
      const problem = (await question.textContent()).match(/^(\d+) ([×÷]) (\d+) = \?$/);
      assert(problem, 'The game displays an arithmetic problem');
      const [, left, operator, right] = problem;
      const a = Number(left);
      const b = Number(right);
      const result = operator === '×' ? a * b : a / b;
      const choices = await answers.locator('span').allTextContents();
      const answer = choices.indexOf(String(result));
      assert(answer >= 0, 'The game offers a correct answer');
      if (operator === '÷') {
        assert(choices.every(choice => /^[2-9]$/.test(choice)), 'Division answers are within the table from 2 to 9');
      }
      operations.push(operator);
      await answers.nth(answer).click();
    }
    assert.deepEqual(operations.sort(), ['×', '÷']);
    await page.locator('#settingsOpen').click();
    assert(await page.getByRole('dialog').isVisible());
    assert.deepEqual(errors, []);
    console.log('The game alternates multiplication and division, accepts both answers, and opens its settings.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
