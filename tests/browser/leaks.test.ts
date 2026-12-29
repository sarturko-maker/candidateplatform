// Nothing about how a test is marked may reach a candidate. Every part of every
// made-up test holds a word that gives it away (see newVersion in tests/world.ts).
// These tests search everything that is sent to the browser for those words.
import { inflateRawSync } from 'node:zlib';
import { expect, test, type Page, type Response } from '@playwright/test';
import { newWorld, sessionFor, states, type Someone, type State } from '../world.ts';
import { addressOf, pages } from './pages.ts';

// What is inside a Word file, which is a zip.
function unzip(file: Buffer) {
  let text = '';
  const end = file.lastIndexOf('PK\x05\x06', undefined, 'latin1');
  for (let i = file.readUInt16LE(end + 10), at = file.readUInt32LE(end + 16); i; i--) {
    const [size, name, extra, note] = [file.readUInt32LE(at + 20), ...[28, 30, 32].map((n) => file.readUInt16LE(at + n))];
    const local = file.readUInt32LE(at + 42);
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
    const packed = file.subarray(start, start + size);
    text += file.toString('utf8', at + 46, at + 46 + name) + (file.readUInt16LE(at + 10) ? inflateRawSync(packed) : packed);
    at += 46 + name + extra + note;
  }
  return text;
}

const readable = (headers: Record<string, string>, body: Buffer) =>
  JSON.stringify(headers) + (body.subarray(0, 2).toString() === 'PK' ? unzip(body) : body.toString());

// Collects everything the site sends. Files under /_next/static are part of the
// build, which is the same for everyone and is made without the database.
function listen(page: Page) {
  const sent: Promise<string>[] = [];
  const hear = async (response: Response) => {
    const headers = await response.allHeaders();
    const moved = response.status() >= 300 && response.status() < 400; // It has no body.
    return `${response.url()} ${readable(headers, moved ? Buffer.alloc(0) : await response.body())}`;
  };
  page.on('response', (response) => {
    if (!new URL(response.url()).pathname.startsWith('/_next/static/') && response.url().startsWith('http')) sent.push(hear(response));
  });
  return async () => {
    await page.waitForLoadState('networkidle');
    return (await Promise.all(sent)).join('\n');
  };
}
const signInAs = async (page: Page, person: Someone, baseURL: string) =>
  page.context().addCookies([{ ...(await sessionFor(person)), url: baseURL }]);

const markers = (text: string) => [...new Set(text.match(/(hidden|secret|shown)-[a-z0-9-]+/gi))].sort();
const names = (text: string) => [...new Set(text.match(/Name\d+x/g))];

// What a candidate is given of their own test at each stage, and nothing more.
const main = ['secret-clause-1', 'secret-clause-2', 'secret-client', 'secret-contract', 'secret-email', 'secret-file-1', 'secret-file-2', 'secret-file-3', 'secret-reply'];
const given: Partial<Record<State, string[]>> = { ready: ['secret-client'], running: main, twist: [...main, 'secret-twist'] };

for (const state of states) test(`a candidate at "${state}" is sent only that stage of their own test`, async ({ page, baseURL }) => {
  const { a } = await newWorld();
  const person = a.candidates[state];
  await signInAs(page, person, baseURL!);
  const heard = listen(page);
  await page.goto(`/candidate/${person.attemptId}`);
  if (state === 'running' || state === 'twist') {
    await page.getByRole('tab', { name: 'Contract' }).click();
    await expect(page.locator('.canvas-page-mirror')).toContainText('secret-clause-1', { timeout: 30_000 });
  } else if (state === 'ready') await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('body').innerText()).not.toMatch(/\b(trap|decoy)/i);
  const sent = await heard();
  expect(markers(sent)).toEqual(given[state] ?? []);
  expect(names(sent).length).toBe(given[state]?.includes('secret-email') ? 1 : 0); // Their own name for the other side, and not the list.
  expect(sent).not.toMatch(/\{other side\}|\b(trap|decoy)/i);
});

// One test for each stage, so that they can run side by side.
for (const state of states) test(`a candidate at "${state}" is sent nothing about a test, at any other address`, async ({ page, request, baseURL }) => {
  const world = await newWorld();
  const person = world.a.candidates[state];
  const cookie = `session=${(await sessionFor(person)).value}`;
  await signInAs(page, person, baseURL!);
  const heard = listen(page);
  for (const [pattern, allowed] of Object.entries(pages)) {
    const address = addressOf(pattern, world);
    const response = await request.get(address, { headers: { cookie }, maxRedirects: 0 });
    expect(markers(readable(response.headers(), await response.body())), pattern).toEqual([]);
    // In a real browser too, because a page can go on to ask for more.
    if (allowed.includes('candidate')) {
      await page.goto(address);
      await heard();
    }
  }
  await page.goto('/candidate');
  expect(await page.locator('body').innerText()).not.toMatch(/\b(trap|decoy)/i);
  const sent = await heard();
  expect(sent).toContain('/candidate'); // It was listening.
  expect(markers(sent)).toEqual([]);
});

test('the preview sends what a candidate may have, a stage at a time, and nothing else', async ({ page, baseURL }) => {
  const world = await newWorld();
  await signInAs(page, world.admin, baseURL!);
  const start = ['secret-clause-1', 'secret-clause-2', 'secret-client', 'secret-contract', 'secret-email',
    'secret-file-1', 'secret-file-2', 'secret-file-3'];
  for (const id of [world.a.versionId, world.draftId]) {
    const heard = listen(page);
    await page.goto(`/tests/${id}/preview`);
    await expect(page.getByRole('status').filter({ hasText: 'The contract fits on one page.' })).toBeVisible();
    const first = await heard();
    expect(markers(first)).toEqual(start);
    expect(names(first)).toHaveLength(1); // One name for the other side, and not the list.
    expect(first).not.toMatch(/\{other side\}/i);
    expect(first).not.toMatch(/\b(trap|decoy)/i);
    page.removeAllListeners('response');

    const heardNext = listen(page);
    await page.goto(`/tests/${id}/preview/twist`);
    const second = await heardNext();
    expect(markers(second)).toEqual(['secret-twist']);
    expect(names(second)).toEqual(names(first));
    page.removeAllListeners('response');
  }
});

test('a demo or a template sends nothing about marking, and no name from its list', async ({ page, baseURL }) => {
  const world = await newWorld();
  for (const [address, word] of [[`/demos/${world.demoId}`, 'open'], [`/company/templates/${world.a.versionId}`, 'secret']]) {
    if (word === 'secret') await signInAs(page, world.b.team[0], baseURL!); // Approved, with no role that uses it.
    const heard = listen(page);
    await page.goto(address);
    for (const [tab, words] of [['Email', 'email'], ['Files', 'file-1'], ['The twist', 'twist'], ['Contract', 'clause-1']]) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('tabpanel', { name: tab })).toContainText(`${word}-${words}`); // By name, because the last one takes a moment to go.
    }
    const sent = await heard();
    expect(sent).not.toMatch(/hidden-|Name\d+x|\{other side\}|\b(trap|decoy)/i);
    page.removeAllListeners('response');
  }
});

test('the search finds what it looks for', async ({ page, baseURL }) => {
  const world = await newWorld();
  await signInAs(page, world.admin, baseURL!);
  const heard = listen(page);
  await page.goto(`/tests/${world.a.versionId}/guide`);
  expect(markers(await heard())).toEqual(expect.arrayContaining(['hidden-model-answer', 'hidden-reply-weak', 'hidden-trap-what', 'hidden-decoy-what']));
});
