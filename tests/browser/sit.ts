// Sitting a test in a real browser: what the tests of it share.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { paragraphs } from '../../lib/contract.ts';
import { asSystem } from '../../lib/db.ts';
import { get } from '../../lib/files.ts';
import { sampleContract } from '../../lib/sample-contract.ts';
import { newWorld, sessionFor, type Someone, type State } from '../world.ts';

export const original = paragraphs(sampleContract);
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const press = (page: Page, name: string) => button(page, name).click();
export const heading = (page: Page) => page.getByRole('heading', { level: 1 });
export const contract = (page: Page) => page.locator('.canvas-page-mirror');
export const saving = (page: Page) => page.locator('header').getByText(/^(Saved|Saving…)$/);
export const slow = { timeout: 90_000 }; // WebKit on GitHub's computers falls behind while a test types.
export const saved = async (page: Page) => { await expect(saving(page)).toHaveText('Saving…'); await expect(saving(page)).toHaveText('Saved', slow); };
export const signInAs = async (page: Page, person: Someone, baseURL?: string) => page.context().addCookies([{ ...(await sessionFor(person)), url: baseURL! }]);

// A candidate whose test has the sample contract, with their address.
export async function sit(page: Page, baseURL: string | undefined, state: State) {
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
export const kept = (id: string) => asSystem(async (db) => (await db.query(
  `select a.state, s.*, (select json_agg(json_build_array(event, detail->>'clause') order by w.id) from app.work_log w where w.attempt_id = a.id) as log
   from app.attempt a join app.answer s on s.attempt_id = a.id where a.id = $1`, [id])).rows[0]);
export const fileOf = async (id: string) => (await get(`attempt/${id}/contract.docx`))!;
export const endsIn = (id: string, seconds: number, which = 'main_ends_at') => asSystem((db) =>
  db.query(`update app.attempt set ${which} = now() + $2 * interval '1 second' where id = $1`, [id, seconds]));
export async function opened(page: Page) {
  await page.getByRole('tab', { name: 'Contract' }).click();
  await expect(contract(page)).toContainText('Plant Care Agreement', { timeout: 30_000 });
}

// Where some words are on the page, so that the mouse can go there.
export async function spot(page: Page, words: string, end: 'start' | 'end') {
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
export async function select(page: Page, from: string, to = from) {
  await spot(page, to, 'end'); // Scrolls to it first, so that neither end moves afterwards.
  const [a, b] = [await spot(page, from, 'start'), await spot(page, to, 'end')];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}
// Clicks the middle of a word. The text that `spot` measures is a few pixels off from what is drawn,
// so this is surer than aiming at its first and last letters.
export async function clickWord(page: Page, word: string, clicks = 1) {
  const [a, b] = [await spot(page, word, 'start'), await spot(page, word, 'end')];
  await page.mouse.click((a.x + b.x) / 2, a.y, { clickCount: clicks });
}
export const noFaults = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html}`))).toEqual([]);
};
