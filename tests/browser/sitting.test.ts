// Sitting a test by hand, in a real browser, and the editor checks in BUILD-NOTES.md
// that don't involve AI. The clock's own rules are in tests/database/clock.test.ts.
import { DocumentObject } from '@adeu/core';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { paragraphs } from '../../lib/contract.ts';
import { asSystem } from '../../lib/db.ts';
import { get } from '../../lib/files.ts';
import { currentParagraphs, originalParagraphs } from '../../lib/redline.ts';
import { sampleContract } from '../../lib/sample-contract.ts';
import { newWorld, sessionFor, type Someone, type State } from '../world.ts';

const original = paragraphs(sampleContract);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const press = (page: Page, name: string) => button(page, name).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const contract = (page: Page) => page.locator('.canvas-page-mirror');
const saving = (page: Page) => page.locator('header').getByText(/^(Saved|Saving…)$/);
const slow = { timeout: 90_000 }; // WebKit on GitHub's computers falls behind while a test types.
const saved = async (page: Page) => { await expect(saving(page)).toHaveText('Saving…'); await expect(saving(page)).toHaveText('Saved', slow); };
const signInAs = async (page: Page, person: Someone, baseURL?: string) => page.context().addCookies([{ ...(await sessionFor(person)), url: baseURL! }]);

// A candidate whose test has the sample contract, with their address.
async function sit(page: Page, baseURL: string | undefined, state: State) {
  const { a } = await newWorld();
  await asSystem((db) => db.query('update app.test_version set contract = $2 where id = $1', [a.versionId, JSON.stringify(sampleContract)]));
  const who = a.candidates[state];
  await asSystem((db) => db.query(`update app.answer set reply = '' where attempt_id = $1`, [who.attemptId]));
  // The world's candidates have all chosen how to work. Someone who has just been invited hasn't.
  if (state === 'invited') await asSystem((db) => db.query('delete from app.work_log where attempt_id = $1', [who.attemptId]));
  await signInAs(page, who, baseURL);
  const address = `/candidate/${who.attemptId}`;
  return { a, who, address };
}
const kept = (id: string) => asSystem(async (db) => (await db.query(
  `select a.state, s.*, (select json_agg(json_build_array(event, detail->>'clause') order by w.id) from app.work_log w where w.attempt_id = a.id) as log
   from app.attempt a join app.answer s on s.attempt_id = a.id where a.id = $1`, [id])).rows[0]);
const fileOf = async (id: string) => (await get(`attempt/${id}/contract.docx`))!;
const endsIn = (id: string, seconds: number, which = 'main_ends_at') => asSystem((db) =>
  db.query(`update app.attempt set ${which} = now() + $2 * interval '1 second' where id = $1`, [id, seconds]));
async function opened(page: Page) {
  await page.getByRole('tab', { name: 'Contract' }).click();
  await expect(contract(page)).toContainText('Plant Care Agreement', { timeout: 30_000 });
}

// Where some words are on the page, so that the mouse can go there.
async function spot(page: Page, words: string, end: 'start' | 'end') {
  const find = () => page.evaluate(([words, end]) => {
    const walk = document.createTreeWalker(document.querySelector('.canvas-page-mirror') ?? document.createElement('p'), NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const at = node.textContent!.indexOf(words);
      if (at < 0) continue;
      node.parentElement!.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // As anyone would, before clicking.
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + words.length);
      const box = range.getBoundingClientRect();
      if (box.width) return { x: end === 'start' ? box.left + 1 : box.right - 1, y: box.top + 8 }; // An added word's box reaches into the line below.
    }
    return null;
  }, [words, end]);
  await expect.poll(find, `“${words}” is on the page`).not.toBeNull();
  const at = (await find())!;
  // In Firefox and WebKit that text can wrap differently from what is drawn, and end up below the window.
  expect(at.y, `“${words}” is inside the window`).toBeLessThan(page.viewportSize()!.height);
  return at;
}
async function select(page: Page, from: string, to = from) {
  await spot(page, to, 'end'); // Scrolls to it first, so that neither end moves afterwards.
  const [a, b] = [await spot(page, from, 'start'), await spot(page, to, 'end')];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}
// Clicks the middle of a word. The text that `spot` measures is a few pixels off from what is drawn,
// so this is surer than aiming at its first and last letters.
async function clickWord(page: Page, word: string, clicks = 1) {
  const [a, b] = [await spot(page, word, 'start'), await spot(page, word, 'end')];
  await page.mouse.click((a.x + b.x) / 2, a.y, { clickCount: clicks });
}
const noFaults = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html}`))).toEqual([]);
};

test('a candidate takes a whole test by hand', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const others: string[] = [];
  page.on('request', (request) => { if (/^(https?|wss?):/.test(request.url()) && !request.url().startsWith(baseURL!)) others.push(request.url()); });
  const { a, who, address } = await sit(page, baseURL, 'invited');
  await page.goto('/candidate');
  await noFaults(page);
  await expect(page.getByText('30 minutes, in one go')).toBeVisible();
  await page.getByRole('link', { name: a.jobTitle }).click();
  await expect(heading(page)).toHaveText('Before you start');
  await expect(page.getByText('The clock hasn’t started', { exact: true })).toBeVisible();
  await noFaults(page);

  // Practice first. Nothing there is kept.
  await page.getByRole('link', { name: 'Practise on another contract' }).click();
  await expect(contract(page)).toContainText('Plant Care Agreement', { timeout: 30_000 });
  await noFaults(page);
  await page.getByRole('link', { name: 'Back to your test' }).click();

  await press(page, 'Accept and carry on');
  await expect(heading(page)).toHaveText('Choose how to work');
  await expect(page.getByRole('radio', { name: /With our AI/ })).toBeDisabled();
  await noFaults(page);
  await page.getByRole('radio', { name: /By hand/ }).check();
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Your brief');
  await expect(page.getByText('You act for: secret-client')).toBeVisible();
  await expect(button(page, 'Begin')).toBeVisible({ timeout: 30_000 });
  await noFaults(page);
  await press(page, 'Begin');

  // The email is the first thing they see, and the reply is always beside it.
  await expect(page.getByRole('tabpanel', { name: 'Email' })).toContainText('secret-email');
  await expect(page.getByRole('timer')).toHaveText(/^2[45]:\d\d$/);
  await page.getByLabel('Your reply to the sales manager').fill('Two things have to change.');
  await expect(page.getByText('5 of 150 words')).toBeVisible();
  await page.getByRole('button', { name: 'Policy' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Policy' })).toContainText('secret-file-2');
  await opened(page);
  await select(page, 'within 14 days');
  await page.keyboard.type('within 30 days');
  // Only the redline shows: no card beside the page, and nowhere to comment.
  await select(page, 'one year');
  await page.waitForTimeout(1000); // The editor's own button and cards take a moment to appear.
  await expect(button(page, 'Add comment')).toHaveCount(0);
  await expect(page.locator('.docx-review-card')).toHaveCount(0);
  await expect(saving(page)).toHaveText('Saved', slow);
  await expect(button(page, 'Hand in')).toHaveCSS('opacity', '1');
  await noFaults(page);
  expect(await kept(who.attemptId)).toMatchObject({ state: 'running', reply: 'Two things have to change.' });

  // The words typed just before handing in are in the answer too.
  await page.getByLabel('Your reply to the sales manager').fill('Two things have to change today.');
  await press(page, 'Hand in');
  await expect(page.getByRole('alertdialog')).toContainText('You can’t change the contract or the reply afterwards.');
  await press(page, 'Hand in now');
  await expect(page.getByText('secret-twist')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('timer')).toHaveText(/^[45]:\d\d$/);
  const answer = await kept(who.attemptId);
  expect(answer).toMatchObject({ state: 'twist', reply: 'Two things have to change today.', words_added: 3, words_deleted: 3 });
  expect(answer.comments).toEqual([]);
  expect(answer.log.filter(([event]: string[]) => event !== 'route')).toEqual([['first change', null], ['clause', '5'], ['hand-in', null]]);
  const file = await fileOf(who.attemptId);
  expect(await originalParagraphs(file)).toEqual(original);
  expect((await currentParagraphs(file)).join()).toContain('within 30 days of its date');

  // Everyone who signed a change is the candidate's number.
  const { rows: [{ number }] } = await asSystem((db) => db.query('select number from app.attempt where id = $1', [who.attemptId]));
  expect([...new Set(answer.revisions.map((r: { author: string }) => r.author))]).toEqual([String(number)]);

  // When each letter was typed isn't kept, in the file or beside it.
  const { element } = await DocumentObject.load(Buffer.from(file));
  const times = [...element.getElementsByTagName('*')].map((node) => node.getAttribute('w:date')).filter(Boolean);
  expect(times.length).toBeGreaterThan(5);
  for (const time of [...times, ...answer.revisions.map((r: { date: string }) => r.date)]) expect(time).toMatch(/:00\.001Z$/);

  // Locked: typing changes nothing, no change can be thrown out, and the server refuses a save.
  await expect(contract(page)).toContainText('within 30 days', { timeout: 30_000 });
  await select(page, 'fixed for the first year');
  await page.keyboard.type('zebra');
  await expect(contract(page)).not.toContainText('zebra');
  await expect(button(page, 'Undo this change')).toHaveCount(0);
  const late = await page.request.post(`${address}/save`, { multipart: { part: 'main', page: crypto.randomUUID(), base: '99', turn: '1', words: 'Too late' } });
  expect(await late.json()).toMatchObject({ result: 'late' });
  await page.getByRole('button', { name: 'Your reply' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Your reply' })).toContainText('Two things have to change today.');
  await noFaults(page);

  await page.getByLabel('What does this change?').fill('Nothing at all.');
  await press(page, 'Hand in');
  await press(page, 'Hand in now');
  await expect(heading(page)).toHaveText('Thank you. You’ve handed in');
  await noFaults(page);
  expect(await kept(who.attemptId)).toMatchObject({ state: 'done', reply: 'Two things have to change today.', twist: 'Nothing at all.' });
  await page.getByRole('link', { name: 'Back to your tests' }).click();
  await expect(page.getByText('Done', { exact: true })).toBeVisible();
  expect(others).toEqual([]);
});

test('typing is counted in whole words, and one word for another is one change each way', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const { who, address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await opened(page);
  await select(page, 'year');
  await page.keyboard.type('month');
  await saved(page);
  expect(await kept(who.attemptId)).toMatchObject({ words_added: 1, words_deleted: 1 });
  // Seven letters, taken out one at a time.
  await clickWord(page, 'invoice', 2);
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 7; i++) await page.keyboard.press('Backspace');
  await saved(page);
  expect(await kept(who.attemptId)).toMatchObject({ words_added: 1, words_deleted: 2 });
  expect((await currentParagraphs(await fileOf(who.attemptId))).join()).toContain('will send an  at the end');
  expect(await originalParagraphs(await fileOf(who.attemptId))).toEqual(original);
});

test('the original can be rebuilt after all kinds of editing, and undo brings clauses back', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const { who, address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await opened(page);
  const now = async () => (await currentParagraphs(await fileOf(who.attemptId))).join('\n');

  // Everything deleted, and then undone.
  await select(page, 'one year');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await saved(page);
  expect((await now()).trim()).toBe('');
  await page.keyboard.press('Control+Z');
  await saved(page);
  expect(await kept(who.attemptId)).toMatchObject({ words_added: 0, words_deleted: 0, revisions: [] });

  // Typing over words that run from one clause into the next, and undoing it.
  await select(page, 'keep the other’s', 'The law of England');
  await page.keyboard.type('new words');
  await saved(page);
  expect(await now()).toContain('new words');
  expect(await now()).not.toContain('The law of England');
  for (let i = 0; i < 12 && !(await contract(page).textContent())!.includes('Confidentiality. Each party will keep the other’s'); i++) await page.keyboard.press('Control+Z');
  for (let i = 0; i < 12; i++) await page.keyboard.press('Control+Z');
  await saved(page);
  expect(await now()).toBe(original.join('\n'));

  await select(page, 'and within ten');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await select(page, 'public liability');
  await page.keyboard.press('Control+B');
  await clickWord(page, 'year', 2);
  await page.keyboard.type('decade');
  await saved(page);
  expect(await now()).toContain('one decade.');
  expect(await originalParagraphs(await fileOf(who.attemptId))).toEqual(original);

  // One change can be undone by itself, whatever came after it.
  await select(page, 'within 14 days');
  await page.keyboard.type('within 30 days');
  await saved(page);
  await clickWord(page, 'year');
  await press(page, 'Undo this change');
  await expect(contract(page)).not.toContainText('decade');
  await saved(page);
  expect(await now()).toContain('one year.');
  expect(await now()).toContain('within 30 days');
  expect(await originalParagraphs(await fileOf(who.attemptId))).toEqual(original);

  // Nobody can accept a change. What was saved opens again after a reload.
  await expect(page.getByRole('button', { name: /accept/i })).toHaveCount(0);
  await page.reload();
  await opened(page);
  await expect(contract(page)).toContainText('within 30 days');
});

test('the contract can be made larger and smaller, and keeps its size', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const { who, address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await opened(page);
  const size = page.getByRole('button', { name: /^Zoom/ });
  const wide = async () => Math.round((await contract(page).boundingBox())!.width);
  await expect(size).toHaveText('Zoom 125%');
  await expect.poll(wide).toBeGreaterThan(940);
  // At first it fits its room, and the page isn't cut off.
  const room = page.locator('.docx-editor__scroll-container');
  expect(await room.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  const before = await wide();
  await press(page, 'Larger');
  await press(page, 'Larger');
  await expect(size).toHaveText('Zoom 175%');
  await expect.poll(wide).toBeGreaterThan(before * 1.35);
  // Typing still goes where the mouse was, and a new window size changes nothing.
  await clickWord(page, 'year', 2);
  await page.keyboard.type('month');
  await page.setViewportSize({ width: 1100, height: 768 });
  await expect(size).toHaveText('Zoom 175%');
  await saved(page);
  expect((await currentParagraphs(await fileOf(who.attemptId))).join()).toContain('lasts for one month.');
  await noFaults(page);
  for (let i = 0; i < 5; i++) await press(page, 'Smaller');
  await expect(size).toHaveText('Zoom 50%');
  await expect(button(page, 'Smaller')).toBeDisabled();
  await expect.poll(wide).toBeLessThan(before / 2);

  // The size in the middle switches between fitting the window and the last size picked.
  await page.setViewportSize({ width: 1366, height: 768 });
  await size.click();
  await expect(size).toHaveText('Zoom 125%');
  await expect.poll(wide).toBe(before);
  await size.click();
  await expect(size).toHaveText('Zoom 50%');
});

test('a dropped connection or a closed page loses nothing, and doesn’t stop the clock', async ({ page, context, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await opened(page);
  await context.setOffline(true);
  await page.getByLabel('Your reply to the sales manager').fill('Typed on a train');
  await select(page, 'one year');
  await page.keyboard.type('two years');
  await expect(page.locator('main').locator('xpath=preceding-sibling::*[@role="alert"]')).toContainText('We can’t reach the site', { timeout: 20_000 });
  await context.setOffline(false);
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await kept(who.attemptId)).toMatchObject({ reply: 'Typed on a train', words_added: 2 });

  await page.close();
  await endsIn(who.attemptId, -60);
  const again = await context.newPage();
  await again.goto(address);
  await expect(again.getByText('secret-twist')).toBeVisible();
  await expect(again.getByRole('timer')).toHaveText(/^(3:5\d|4:00)$/);
  await again.getByRole('button', { name: 'Your reply' }).click();
  await expect(again.getByRole('tabpanel', { name: 'Your reply' })).toContainText('Typed on a train');
  await expect(contract(again)).toContainText('two years', { timeout: 30_000 });
});

test('at zero the page hands in what is there, and says in words when time is short', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await endsIn(who.attemptId, 299);
  await page.goto(address);
  await expect(page.getByRole('status').filter({ hasText: 'Less than 5 minutes left' })).toBeVisible();
  await endsIn(who.attemptId, 9);
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Less than one minute left' })).toBeVisible();
  // Longer than the limit is pointed out, and counts all the same.
  const long = Array.from({ length: 152 }, () => 'word').join(' ');
  await page.getByLabel('Your reply to the sales manager').fill(long);
  await expect(page.getByText('152 words. The limit is 150, so take out 2.')).toBeVisible();
  await expect(page.getByText('secret-twist')).toBeVisible({ timeout: 30_000 });
  expect(await kept(who.attemptId)).toMatchObject({ state: 'twist', reply: long });
  await endsIn(who.attemptId, 6, 'twist_ends_at');
  await page.reload();
  await page.getByLabel('What does this change?').fill('The last words');
  await expect(heading(page)).toHaveText('Thank you. You’ve handed in', { timeout: 30_000 });
  expect(await kept(who.attemptId)).toMatchObject({ state: 'done', twist: 'The last words' });
});

test('Begin works in two windows, and only one of them can carry on', async ({ page, context, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'ready');
  const other = await context.newPage();
  for (const window of [page, other]) {
    await window.goto(address);
    await expect(button(window, 'Begin')).toBeVisible({ timeout: 30_000 });
  }
  for (const window of [page, other]) await press(window, 'Begin');
  const reply = (window: Page) => window.getByLabel('Your reply to the sales manager');
  await reply(page).fill('From the first window');
  await saved(page);
  await reply(other).fill('From the second');
  await expect(other.getByText('This test is open in another window')).toBeVisible({ timeout: 15_000 });
  expect((await kept(who.attemptId)).reply).toBe('From the first window');
  await press(other, 'Carry on here');
  await expect(reply(other)).toHaveValue('From the first window');
});

test('a request for extra time waits for the company, and a small window can’t begin', async ({ page, browser, baseURL }) => {
  const { a, address } = await sit(page, baseURL, 'invited');
  await page.goto(address);
  await page.getByLabel(/^Do you need extra time/).fill('A quarter more time, please.');
  await press(page, 'Accept and carry on');
  await expect(heading(page)).toHaveText(/^Waiting for Company/);

  const company = await (await browser.newContext({ baseURL })).newPage();
  await signInAs(company, a.team[0], baseURL);
  await company.goto('/company');
  await expect(company.getByText('One candidate is waiting for your answer')).toBeVisible();
  await company.getByRole('link', { name: a.jobTitle }).click();
  await expect(company.getByText('A quarter more time, please.')).toBeVisible();
  await noFaults(company);
  await company.getByLabel('Extra time').selectOption('25% extra time');
  await company.getByRole('button', { name: /^Let Person .* start$/ }).click();
  await expect(company.getByText('Answered: 25% extra time')).toBeVisible();
  await company.close();

  await page.reload();
  await page.getByRole('radio', { name: /By hand/ }).check();
  await press(page, 'Continue');
  await expect(page.getByText('31 minutes 15 seconds for the contract and the reply')).toBeVisible();
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(page.getByText('This test needs a laptop or a larger screen')).toBeVisible();
  await expect(button(page, 'Begin')).toHaveCount(0);
});

const replyBox = (page: Page) => page.getByLabel('Your reply to the sales manager');
const main = (body: string | null) => !!body?.includes('name="part"\r\n\r\nmain');

test('a jump in the computer’s own clock doesn’t end the test', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await replyBox(page).fill('Still writing');
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 40 * 60_000; });
  await expect(page.getByRole('timer')).toHaveText(/^1\d:\d\d$/);
  await expect.poll(async () => (await kept(who.attemptId)).reply).toBe('Still writing');
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  expect((await kept(who.attemptId)).state).toBe('running');
});

test('a save that hangs at the deadline doesn’t hold up the last one', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await endsIn(who.attemptId, 11);
  let held = 0;
  await page.route('**/save', (route) => (held++ ? route.continue() : undefined)); // The first one never gets an answer.
  await page.goto(address);
  await replyBox(page).fill('First words');
  await expect.poll(() => held, { timeout: 15_000 }).toBe(1);
  await replyBox(page).fill('The last words');
  await expect(page.getByText('secret-twist')).toBeVisible({ timeout: 15_000 });
  expect((await kept(who.attemptId)).reply).toBe('The last words');
});

for (const status of [400, 413]) test(`a contract that is refused (${status}) doesn’t hold up the reply`, async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await page.route('**/save', (route) => (route.request().postDataBuffer()?.includes('name="contract"') ? route.fulfill({ status, body: '' }) : route.continue()));
  await page.goto(address);
  await opened(page);
  await select(page, 'one year');
  await page.keyboard.type('two years');
  await replyBox(page).fill('This still counts');
  await expect(page.getByText('The contract has become too big to save.')).toBeVisible();
  await expect.poll(async () => (await kept(who.attemptId)).reply).toBe('This still counts');
  await expect(page.getByText('The contract has become too big to save.')).toBeVisible();
  // Handing in would leave the changes behind, so it waits until they can be saved.
  await press(page, 'Hand in');
  await press(page, 'Hand in now');
  await expect(page.getByText('You haven’t handed in yet.')).toBeVisible();
  expect((await kept(who.attemptId)).state).toBe('running');
});

test('a save that lands during a reload isn’t taken for another window', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  let opens = 0;
  await page.route('**/contract', async (route) => {
    // The page has been drawn already when the old save arrives.
    if (!opens++) await asSystem(async (db) => {
      await db.query('update app.attempt set saves = saves + 1, last_page = gen_random_uuid(), last_turn = 1 where id = $1', [who.attemptId]);
      await db.query(`update app.answer set reply = 'From before the reload' where attempt_id = $1`, [who.attemptId]);
    });
    await route.continue();
  });
  await page.goto(address);
  await expect(replyBox(page)).toHaveValue('From before the reload');
  await replyBox(page).fill('And after it');
  await saved(page);
  expect((await kept(who.attemptId)).reply).toBe('And after it');
});

test('a hand-in whose answer is lost still leads to the next part', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  let lost = false;
  await page.route('**/save', async (route) => {
    if (!lost && main(route.request().postData()) && /name="last"\r\n\r\npressed/.test(route.request().postData()!)) {
      lost = true;
      await route.fetch();
      return route.abort();
    }
    await (lost ? new Promise((resolve) => setTimeout(resolve, 1500)) : null);
    await route.continue();
  });
  await page.goto(address);
  await replyBox(page).fill('Handed in');
  await press(page, 'Hand in');
  await press(page, 'Hand in now');
  await expect(page.getByText('We can’t tell yet whether your hand-in arrived.')).toBeVisible();
  await expect(page.getByText('secret-twist')).toBeVisible({ timeout: 15_000 });
  expect((await kept(who.attemptId)).reply).toBe('Handed in');
});
