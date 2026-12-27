import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the home page says what the site is for, and its button works', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/contracts lawyer/);
  // The steps must not be on show already, or the button seems to do nothing.
  await expect(page.getByText('You invite a candidate by email.')).toHaveCount(0);
  await page.getByRole('link', { name: 'How it works' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How it works');
  await expect(page.getByText('You invite a candidate by email.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to the home page' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/contracts lawyer/);
});

test('the button can be reached by keyboard and shows an outline', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('link', { name: 'How it works' });
  const shadow = () => button.evaluate((el) => getComputedStyle(el).boxShadow);
  const before = await shadow();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await expect.poll(shadow).not.toBe(before);
});

for (const path of ['/', '/how-it-works']) test(`${path} has no serious accessibility fault`, async ({ page }) => {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
