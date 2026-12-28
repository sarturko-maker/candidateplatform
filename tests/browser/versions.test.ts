import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { currentParagraphs } from '../../lib/redline.ts';
import { asSystem } from '../../lib/db.ts';
import { newPerson, newWorld, sessionFor } from '../world.ts';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const follow = (page: Page, name: string | RegExp) => page.getByRole('link', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const saved = (page: Page, words: string | RegExp) => expect(page.getByRole('status').filter({ hasText: words })).toBeVisible();

test('the admin writes a whole test, previews it, puts it live and retires it', async ({ page, browser, baseURL }) => {
  const admin = await asSystem((db) => newPerson(db, 'admin'));
  await page.context().addCookies([{ ...(await sessionFor(admin)), url: baseURL! }]);
  const title = `Plant hire ${randomUUID().slice(0, 8)}`;

  await page.goto('/admin');
  await follow(page, 'Tests');
  await follow(page, 'Write a test');
  await page.getByText('Write it by hand instead').click();
  await page.getByLabel('Title').fill(title);
  await press(page, 'Start writing');
  await expect(heading(page)).toHaveText(title);
  await expect(page.getByRole('listitem').filter({ hasText: 'Wording: add the email.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make it live' })).toHaveCount(0);

  await follow(page, 'Wording');
  await page.getByLabel('Who the candidate acts for').fill('Harbour Example Limited, the customer');
  await page.getByLabel('Email from the sales manager').fill('Hello,\n\n{other side} sent this over.');
  for (const name of ['Client profile', 'Policy', 'Playbook']) await page.getByLabel(name).fill(`${name} words`);
  await page.getByLabel('Contract title').fill('Plant Hire Agreement');
  await page.getByLabel('Parties').fill('Between {otherside} and Harbour Example Limited.');
  await page.getByLabel('Clauses').fill('1. Hire. {other side} will lend the plants.\n2. Price £100 a month');
  await page.getByLabel('Twist').fill('{other side} has been sold.');
  await press(page, 'Save');
  await saved(page, 'Saved. See the note beside the contract’s parties.');
  await expect(page.getByLabel('Parties')).toHaveAccessibleDescription(/here it says “{otherside}”\. Type {other side}/);
  await page.getByLabel('Parties').fill('Between {other side} and Harbour Example Limited.');
  await press(page, 'Save');
  await saved(page, /^Saved\.$/);
  await expect(page.getByText('here it says')).toHaveCount(0);
  await expect(page.getByLabel('Twist')).toHaveValue('{other side} has been sold.'); // The boxes keep their words.
  await page.reload();
  await expect(page.getByLabel('Clauses')).toHaveValue('1. Hire. {other side} will lend the plants.\n\n2. Price £100 a month');
  await expect(page.getByLabel('Email from the sales manager')).toHaveValue('Hello,\n\n{other side} sent this over.');

  await follow(page, `Back to ${title}`);
  await follow(page, 'Guide');
  await page.getByLabel('Model answer').fill('The best answer');
  await page.getByLabel('How to mark the reply to sales').fill('Poor\nGood');
  await page.getByLabel('How to mark the twist').fill('Poor\nGood');
  await press(page, 'Save');
  await saved(page, 'Saved.');
  await follow(page, 'Add a trap or decoy');
  await page.getByLabel('Type').fill('Example');
  await page.getByLabel('Clauses').fill('7');
  await page.getByLabel('What it does').fill('Hides the price');
  await page.getByLabel('Caught', { exact: true }).fill('Shows it');
  await page.getByLabel('Partly caught').fill('Hints at it');
  await page.getByLabel('Interview question').fill('What is the price?');
  await press(page, 'Save');
  await follow(page, 'Add a trap or decoy');
  await page.getByLabel('Trap or decoy').selectOption('Decoy');
  await page.getByLabel('Clauses').fill('1');
  await page.getByLabel('What it does').fill('Looks odd but is fine');
  await page.getByLabel('Caught', { exact: true }).fill('Still there');
  await press(page, 'Save');
  await expect(page.getByRole('link', { name: 'Decoy, clause 1' })).toBeVisible();

  await follow(page, `Back to ${title}`);
  await follow(page, /the contract has no clause 7/);
  await expect(page.getByLabel('Clauses')).toHaveAccessibleDescription(/Its last clause is number 2\./);
  await page.getByLabel('Clauses').fill('2');
  await press(page, 'Save');
  await expect(page.getByRole('link', { name: 'Trap, clause 2' })).toBeVisible();
  await follow(page, `Back to ${title}`);
  await page.getByLabel(/^Names still to be used/).fill('Mosswell Example Limited\nFernbank Example Limited');
  await press(page, 'Save names');
  await expect(page.getByLabel('Names still to be used: 2')).toBeVisible();

  // The preview, with one name and then the other.
  await follow(page, 'Preview');
  const contract = page.locator('.canvas-page-mirror');
  for (const name of ['Mosswell Example Limited', 'Fernbank Example Limited']) {
    await page.getByRole('tab', { name: 'Contract' }).click(); // The email's tab is still open the second time.
    await saved(page, 'The contract fits on one page.');
    await expect(contract).toContainText(`Between ${name} and Harbour`);
    await page.getByRole('tab', { name: 'Email' }).click();
    await expect(page.getByText(`${name} sent this over.`)).toBeVisible();
    if (name.startsWith('Mosswell')) await follow(page, 'Another name for the other side');
  }
  const file = await page.request.get(page.url().replace('/preview', '/preview/contract'));
  expect(await currentParagraphs(new Uint8Array(await file.body()))).toEqual([
    'Plant Hire Agreement', 'Between Fernbank Example Limited and Harbour Example Limited.',
    '1. Hire. Fernbank Example Limited will lend the plants.', '2. Price £100 a month',
  ]);
  await follow(page, 'The twist');
  await expect(page.getByText('Fernbank Example Limited has been sold.')).toBeVisible();
  await follow(page, 'Leave the preview');

  // Companies can choose it only while it is live.
  const { a } = await newWorld();
  const company = await browser.newPage();
  await company.context().addCookies([{ ...(await sessionFor(a.team[0])), url: baseURL! }]);
  const offered = async () => {
    await company.goto('/company/roles/new');
    return (await company.getByLabel('Test').locator('option').allTextContents()).includes(title);
  };
  expect(await offered()).toBe(false);
  await press(page, 'Make it live');
  await expect(page.getByText('Live. Companies can choose it.')).toBeVisible();
  expect(await offered()).toBe(true);
  await page.goto(`${page.url()}/wording`);
  await expect(page.getByLabel('Twist')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
  await follow(page, `Back to ${title}`);
  await press(page, 'Retire this test');
  await expect(page.getByText('Retired. Companies can’t choose it')).toBeVisible();
  expect(await offered()).toBe(false);
  await press(page, 'Go back to a draft');
  await expect(page.getByText('Draft. Companies can’t see it yet.')).toBeVisible();
  await company.close();
});

test('a draft saves with "test" in every box, or with nothing at all, and the page says what to do next', async ({ page, baseURL }) => {
  const admin = await asSystem((db) => newPerson(db, 'admin'));
  await page.context().addCookies([{ ...(await sessionFor(admin)), url: baseURL! }]);
  await page.goto('/tests/new');
  await page.getByText('Write it by hand instead').click();
  await press(page, 'Start writing');
  await expect(heading(page)).toHaveText('Untitled test');

  await follow(page, 'Wording: give the test a title.');
  await press(page, 'Save');
  await saved(page, /^Saved\.$/);
  const boxes = page.getByRole('main').getByRole('textbox');
  await expect(boxes).toHaveCount(10);
  for (const box of await boxes.all()) await box.fill('test');
  await press(page, 'Save');
  await saved(page, 'Saved. See the note beside the contract’s parties.');
  await expect(page.getByLabel('Parties')).toHaveAccessibleDescription(/such as “This agreement is between {other side}/);
  await page.getByText('See an example: Clauses').click();
  await expect(page.getByText('Services. The Supplier will water')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  await page.reload();
  await expect(page.getByLabel('Clauses')).toHaveValue('1. test');
  await expect(page.getByLabel('Parties')).toHaveAccessibleDescription(/such as “This agreement is between/);

  // A trap can be started and finished later too.
  await follow(page, 'Back to test');
  await follow(page, 'Guide: add a trap.');
  await press(page, 'Save');
  await expect(page.getByRole('link', { name: 'Trap', exact: true })).toBeVisible();
  await follow(page, 'Back to test');
  await expect(page.getByRole('link', { name: 'Trap: add what it does, what counts as caught' })).toBeVisible();
  await page.getByLabel(/^Names still to be used/).fill('Mosswell Example Limited\nmosswell example limited');
  await press(page, 'Save names');
  await expect(page.getByLabel('Names still to be used: 1')).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('The names are saved, apart from these: “mosswell example limited” is on the list twice.');
  await expect(page.getByRole('button', { name: 'Make it live' })).toHaveCount(0);
  await follow(page, 'Preview');
  await expect(page.locator('.canvas-page-mirror')).toContainText('1. test');
});

test('words typed while the page is still starting up are not lost', async ({ page, baseURL }) => {
  const world = await newWorld();
  await page.context().addCookies([{ ...(await sessionFor(world.admin)), url: baseURL! }]);
  let start = () => {};
  const held = new Promise<void>((resolve) => { start = resolve; });
  await page.route('**/_next/static/**/*.js', async (route) => { await held; await route.continue(); });
  await page.goto(`/tests/${world.draftId}/guide`, { waitUntil: 'commit' });
  const box = page.getByLabel('Model answer');
  await expect(box).toBeVisible();
  // Nothing looks different meanwhile. A button that brightens would flicker on every form.
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCSS('opacity', '1');
  // Types at once if the page allows it, and otherwise as soon as it does.
  const early = await box.isEnabled();
  if (early) await box.fill('new words');
  start();
  await page.waitForLoadState('networkidle');
  if (!early) await box.fill('new words');
  await press(page, 'Save');
  await saved(page, 'Saved.');
  await page.reload();
  await expect(box).toHaveValue('new words');
});
