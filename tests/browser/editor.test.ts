import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { paragraphs } from '../../lib/contract.ts';
import { currentParagraphs, originalParagraphs } from '../../lib/redline.ts';
import { sampleContract } from '../../lib/sample-contract.ts';

const original = paragraphs(sampleContract);
const payment = 7 - 1; // Title, parties, then clause 5.
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
// The editor has status lines of its own.
const status = (page: Page) => page.locator('header').getByRole('status');

async function ready(page: Page) {
  await expect(status(page)).toHaveText(/^Ready/);
}
async function open(page: Page) {
  await page.goto('/editor');
  await button(page, 'Write a contract').click();
  await ready(page);
}
async function putInEdit(page: Page) {
  await button(page, 'Put in the AI edit').click();
  await expect(status(page)).toHaveText('The AI edit is in clause 5, and saved.');
}
async function save(page: Page, timeout?: number) {
  await button(page, 'Save').click();
  await expect(status(page)).toHaveText('Saved.', { timeout });
}
// What the server holds.
async function saved(page: Page) {
  const response = await page.request.get(`${page.url()}/contract`);
  return new Uint8Array(await response.body());
}

// Where some words are on the page (not on a card beside it), so that the mouse can go there.
async function spot(page: Page, words: string, end: 'start' | 'end') {
  const find = () => page.evaluate(([words, end]) => {
    const walk = document.createTreeWalker(document.querySelector('.canvas-page-mirror') ?? document.createElement('p'), NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const at = node.textContent!.indexOf(words);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + words.length);
      const box = range.getBoundingClientRect();
      if (box.width) return { x: end === 'start' ? box.left + 1 : box.right - 1, y: box.top + 8 }; // An added word's box reaches into the line below.
    }
    return null;
  }, [words, end]);
  await expect.poll(find, `“${words}” is on the page`).not.toBeNull();
  return (await find())!;
}
async function select(page: Page, from: string, to = from) {
  const [a, b] = [await spot(page, from, 'start'), await spot(page, to, 'end')];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}

test('the AI edit shows as a redline and is still there after a save and a reload', async ({ page }) => {
  await open(page);
  await expect(button(page, 'Reject change')).toHaveCount(0);
  await putInEdit(page);
  await expect(button(page, 'Reject change')).not.toHaveCount(0);
  await save(page);
  await page.reload();
  await ready(page);
  await expect(button(page, 'Reject change')).not.toHaveCount(0);

  expect((await currentParagraphs(await saved(page)))[payment]).toContain('within 30 days of receiving it.');
  expect(await originalParagraphs(await saved(page))).toEqual(original);

  // Once is enough: its words are no longer there to find.
  await button(page, 'Put in the AI edit').click();
  await expect(status(page)).toHaveText(/was not made/);
});

test('the original can be rebuilt after all kinds of editing', async ({ page }) => {
  // WebKit on GitHub's computers needs most of a minute. It falls behind while the
  // test types, and a save waits for it to catch up.
  test.setTimeout(180_000);
  await open(page);
  await select(page, 'one year');
  await page.keyboard.type('three years');
  await putInEdit(page);

  // Change a word that the AI added.
  await select(page, 'receiving it');
  await page.keyboard.type('getting it');
  // Delete one letter at a time, split a clause, and make some words bold.
  await select(page, 'plus VAT');
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 8; i++) await page.keyboard.press('Backspace');
  await select(page, 'and within ten');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await select(page, 'public liability');
  await page.keyboard.press('Control+B');
  // Type over words that run from one clause into the next.
  await select(page, 'keep the other’s', 'The law of England');
  await page.keyboard.type('new words');
  await save(page, 90_000);

  const file = await saved(page);
  const now = (await currentParagraphs(file)).join('\n');
  for (const words of ['three years', 'getting it', 'new words']) expect(now).toContain(words);
  for (const words of ['one year.', 'receiving it', 'plus VAT', 'The law of England']) expect(now).not.toContain(words);
  expect(await originalParagraphs(file)).toEqual(original);

  await page.reload();
  await ready(page);
  await save(page);
  expect((await currentParagraphs(await saved(page))).join('\n')).toBe(now);
  expect(await originalParagraphs(await saved(page))).toEqual(original);
});

test('a change can be thrown out but not accepted', async ({ page }) => {
  await open(page);
  await putInEdit(page);
  await expect(button(page, 'Accept change')).toHaveCount(0);
  await expect(button(page, 'Accept all changes')).toHaveCount(0);
  const reject = button(page, 'Reject change');
  await expect(reject).toHaveCount(2); // One card for each pair of words it changed.
  for (let left = 2; left; left--) {
    await reject.first().click();
    await expect(reject).toHaveCount(left - 1);
  }
  await save(page);
  expect(await currentParagraphs(await saved(page))).toEqual(original);
});

test('the browser contacts only this site', async ({ page, baseURL }) => {
  const others: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (/^(https?|wss?):/.test(url) && !url.startsWith(baseURL!)) others.push(url);
  });
  await open(page);
  await putInEdit(page);
  expect(others).toEqual([]);
});

test('the last save can be downloaded', async ({ page }) => {
  await open(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('link', { name: 'Download last save' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('contract.docx');
});

test('a made-up address or a file that isn’t from Word is refused', async ({ page }) => {
  const nowhere = '/editor/00000000-0000-0000-0000-000000000000';
  expect((await page.goto(nowhere))!.status()).toBe(404);
  expect((await page.request.get(`${nowhere}/contract`)).status()).toBe(404);
  expect((await page.request.post(`${nowhere}/ai-edit`)).status()).toBe(404);
  expect((await page.request.get('/files?name=trial/x&until=9999999999999&signature=x')).status()).toBe(404);

  await open(page);
  const address = `${page.url()}/contract`;
  expect((await page.request.put(address, { data: Buffer.from('hello') })).status()).toBe(400);
  expect((await page.request.put(address, { data: Buffer.concat([Buffer.from('PK'), Buffer.alloc(1024 * 1024)]) })).status()).toBe(400);
  expect(await currentParagraphs(await saved(page))).toEqual(original);
});

test('the editor pages have no serious accessibility fault', async ({ page }) => {
  const faults = async () => (await new AxeBuilder({ page }).analyze()).violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html}`));
  await page.goto('/editor');
  expect(await faults()).toEqual([]);
  await button(page, 'Write a contract').click();
  await ready(page);
  await putInEdit(page);
  // The buttons fade back from grey, and halfway there they are too pale to pass.
  for (const name of ['Put in the AI edit', 'Save']) await expect(button(page, name)).toHaveCSS('opacity', '1');
  expect(await faults()).toEqual([]);
});
