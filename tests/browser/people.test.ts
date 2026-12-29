import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { asSystem } from '../../lib/db.ts';
import { newPerson, newVersion, newWorld, sessionFor } from '../world.ts';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

// Asks for a link, finds it in the outbox, and gives back its address.
async function askForLink(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(email);
  await press(page, 'Email me a link');
  await expect(page.getByRole('status')).toContainText(`If ${email} has an account`);
  const letter = page.getByRole('article').filter({ hasText: `To ${email}` });
  await expect(async () => { // It is sent just after the page answers.
    await page.goto('/outbox');
    await expect(letter).toHaveCount(1, { timeout: 500 });
  }).toPass();
  return (await letter.getByRole('link').getAttribute('href'))!;
}
async function signIn(page: Page, email: string) {
  const address = await askForLink(page, email);
  await page.goto(address);
  await press(page, 'Sign in');
  return address;
}

test('from a new customer to a role and a team', async ({ page, browser }) => {
  const admin = await asSystem((db) => newPerson(db, 'admin'));
  await asSystem((db) => newVersion(db, 'live'));
  const [company, email] = [`Company ${randomUUID().slice(0, 8)}`, `${randomUUID()}@people.example`];

  await signIn(page, admin.email);
  await expect(heading(page)).toHaveText('Customers');
  await page.getByRole('link', { name: 'Add a customer' }).click();
  await page.getByLabel('Company name').fill(company);
  await page.getByLabel('Billing contact').fill('Billing Example');
  await page.getByLabel('First person on their team').fill('Sam Example');
  await page.getByLabel('That person’s email address').fill(admin.email); // Taken already.
  await press(page, 'Add customer');
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Someone already signs in with that email address.');
  await expect(page.getByLabel('Company name')).toHaveValue(company); // What was typed is still there.
  await page.getByLabel('That person’s email address').fill(email);
  await press(page, 'Add customer');
  await expect(heading(page)).toHaveText(company);

  await page.getByLabel('Date').fill('2027-01-04');
  await page.getByLabel('Amount in pounds').fill('250');
  await page.getByLabel(/^Invoice number/).fill('Invoice 7');
  await press(page, 'Add order');
  const order = page.getByRole('row').filter({ hasText: 'Invoice 7' });
  await expect(order).toContainText('4 January 2027');
  await expect(order).toContainText('£250');
  await order.getByRole('button', { name: 'Mark as paid: order of 4 January 2027' }).click();
  await expect(order.getByRole('button')).toHaveCount(0);

  // The admin can put a team right.
  const spare = `${randomUUID()}@people.example`;
  await page.getByLabel('Name', { exact: true }).fill('Spare Example');
  await page.getByLabel('Email address').fill(spare);
  await press(page, 'Add to team');
  await expect(page.getByRole('listitem').filter({ hasText: spare })).toBeVisible();
  await press(page, 'Remove Spare Example');
  await expect(page.getByRole('listitem').filter({ hasText: spare })).toHaveCount(0);

  const theirs = await (await browser.newContext()).newPage();
  await signIn(theirs, email);
  await expect(heading(theirs)).toHaveText('Hello, Sam');
  await theirs.getByRole('link', { name: 'Templates' }).click();
  await theirs.getByRole('main').getByRole('listitem').getByRole('link').first().click();
  await theirs.getByRole('link', { name: 'Use it as it is' }).click();
  await theirs.getByLabel('Job title').fill('Contracts lawyer');
  await theirs.getByLabel('They can take the test until').fill('2020-01-01');
  await press(theirs, 'Add role');
  await expect(theirs.getByRole('main').getByRole('alert')).toHaveText('The last day to take the test has already passed.');
  await theirs.getByLabel('They can take the test until').fill('2099-03-31');
  await theirs.getByLabel(/^Delete results on/).fill('2099-03-01');
  await press(theirs, 'Add role');
  await expect(theirs.getByRole('main').getByRole('alert')).toHaveText(/deleted after the last day/);
  await theirs.getByLabel(/^Delete results on/).fill('2099-12-31');
  await press(theirs, 'Add role');
  await expect(heading(theirs)).toHaveText('Contracts lawyer');
  await expect(theirs.getByRole('definition').last()).toHaveText('31 December 2099');

  const colleague = `${randomUUID()}@people.example`;
  await theirs.getByRole('link', { name: 'Team' }).click();
  await theirs.getByLabel('Name').fill('Jo Example');
  await theirs.getByLabel('Email address').fill(colleague);
  await press(theirs, 'Add to team');
  await expect(theirs.getByRole('status')).toContainText('Jo Example can now sign in at http://localhost:3100/sign-in');
  await press(theirs, 'Remove Jo Example');
  await expect(theirs.getByRole('cell', { name: colleague })).toHaveCount(0);

  await press(theirs, 'Sign out');
  await expect(theirs).toHaveURL('/');
  await theirs.goto('/company');
  await expect(heading(theirs)).toHaveText('Sign in');
  await theirs.context().close();
});

test('opening a link doesn’t use it, and a used or old one says so', async ({ page }) => {
  const person = await asSystem((db) => newPerson(db, 'candidate'));
  const address = await askForLink(page, person.email);
  await page.request.get(address); // As a company's mail filter would.
  await page.goto(address);
  await press(page, 'Sign in');
  await expect(heading(page)).toHaveText('Your tests');
  await press(page, 'Sign out');
  await expect(page).toHaveURL('/');

  await page.goto(address);
  await press(page, 'Sign in');
  const problem = page.getByRole('main').getByRole('alert');
  await expect(problem).toHaveText(/already been used or is more than an hour old/);

  await asSystem((db) => db.query(
    `update app.sign_in_link set used_at = null, made_at = now() - interval '1 hour' where person_id = $1`, [person.id]));
  await page.goto(address);
  await press(page, 'Sign in');
  await expect(problem).toHaveText(/already been used or is more than an hour old/);
  await page.goto('/candidate');
  await expect(heading(page)).toHaveText('Sign in');
});

test('someone with no account is told the same, and gets nothing', async ({ page }) => {
  const email = `${randomUUID()}@people.example`;
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(email);
  await press(page, 'Email me a link');
  await expect(page.getByRole('status')).toContainText(`If ${email} has an account`);
  await page.waitForLoadState('networkidle');
  const { rowCount } = await asSystem((db) => db.query('select from local.outbox where recipient = $1', [email]));
  expect(rowCount).toBe(0);
});

// One test for each person, so that they can run side by side.
type World = Awaited<ReturnType<typeof newWorld>>;
const parts = (id: string) => ['', '/wording', '/guide', '/preview', '/preview/twist'].map((part) => `/tests/${id}${part}`);
const visits: Record<string, (w: World) => [Parameters<typeof sessionFor>[0] | null, string[]]> = {
  'someone signed out': () => [null, ['/sign-in', '/sign-in/link', '/outbox', '/nowhere']],
  'a candidate': (w) => [w.a.candidates.done, ['/candidate']],
  'a company waiting for approval': (w) => [w.fresh.team[0],
    ['/company', '/company/templates', '/company/roles/new', '/company/team', `/demos/${w.demoId}`]],
  'an approved company': (w) => [w.a.team[0], ['/company', '/company/templates', `/company/templates/${w.a.versionId}`,
    '/company/team', '/company/roles/new', `/company/roles/${w.a.roleId}`]],
  'a company, on its own draft': (w) => [w.a.team[0],
    ['/tests', '/tests/new', ...parts(w.a.own.draftId), `/tests/${w.a.own.draftId}/guide/${w.a.own.draftTrapId}`]],
  'a company, on its own live test and a template': (w) => [w.a.team[0], [...parts(w.a.own.liveId), `/company/templates/${w.a.versionId}/change`]],
  'the admin': (w) => [w.admin, ['/admin', '/admin/customers/new', `/admin/customers/${w.a.id}`, '/tests', '/tests/new']],
  'the admin, on a draft': (w) => [w.admin,
    [...parts(w.draftId), `/tests/${w.draftId}/guide/${w.draftTrapId}`, `/tests/${w.draftId}/guide/new`]],
  'the admin, on a live test': (w) => [w.admin, [...parts(w.a.versionId), `/tests/${w.a.versionId}/guide/${w.a.trapId}`]],
};
for (const [who, visit] of Object.entries(visits)) test(`no page has a serious accessibility fault for ${who}`, async ({ page, baseURL }) => {
  test.setTimeout(90_000); // The admin's pages list every company that the other tests have made.
  const [person, addresses] = visit(await newWorld());
  if (person) await page.context().addCookies([{ ...(await sessionFor(person)), url: baseURL! }]);
  for (const address of addresses) {
    await page.goto(address);
    await expect(heading(page)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .flatMap((v) => v.nodes.map((n) => `${address}: ${v.id}: ${n.html}`))).toEqual([]);
  }
});
