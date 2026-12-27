import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the home page says what the site is for, and its button works', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/contracts lawyer/);
  await page.getByRole('link', { name: 'How it works' }).click();
  await expect(page).toHaveURL('/#how-it-works');
  await expect(page.getByRole('region', { name: 'How it works' })).toBeInViewport();
});

test('the button can be reached by keyboard and shows an outline', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('link', { name: 'How it works' });
  const shadow = () => button.evaluate((el) => getComputedStyle(el).boxShadow);
  const before = await shadow();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await expect.poll(shadow).not.toBe(before);
});

test('the home page has no serious accessibility fault', async ({ page }) => {
  await page.goto('/');
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
