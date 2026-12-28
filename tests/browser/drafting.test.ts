// Writing a test with AI, with prepared answers. The words in the documents must
// not be found anywhere afterwards.
import AxeBuilder from '@axe-core/playwright';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { asSystem } from '../../lib/db.ts';
import { pdf, word } from '../made-up-files.ts';
import { everythingKept, newPerson, sessionFor } from '../world.ts';

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const follow = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
const problem = (page: Page) => page.getByRole('main').getByRole('alert');
const file = (name: string, bytes: Uint8Array) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
const noFaults = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
};
async function asAdmin(page: Page, baseURL: string) {
  const admin = await asSystem((db) => newPerson(db, 'admin'));
  await page.context().addCookies([{ ...(await sessionFor(admin)), url: baseURL }]);
  await page.goto('/admin/tests/new');
}
const filesIn = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .map((name) => join(folder, name)).filter((name) => statSync(name).isFile());

test('a description and documents become a whole draft, and no word of the documents is kept', async ({ page, baseURL }) => {
  const marker = () => `Zq${crypto.randomUUID().replaceAll('-', '')}`;
  const [inPdf, inWord, pasted, inName] = [marker(), marker(), marker(), marker()];
  await asAdmin(page, baseURL!);
  await expect(page.getByText('We don’t keep your documents. An AI service reads them')).toBeVisible();
  await noFaults(page);

  const title = `Coffee ${crypto.randomUUID().slice(0, 8)}`;
  await page.getByLabel('What test do you want?').fill(title);
  await page.getByLabel(/^Drop PDF or Word files/).setInputFiles([
    file(`${inName}.pdf`, pdf([[`${inPdf} never pays in advance.`]])), file('Policy.docx', await word([`${inWord} pays monthly.`])),
  ]);
  await page.getByText('Paste a document instead').click();
  await page.getByLabel('Words from a playbook or policy').fill(`${pasted} is fine with a month’s notice.`);
  await expect(page.getByRole('list', { name: 'Documents added' }).getByRole('listitem')).toHaveCount(2);
  await press(page, 'Make a plan');

  // The plan can be changed, and going back finds everything as it was.
  await expect(page.getByRole('heading', { name: `The plan: ${title}` })).toBeFocused();
  await expect(page.getByText('Trap, clause 3.')).toBeVisible();
  // The button is faded while the AI works. Colours are measured once it has come back.
  await expect(page.getByRole('button', { name: 'Write the test' })).toHaveCSS('opacity', '1');
  await noFaults(page);
  await page.getByLabel(/^What should change/).fill('Make it shorter');
  await press(page, 'Write the test');
  await expect(problem(page)).toContainText('Press “Change the plan” first');
  await press(page, 'Change the plan');
  await expect(page.getByText('(This prepared plan has been changed once.)')).toBeVisible();
  await expect(page.getByLabel(/^What should change/)).toHaveValue('');
  await press(page, 'Back to what you asked for');
  await expect(page.getByLabel('What test do you want?')).toHaveValue(title);
  await expect(page.getByRole('list', { name: 'Documents added' }).getByRole('listitem')).toHaveCount(2);
  await press(page, 'Make a plan');
  await press(page, 'Write the test');

  // The draft opens in the preview, and can be changed in words there.
  const contract = page.locator('.canvas-page-mirror');
  await expect(contract).toContainText('Coffee Machine Hire Agreement');
  await expect(contract).toContainText('between Mosswell Example Limited');
  await noFaults(page);
  await page.getByLabel('What should change?').fill('Another first clause');
  await press(page, 'Change it');
  await expect(page.getByRole('status').filter({ hasText: 'Changed the clauses and the twist.' })).toBeVisible();
  await expect(contract).toContainText('(Changed by a prepared answer.)');
  await follow(page, 'Edit by hand');
  await expect(page.getByLabel('Twist')).toHaveValue(/Changed by a prepared answer/);
  await follow(page, `Back to ${title}`);
  await expect(page.getByText('Draft. Companies can’t see it yet.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What the AI said about its draft' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make it live' })).toBeVisible(); // Nothing is missing, but a person decides.

  const kept = await everythingKept();
  expect(kept).toContain(title); // It looked in the right place.
  const log = readFileSync('.data/test-site.log', 'utf8');
  expect(log).toContain('Ready');
  for (const secret of [inPdf, inWord, pasted, inName]) {
    expect(kept).not.toContain(secret);
    expect(log).not.toContain(secret);
    for (const name of filesIn('.data')) expect(`${name} ${readFileSync(name, 'latin1')}`.includes(secret), name).toBe(false);
  }
});

test('what can’t be used is turned away in words, and nothing typed is lost', async ({ page, baseURL }) => {
  await asAdmin(page, baseURL!);
  await press(page, 'Make a plan');
  await expect(problem(page)).toHaveText('Say what test you want, add a document, or do both.');
  const choose = page.getByLabel(/^Drop PDF or Word files/);
  await choose.setInputFiles(file('Old.doc', new Uint8Array([1])));
  await expect(problem(page)).toContainText('“Old.doc” isn’t a PDF or Word (.docx) file.');
  await choose.setInputFiles(file('Big.pdf', new Uint8Array(4 * 1024 * 1024 + 1)));
  await expect(problem(page)).toContainText('up to 4 MB');
  await page.getByLabel('What test do you want?').fill('Lorries');
  await choose.setInputFiles(file('Scan.pdf', pdf([[]])));
  await press(page, 'Make a plan');
  await expect(problem(page)).toContainText('“Scan.pdf” has no words in it that we can read.');
  await page.getByRole('button', { name: 'Take out Scan.pdf' }).click();
  await expect(page.getByLabel('What test do you want?')).toHaveValue('Lorries');

  // Close to the limit still gets through, and so does a dropped file.
  const large = pdf([['Pay monthly, please.']]);
  const padded = Buffer.concat([Buffer.from(large), Buffer.alloc(3.9 * 1024 * 1024, 32)]);
  await choose.setInputFiles({ name: 'Large.pdf', mimeType: 'application/pdf', buffer: padded });
  const dropped = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(['x'], 'Dropped.docx'));
    return data;
  });
  await choose.dispatchEvent('drop', { dataTransfer: dropped });
  await page.getByRole('button', { name: 'Take out Dropped.docx' }).click();
  await press(page, 'Make a plan');
  await expect(page.getByRole('heading', { name: 'The plan: Lorries' })).toBeVisible();
});
