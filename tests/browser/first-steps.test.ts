// From a work email to a template, as somebody new to the site.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { asSystem } from '../../lib/db.ts';
import { newPerson, newVersion, sessionFor } from '../world.ts';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const linkIn = (text: string) => /https?:\/\/\S+/.exec(text)![0];

// Reads the newest email to someone once it is there. It is sent just after the page answers.
async function letterTo(email: string, subject: RegExp) {
  let text = '';
  await expect(async () => {
    const { rows } = await asSystem((db) => db.query(
      'select subject, body from local.outbox where recipient = $1 order by id desc limit 1', [email]));
    expect(rows[0]?.subject).toMatch(subject);
    text = rows[0].body;
  }).toPass();
  return text;
}
async function askAt(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Work email').fill(email);
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Check your email');
  await expect(page.getByRole('main')).toContainText(`We’ve sent a link to ${email}.`);
}

test('a company creates its account, looks at a demo, and opens a template once it is approved', async ({ page, browser, baseURL }) => {
  const admin = await asSystem((db) => newPerson(db, 'admin'));
  const [template, demo] = await asSystem(async (db) => [await newVersion(db, 'live'), await newVersion(db, 'live', 'demo')]);
  const [email, company] = [`${randomUUID()}@people.example`, `Company ${randomUUID().slice(0, 8)}`];
  await askAt(page, email);
  const address = linkIn(await letterTo(email, /^Create your account/));
  await page.request.get(address); // As a company's mail filter would.
  await page.goto(address);
  await expect(heading(page)).toHaveText('Nice to meet you');
  await page.getByLabel('Your name').fill('Nia Example');
  await page.getByLabel('Your company').fill(company);
  await press(page, 'Continue');

  await expect(heading(page)).toHaveText('Hello, Nia');
  await expect(page.getByText('Your free trial has 5 of 5 candidates left.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', 'mailto:contact@site.example');
  await page.getByRole('link', { name: 'Use a template' }).click();
  await expect(page.getByText('we check each company before we open them')).toBeVisible();
  await expect(page.locator(`a[href="/company/templates/${template}"]`)).toHaveCount(0);
  await page.locator(`a[href="/demos/${demo}"]`).click();
  await expect(page.getByRole('tabpanel')).toContainText('open-clause-1');
  expect((await page.request.get(`/company/templates/${template}`)).status()).toBe(404);
  await page.goto('/company/team');
  await expect(page.getByText('You can add colleagues once we’ve approved your company.')).toBeVisible();

  expect(await letterTo(admin.email, new RegExp(company))).toContain(`Nia Example (${email})`);
  const theirs = await (await browser.newContext()).newPage();
  await theirs.context().addCookies([{ ...(await sessionFor(admin)), url: baseURL! }]);
  await theirs.goto('/admin');
  await press(theirs, `Approve ${company}`);
  await expect(theirs.getByRole('button', { name: `Approve ${company}` })).toHaveCount(0);
  await expect(theirs.getByRole('row').filter({ hasText: company })).toContainText('Open');
  await theirs.context().close();

  await page.goto(linkIn(await letterTo(email, /open our templates/)));
  await page.locator(`a[href="/company/templates/${template}"]`).click();
  await expect(page.getByRole('tabpanel')).toContainText('secret-clause-1');
  await page.getByRole('link', { name: 'Use it as it is' }).click();
  await expect(page.getByLabel('Test', { exact: true })).toHaveValue(template);

  await page.context().clearCookies();
  await page.goto(address); // The link is used up.
  await expect(heading(page)).toHaveText('This link doesn’t work any more');
});

test('the page says the same to someone who has an account, and the email signs them in', async ({ page }) => {
  const person = await asSystem((db) => newPerson(db, 'candidate'));
  await askAt(page, person.email);
  await page.goto(linkIn(await letterTo(person.email, /^Your link to sign in/)));
  await press(page, 'Sign in');
  await expect(heading(page)).toHaveText('Your tests');
});
