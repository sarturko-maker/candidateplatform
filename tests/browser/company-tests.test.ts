// Companies writing tests, as the people in them.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { asSystem } from '../../lib/db.ts';
import { newWorld, sessionFor, type Someone } from '../world.ts';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const follow = (page: Page, name: string | RegExp) => page.getByRole('main').getByRole('link', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const contract = (page: Page) => page.locator('.canvas-page-mirror');
async function as(page: Page, person: Someone, baseURL: string) {
  await page.context().addCookies([{ ...(await sessionFor(person)), url: baseURL }]);
  await page.goto('/company');
}

test('a new company describes a test, approves it and uses it for a role', async ({ page, baseURL }) => {
  const { fresh } = await newWorld();
  await asSystem((db) => db.query(`insert into app.skill (id, words) values ('write-a-test', 'hidden-skill')
    on conflict (id) do update set words = excluded.words`));
  const sent: Promise<string>[] = [];
  page.on('response', (r) => { if (!r.url().includes('/_next/static/')) sent.push(r.text().catch(() => '')); });
  await as(page, fresh.team[0], baseURL!);
  await follow(page, /^Create your own test/);
  await page.getByLabel('What test do you want?').fill('Van hire');
  await press(page, 'Make a plan');
  await press(page, 'Write the test');
  await expect(contract(page)).toContainText('Coffee Machine Hire Agreement');
  await page.getByLabel('What should change?').fill('Another first clause');
  await press(page, 'Change it');
  await expect(contract(page)).toContainText('(Changed by a prepared answer.)');
  await page.getByRole('link', { name: 'Finish and approve' }).click();
  await expect(heading(page)).toHaveText('Van hire');
  await expect(page.getByText('Draft. Nobody can use it until you approve it.')).toBeVisible();
  await expect(page.getByText('Who can open it')).toHaveCount(0); // For the admin only.
  await press(page, 'Approve this test');
  await expect(page.getByText('Approved. You can use it for a role.')).toBeVisible();
  await follow(page, 'Use it for a role');
  await expect(page.getByLabel('Test', { exact: true }).locator('option:checked')).toHaveText('Van hire');
  await page.getByLabel('Job title').fill('Fleet lawyer');
  await page.getByLabel('They can take the test until').fill('2099-01-01');
  await press(page, 'Add role');
  await expect(heading(page)).toHaveText('Fleet lawyer');
  await follow(page, 'Van hire');
  await follow(page, 'Marking guide');
  await expect(page.getByRole('link', { name: 'Trap, clause 3' })).toBeVisible();
  const everything = (await Promise.all(sent)).join('\n');
  expect(everything).toContain('Fleet lawyer'); // It was listening.
  expect(everything).not.toContain('hidden-skill');
});

test('an approved company changes a template, which stays as it was', async ({ page, baseURL }) => {
  const { a, b } = await newWorld();
  await as(page, b.team[0], baseURL!);
  await page.goto(`/company/templates/${a.versionId}`);
  await expect(page.getByText('Its marking guide opens once you use it, or make a copy.')).toBeVisible();
  await follow(page, 'Change it');
  await press(page, 'Show me what will change');
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Say what should be different.');
  const box = page.getByLabel('What should be different?');
  await box.fill('We buy software');
  await press(page, 'Show me what will change');
  await expect(page.getByRole('listitem').filter({ hasText: 'Clause 1 says a little more.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make our copy' })).toHaveCSS('opacity', '1');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  // Other words need another list.
  await box.fill('We buy software in Leeds');
  await expect(page.getByRole('button', { name: 'Make our copy' })).toHaveCount(0);
  await press(page, 'Show me what will change');
  await press(page, 'Make our copy');
  await expect(contract(page)).toContainText('secret-clause-1 is done by Willowmere');
  await expect(contract(page)).toContainText('(Changed by a prepared answer.)');
  await page.getByRole('link', { name: 'Guide' }).click();
  await expect(page.getByLabel('Model answer')).toHaveValue('hidden-model-answer');
  await page.goto(`/company/templates/${a.versionId}`);
  await expect(page.getByRole('tabpanel')).toContainText('secret-clause-1');
  await expect(page.getByText('Changed by a prepared answer')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Marking guide' })).toHaveCount(0);
});

test('a template’s guide is there once a role uses it, even after we retire it', async ({ page, baseURL }) => {
  const { b } = await newWorld(); // Its role uses a retired template.
  await as(page, b.team[0], baseURL!);
  await page.goto(`/company/roles/${b.roleId}`);
  await page.getByRole('definition').first().getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Marking guide' })).toBeVisible();
  await expect(page.getByText('hidden-model-answer')).toBeVisible();
  await expect(page.getByText('We’ve retired this template.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Use it as it is' })).toHaveCount(0);
});

test('after 30 requests in a day a company is told so, and can go on by hand', async ({ page, baseURL }) => {
  const { fresh } = await newWorld();
  await asSystem((db) => db.query(`insert into app.ai_request (company_id, day, used) values ($1, (now() at time zone 'Europe/London')::date, 30)`, [fresh.id]));
  await as(page, fresh.team[0], baseURL!);
  await page.goto('/tests/new');
  await page.getByLabel('What test do you want?').fill('Van hire');
  await press(page, 'Make a plan');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Your company has used its 30 AI requests for today.');
  await page.getByText('Write it by hand instead').click();
  await press(page, 'Start writing');
  await expect(heading(page)).toHaveText('Untitled test');
  await expect(page.getByText('Still to do before you can approve it')).toBeVisible();
});
