// Working with an AI, in a real browser. The AI's answers are scripted, and nothing here
// reaches a real AI company. The server's side of it is in tests/database/asking.test.ts, and
// what each company can answer is in tests/unit/own-key.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { DocumentObject } from '@adeu/core';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { asSystem } from '../../lib/db.ts';
import { companies, companyList, type CompanyId } from '../../lib/own-ai.ts';
import { currentParagraphs, originalParagraphs } from '../../lib/redline.ts';
import { askedOf, listing, newKey, saying } from '../own-keys.ts';
import { everythingKept } from '../world.ts';
import { button, clickWord, contract, endsIn, fileOf, heading, kept, noFaults, opened, original, press, saved, saving, select, sit, slow } from './sit.ts';

test.describe.configure({ timeout: 120_000 }); // WebKit takes its time to save what was typed.

type Edits = { target_text: string; new_text: string }[];
type Sent = { address: string; key?: string; body: Parameters<typeof askedOf>[0] & { model: string } };
type Reply = { status?: number; body: unknown; wait?: Promise<unknown> };
const usual = 'fireworks'; // The company in every test that isn't about the companies.
const says = (edits: unknown, stop?: string): Reply => ({ body: saying[usual](typeof edits === 'string' ? edits : JSON.stringify({ edits }), stop) });

// Stands in for one of the four companies, and notes what it was sent. Gives each reply in turn.
async function company(id: CompanyId, context: BrowserContext, key: string, ...replies: Reply[]) {
  const sent: Sent[] = [];
  await context.route(`${companies[id].address}**`, async (route) => {
    const request = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': `authorization, content-type${id === 'anthropic' ? ', anthropic-version, anthropic-dangerous-direct-browser-access' : ''}` };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers });
    const given = (await request.allHeaders()).authorization?.replace('Bearer ', '');
    const json = (status: number, body: unknown) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (given !== key) return json(401, { error: { message: `invalid key ${given}` } });
    if (request.method() === 'GET') return json(200, listing(id));
    sent.push({ address: request.url(), key: given, body: request.postDataJSON() });
    const { status = 200, body, wait } = replies[Math.min(sent.length, replies.length) - 1];
    await wait;
    await json(status, body);
  });
  return sent;
}
const usually = (context: BrowserContext, key: string, ...replies: Reply[]) => company(usual, context, key, ...replies);
const log = (id: string) => asSystem(async (db) => (await db.query(`select event, detail from app.work_log where attempt_id = $1 order by id`, [id])).rows);
const instructions = async (id: string) => (await log(id)).filter(({ event }) => event === 'instruction').map(({ detail }) => detail);
const outcomes = async (id: string) => (await instructions(id)).map(({ edits }) => edits.map((e: { outcome: string }) => e.outcome));
const chat = (page: Page) => page.locator('#chat');
async function ask(page: Page, words: string) {
  await page.getByLabel('What should the AI change?').fill(words);
  await press(page, 'Ask the AI');
}
const putIn = async (page: Page, words: string) => { // Done once the box can be typed in again.
  await expect(chat(page).getByRole('listitem').filter({ hasText: words }).first()).toBeVisible();
  await expect(page.locator('#ask')).toBeEditable({ timeout: 30_000 });
};
async function addKey(page: Page, key: string, id: CompanyId = usual) {
  const { name } = companies[id];
  await page.getByLabel('Which company is your key from?').selectOption(name);
  await page.getByLabel(`Your ${name} API key`).fill(key);
  await press(page, 'Test the key');
  await expect(page.getByText(`Your ${name} key works.`)).toBeVisible();
}
const withOwnKey = async (page: Page, id: string) => {
  await asSystem((db) => db.query(`update app.work_log set detail = '{"route": "own key"}' where attempt_id = $1 and event = 'route'`, [id]));
};

for (const { id, name, address: its, models } of companyList) test(`a candidate’s own key from ${name} goes there and can’t be found anywhere else`, async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  const key = newKey(id);
  const secret = key.slice(-36); // The part that no other key has.
  const sent = await company(id, context, key, { body: saying[id](JSON.stringify({ edits: [{ target_text: 'within 14 days', new_text: 'within 30 days' }] })) }, { status: 500, body: { error: { message: `echo ${key}` } } });
  const [toUs, elsewhere, said]: string[][] = [[], [], []];
  page.on('console', (message) => said.push(message.text()));
  page.on('pageerror', (e) => said.push(String(e)));
  page.on('request', async (request) => {
    if (!/^(https?|wss?):/.test(request.url())) return;
    const all = `${request.method()} ${request.url()} ${JSON.stringify(await request.allHeaders().catch(() => ({})))} ${request.postDataBuffer()?.toString('latin1') ?? ''}`;
    if (request.url().startsWith(baseURL!)) toUs.push(all);
    else if (!request.url().startsWith(its)) elsewhere.push(all);
  });
  const { who, address } = await sit(page, baseURL, 'ready');
  await page.goto(`${address}?choose=yes`);
  await page.getByRole('radio', { name: /With your own AI key/ }).check();
  await press(page, 'Continue');
  await expect(heading(page)).toHaveText('Your brief');
  await expect(page.getByText('You chose to work with your own AI key.')).toBeVisible();
  // One that belongs to another company, one that doesn't work, and then one that does.
  const other = Object.values(companies).find((one) => one.id !== id && one.id !== 'fireworks')!;
  const second = companyList.find((one) => one.id !== id); // There may be only one to choose from.
  await page.getByLabel('Which company is your key from?').selectOption(name);
  const box = page.getByLabel(`Your ${name} API key`);
  await box.fill(newKey(other.id));
  await press(page, 'Test the key');
  await expect(page.getByText(`That isn’t an ordinary key from ${name}, so we haven’t sent it anywhere.`)).toBeVisible();
  if (second) {
    await box.fill(`${key}-wrong`);
    // Picking another company empties the box, so that the key can't go there.
    await page.getByLabel('Which company is your key from?').selectOption(second.name);
    await expect(page.getByLabel(`Your ${second.name} API key`)).toHaveValue('');
    await page.getByLabel('Which company is your key from?').selectOption(name);
  }
  await box.fill(`${key}-wrong`);
  await press(page, 'Test the key');
  await expect(page.getByText(`${name} doesn’t accept this key here`)).toBeVisible();
  await expect(box).toHaveValue('');
  await addKey(page, key, id);
  await noFaults(page);
  await expect(page.getByLabel('Model', { exact: true }).getByRole('option')).toHaveText(models.map((model) => model.name));
  await page.getByLabel('Model', { exact: true }).selectOption(models.at(-1)!.name);
  await press(page, 'Begin');
  await expect(chat(page)).toContainText(`Your ${name} key works.`, { timeout: 30_000 });
  await opened(page);
  await page.getByLabel('Policy').check();
  await ask(page, 'Give us 30 days to pay');
  await putIn(page, 'within 30 days');
  await expect(contract(page)).toContainText('30 days of its date'); // Beside the 14, which is crossed out.
  await noFaults(page);
  await ask(page, 'And something else');
  await expect(chat(page)).toContainText('The AI didn’t answer: it gave error 500.');

  // What the company was sent: the material, and nothing about the person or the guide.
  expect(sent[0]).toMatchObject({ key, body: { model: models.at(-1)!.id } });
  const material = askedOf(sent[0].body);
  expect(Object.keys(material).sort()).toEqual(['contract', 'email', 'files', 'instruction']);
  expect(material).toMatchObject({ contract: original.join('\n'), files: [{ name: 'Policy', text: 'secret-file-2' }], instruction: 'Give us 30 days to pay' });
  expect(JSON.stringify(sent)).not.toMatch(/hidden-|trap|decoy|people\.example/i);

  const inPage = () => page.evaluate(async () => JSON.stringify([
    { ...localStorage }, { ...sessionStorage }, document.cookie, location.href, document.documentElement.outerHTML, history.state, await indexedDB.databases?.(),
    [...document.querySelectorAll('input, textarea')].map((e) => (e as HTMLInputElement).value), performance.getEntriesByType('resource').map((e) => e.name)]));
  const onDisk = () => readdirSync('.data/test-files', { recursive: true, encoding: 'utf8' }).filter((file) => file.includes(who.attemptId) && file.endsWith('.docx')).map((file) => readFileSync(`.data/test-files/${file}`, 'latin1'));
  expect(await inPage()).toContain(address); // It was looking in the right place.
  for (const [where, text] of Object.entries({
    page: await inPage(), 'requests to us': toUs.join('\n'), console: said.join('\n'), database: await everythingKept(),
    files: onDisk().join('\n'), log: readFileSync('.data/test-site.log', 'utf8'), storage: JSON.stringify(await context.storageState()) })) {
    expect(text.includes(secret), where).toBe(false);
  }
  expect(toUs.join('\n')).toContain('Give us 30 days to pay');
  expect(elsewhere).toEqual([]); // Nor to any other company.
  expect(await instructions(who.attemptId)).toMatchObject([
    { way: 'own key', model: models.at(-1)!.id, files: ['Policy'], state: 'answered', edits: [{ outcome: 'kept' }] }, { state: 'failed', problem: 'The AI didn’t answer: it gave error 500. You can ask again, or carry on by hand.' }]);

  // A reload forgets it.
  await page.reload();
  await expect(chat(page).getByLabel('Which company is your key from?')).toHaveValue('');
  await expect(chat(page)).toContainText('Give us 30 days to pay');
});

test('the rules name every company and model that has been tried, and the page connects to those companies and nowhere else', async ({ page, context, baseURL }) => {
  const { address } = await sit(page, baseURL, 'invited');
  const outside = ['https://elsewhere.example/', 'https://us.api.fireworks.ai/', 'https://api.mistral.ai/', ...Object.values(companies).filter((one) => !companyList.includes(one)).map(({ address }) => address)];
  for (const url of [...companyList.map((one) => one.address), ...outside]) await context.route(`${url}**`, (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'reached' }));
  await page.goto(address);
  await expect(heading(page)).toHaveText('Before you start');
  for (const { name, models } of companyList) {
    const its = page.getByRole('term').filter({ hasText: name }).locator('+ dd');
    for (const model of models) await expect(its).toContainText(model.name);
  }
  await expect(page.getByRole('term')).toHaveText(companyList.map(({ name }) => name));
  await noFaults(page);
  const reached = await page.evaluate(async (urls) => {
    const script = new Promise((done) => { const s = document.createElement('script'); s.src = 'https://elsewhere.example/x.js'; s.onload = () => done(true); s.onerror = () => done(false); document.head.append(s); });
    return [...await Promise.all(urls.map((url) => fetch(url).then(() => true, () => false))), await script];
  }, [...companyList.map((one) => one.address), ...outside]);
  expect(reached).toEqual([...companyList.map(() => true), ...outside.map(() => false), false]);
});

for (const [what, reply, words] of [
  ['empty', says(''), 'its answer was empty'], ['refused', says('', 'content_filter'), 'it refused to do that'], ['cut short', says('{"edits": [', 'length'), 'its answer was cut short'],
  ['in the wrong shape', says('Certainly!'), 'its answer was in the wrong shape'], ['too busy', { status: 503, body: {} }, 'it is too busy at the moment'],
] as [string, Reply, string][]) test(`an answer that is ${what} is explained, and the work carries on`, async ({ page, context, baseURL }) => {
  const key = newKey(usual);
  await usually(context, key, reply);
  const { who, address } = await sit(page, baseURL, 'running');
  await withOwnKey(page, who.attemptId);
  await page.goto(address);
  await addKey(page, key);
  await opened(page);
  await ask(page, 'Change something');
  await expect(chat(page)).toContainText(`The AI didn’t answer: ${words}. You can ask again, or carry on by hand.`);
  await expect(page.getByLabel('What should the AI change?')).toHaveValue('Change something');
  await select(page, 'one year');
  await page.keyboard.type('two years');
  await saved(page);
  expect(await kept(who.attemptId)).toMatchObject({ words_added: 2, words_deleted: 2 });
  expect(await instructions(who.attemptId)).toMatchObject([{ state: 'failed', edits: [] }]);
});

test('each edit by the AI is counted as kept, changed or thrown out, and nobody’s words are lost', async ({ page, context, baseURL }) => {
  test.setTimeout(240_000);
  const key = newKey(usual);
  let answerNow = () => {};
  const first: Edits = [
    { target_text: 'within 14 days of its date', new_text: 'within 30 days of receiving it' }, // Two changes in the text, one edit.
    { target_text: 'public liability insurance', new_text: 'public and product liability insurance' },
    { target_text: 'within 21 days of being asked', new_text: 'within 10 days of a request' },
    { target_text: 'words that aren’t there', new_text: 'anything' },
    { target_text: 'The Customer', new_text: 'The Buyer' }, // More than once.
  ];
  await usually(context, key, { ...says(first), wait: new Promise<void>((done) => { answerNow = done; }) }, says([{ target_text: 'exclusive jurisdiction', new_text: 'non-exclusive jurisdiction' }]));
  const { who, address } = await sit(page, baseURL, 'running');
  await withOwnKey(page, who.attemptId);
  await page.goto(address);
  await addKey(page, key);
  await opened(page);
  await ask(page, 'Protect the customer');
  await expect(chat(page)).toContainText('The AI is thinking.');
  // Nothing can be typed in the contract while the AI is thinking, or taken out of it.
  await expect(page.getByText('Locked while the AI is thinking')).toBeVisible();
  await noFaults(page);
  await expect(button(page, 'Undo this change')).toBeHidden();
  await clickWord(page, 'year', 2);
  await page.keyboard.type('century');
  await page.keyboard.press('Delete');
  answerNow();
  await putIn(page, 'within 30 days');
  await expect(page.getByText('Locked while the AI is thinking')).toBeHidden();
  await expect(contract(page)).toContainText('lasts for one year');
  await expect(contract(page)).not.toContainText('century');
  await clickWord(page, 'year', 2);
  await page.keyboard.type('decade');
  await expect(contract(page)).toContainText('decade');
  await expect(contract(page)).toContainText('receiving it');
  await expect(chat(page).getByText('This one didn’t go in')).toHaveCount(2);
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'kept', 'kept', 'refused', 'refused']]);

  // Changes the second edit, then asks for something else. The AI's own word doesn't come back.
  await clickWord(page, 'product', 2);
  await page.keyboard.type('professional');
  await ask(page, 'Now the courts');
  await putIn(page, 'non-exclusive jurisdiction');
  await expect(saving(page)).toHaveText('Saved', slow);
  const now = async () => (await currentParagraphs(await fileOf(who.attemptId))).join('\n');
  expect(await now()).toContain('public and professional liability insurance');
  expect(await now()).not.toContain('product');

  // Throws out the third with one press, though it is several changes in the text.
  await clickWord(page, '10');
  await press(page, 'Undo this change');
  await expect(contract(page)).not.toContainText('of a request');
  await saved(page);
  expect(await now()).toContain('within 21 days of being asked.');
  expect(await now()).toContain('one decade.');
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'changed', 'thrown out', 'refused', 'refused'], ['kept']]);

  await press(page, 'Hand in');
  await press(page, 'Hand in now');
  await expect(page.getByText('secret-twist')).toBeVisible({ timeout: 30_000 });
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'changed', 'thrown out', 'refused', 'refused'], ['kept']]);
  // One author throughout, and the original underneath.
  const file = await fileOf(who.attemptId);
  expect(await originalParagraphs(file)).toEqual(original);
  const { element } = await DocumentObject.load(Buffer.from(file));
  const { rows: [{ number }] } = await asSystem((db) => db.query('select number from app.attempt where id = $1', [who.attemptId]));
  expect([...new Set([...element.getElementsByTagName('*')].map((node) => node.getAttribute('w:author')).filter(Boolean))]).toEqual([String(number)]);
});

test('someone working by hand can open the chat later, and our AI answers up to ten times', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await opened(page);
  await expect(chat(page)).toBeHidden();
  await press(page, 'AI chat');
  await page.getByLabel('Which AI').selectOption('Our AI');
  await expect(chat(page)).toContainText('10 of 10 left');
  await noFaults(page);
  await ask(page, 'Tidy up');
  await putIn(page, 'as the prepared answer says');
  await expect(chat(page)).toContainText('9 of 10 left');
  await expect(contract(page)).toContainText('as the prepared answer says');
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'kept', 'kept']]);
  expect((await log(who.attemptId)).filter(({ event }) => event === 'route').map(({ detail }) => detail.route)).toEqual(['by hand', 'house AI']);
  await asSystem((db) => db.query(`insert into app.work_log (attempt_id, event, detail) select $1, 'instruction', '{"way": "house AI", "state": "answered", "instruction": "Again", "files": [], "edits": []}' from generate_series(1, 9)`, [who.attemptId]));
  await page.reload();
  await expect(chat(page)).toContainText('0 of 10 left'); // The last way that was used is open.
  await page.getByLabel('What should the AI change?').fill('Once more');
  await expect(button(page, 'Ask the AI')).toBeDisabled();
});

test('edits that couldn’t be put in wait until they can, and the page closed at the deadline keeps the last save', async ({ page, baseURL }) => {
  const { who, address } = await sit(page, baseURL, 'running');
  await asSystem((db) => db.query(`update app.work_log set detail = '{"route": "house AI"}' where attempt_id = $1`, [who.attemptId]));
  await page.goto(address);
  await opened(page);
  await page.route('**/save', (route) => (route.request().postDataBuffer()?.includes('name="ask"') ? route.abort() : route.continue()));
  await ask(page, 'Tidy up');
  await expect(chat(page)).toContainText('These edits aren’t in the contract yet.');
  await page.unroute('**/save');
  await press(page, 'Put them in');
  await expect(contract(page)).toContainText('as the prepared answer says', { timeout: 30_000 });
  await expect(saving(page)).toHaveText('Saved', slow);
  await page.close();
  await endsIn(who.attemptId, -60);
  await asSystem((db) => db.query('select app.settle(a) from app.attempt a where id = $1', [who.attemptId]));
  expect(await kept(who.attemptId)).toMatchObject({ state: 'twist' });
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'kept', 'kept']]);
});

test('throwing out an edit by the AI brings back the words that were there before it', async ({ page, context, baseURL }) => {
  test.setTimeout(180_000);
  const key = newKey(usual);
  await usually(context, key, says([{ target_text: 'within 45 days', new_text: 'within 60 days' }]), says([{ target_text: 'within 60 days', new_text: 'within 90 days' }]));
  const { who, address } = await sit(page, baseURL, 'running');
  await withOwnKey(page, who.attemptId);
  await page.goto(address);
  await addKey(page, key);
  await opened(page);
  const clause = async () => (await currentParagraphs(await fileOf(who.attemptId))).find((words) => words.startsWith('5.'));
  const reads = (days: string) => `5. Payment. The Supplier will send an account at the end of each month. The Customer will pay each invoice within ${days} days of its date.`;
  await clickWord(page, '14', 2);
  await page.keyboard.type('45');
  await ask(page, 'Make it 60');
  await expect(contract(page)).toContainText('60 days', { timeout: 30_000 });
  await putIn(page, 'within 60 days');
  // Something else in the same clause, which the editor then saves in its own way.
  await clickWord(page, 'invoice', 2);
  await page.keyboard.type('account');
  await saved(page);
  expect(await outcomes(who.attemptId)).toEqual([['kept']]);
  await ask(page, 'Make it 90');
  await expect(contract(page)).toContainText('90 days', { timeout: 30_000 });
  await putIn(page, 'within 90 days');
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await outcomes(who.attemptId)).toEqual([['thrown out'], ['kept']]);

  await clickWord(page, '90');
  await press(page, 'Undo this change');
  await expect(contract(page)).toContainText('60 days');
  await saved(page);
  expect(await clause()).toBe(reads('60'));
  expect(await outcomes(who.attemptId)).toEqual([['kept'], ['thrown out']]);
  await page.reload(); // What to put back is still known.
  await opened(page);
  await clickWord(page, '60');
  await press(page, 'Undo this change');
  await expect(contract(page)).toContainText('45 days');
  await saved(page);
  expect(await clause()).toBe(reads('45'));
  expect(await outcomes(who.attemptId)).toEqual([['thrown out'], ['thrown out']]);
  expect(await originalParagraphs(await fileOf(who.attemptId))).toEqual(original);
});

test('a save while the contract is being swapped leaves the editor alone', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const { who, address } = await sit(page, baseURL, 'running');
  await asSystem((db) => db.query(`update app.work_log set detail = '{"route": "house AI"}' where attempt_id = $1`, [who.attemptId]));
  await page.goto(address);
  await opened(page);
  // The new version takes longer to arrive than the page waits before it saves.
  let arrive = () => {};
  await page.route('**/contract', async (route) => { await new Promise<void>((done) => { arrive = done; }); await route.continue(); });
  await ask(page, 'Tidy up');
  await expect(chat(page)).toContainText('Putting the edits into the contract');
  await expect(async () => expect(await outcomes(who.attemptId)).toEqual([['kept', 'kept', 'kept']])).toPass();
  const next = page.waitForRequest('**/save');
  await press(page, 'Your reply');
  await page.getByLabel('Your reply to the sales manager').fill('Typed meanwhile');
  const sent = (await next).postDataBuffer()!.toString('latin1');
  expect(sent).toContain('Typed meanwhile');
  expect(sent).not.toContain('name="contract"');
  arrive();
  await page.getByRole('tab', { name: 'Contract' }).click();
  await expect(contract(page)).toContainText('as the prepared answer says', { timeout: 30_000 });
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'kept', 'kept']]);
});

test('a dropped line loses neither an answer nor an instruction', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const { who, address } = await sit(page, baseURL, 'running');
  await asSystem((db) => db.query(`update app.work_log set detail = '{"route": "house AI"}' where attempt_id = $1`, [who.attemptId]));
  await page.goto(address);
  await opened(page);
  // The instruction never arrives.
  await page.route('**/ask', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
  await ask(page, 'Tidy up');
  await expect(chat(page)).toContainText('the AI hasn’t been asked', { timeout: 30_000 });
  await expect(chat(page)).toContainText('10 of 10 left');
  await page.unroute('**/ask');
  // It arrives, and the answer is lost on its way back. So is the answer to the save that puts the edits in.
  await page.route('**/ask', async (route) => { if (route.request().method() !== 'POST') return route.continue(); await route.fetch(); await route.abort(); });
  await page.route('**/save', async (route) => { if (!route.request().postDataBuffer()?.includes('name="ask"')) return route.continue(); await route.fetch(); await route.abort(); });
  await press(page, 'Ask the AI');
  await expect(chat(page)).toContainText('These edits aren’t in the contract yet.', { timeout: 30_000 });
  await expect(chat(page)).toContainText('9 of 10 left');
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await outcomes(who.attemptId)).toEqual([[undefined, undefined, undefined]]); // Never seen, so not thrown out.
  await page.unroute('**/ask');
  await page.unroute('**/save');
  await press(page, 'Put them in');
  await expect(contract(page)).toContainText('as the prepared answer says', { timeout: 30_000 });
  await expect(saving(page)).toHaveText('Saved', slow);
  expect(await outcomes(who.attemptId)).toEqual([['kept', 'kept', 'kept']]);
});

test('a page that is opened again waits for the answer, and an own-key instruction is recorded before it is sent', async ({ page, context, baseURL }) => {
  test.setTimeout(120_000);
  const { who, address } = await sit(page, baseURL, 'running');
  const { rows: [{ id }] } = await asSystem((db) => db.query(`insert into app.work_log (attempt_id, event, detail) values ($1, 'instruction', '{"way": "house AI", "state": "waiting", "instruction": "Tidy up", "files": [], "edits": []}') returning id`, [who.attemptId]));
  await asSystem((db) => db.query(`update app.work_log set detail = '{"route": "house AI"}' where attempt_id = $1 and event = 'route'`, [who.attemptId]));
  await page.goto(address);
  await opened(page);
  await expect(chat(page)).toContainText('The AI is still thinking.'); // The contract is open: these edits will wait.
  await asSystem((db) => db.query(`update app.work_log set detail = detail || '{"state": "answered", "problem": "", "edits": [{"target_text": "one year", "new_text": "two years"}]}' where id = $1`, [id]));
  await press(page, 'Put them in');
  await expect(contract(page)).toContainText('two', { timeout: 30_000 });
  await expect(page.locator('#ask')).toBeEditable({ timeout: 30_000 });

  const key = newKey(usual);
  const sent = await usually(context, key, { ...says([]), wait: new Promise(() => {}) });
  await page.getByLabel('Which AI').selectOption('Your own AI key');
  await addKey(page, key);
  await ask(page, 'My own instruction');
  await expect.poll(() => sent.length).toBe(1);
  await page.close();
  expect(await instructions(who.attemptId)).toMatchObject([{ way: 'house AI' }, { way: 'own key', instruction: 'My own instruction', state: 'waiting' }]);
});

test('the chat can be made wider, and the contract shrinks to fit beside it', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1700, height: 768 });
  const { address } = await sit(page, baseURL, 'running');
  await page.goto(address);
  await opened(page);
  const size = page.getByRole('button', { name: /^Zoom/ });
  const line = page.getByRole('separator', { name: 'Width of the AI chat' });
  const chatWide = async () => Math.round((await page.locator('#chat').boundingBox())!.width);
  const cutOff = () => page.locator('.docx-editor__scroll-container').evaluate((e) => e.scrollWidth - e.clientWidth);
  const drag = async (by: number) => {
    let [x, y] = [0, 0];
    // Like a person, presses only once the line has noticed the mouse. Looks for the line again on each try:
    // for an instant after the files fold away, it is 55 pixels from where it settles, and nobody sees that.
    await expect(async () => {
      const box = (await line.boundingBox())!;
      [x, y] = [box.x, box.y + box.height / 4];
      await page.mouse.move(x + 30, y);
      await page.mouse.move(x, y);
      await expect(line).toHaveAttribute('data-separator', 'hover', { timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await page.mouse.down();
    await expect(line).toHaveAttribute('data-separator', 'active');
    await page.mouse.move(x + by, y, { steps: 10 });
    await page.mouse.up();
  };
  await expect(line).toBeHidden(); // By hand, there is no chat to begin with.
  await press(page, 'AI chat');
  await expect.poll(chatWide).toBe(300);
  await page.getByRole('button', { name: 'Files and writing' }).click(); // Folds the files away.
  await expect(size).toHaveText('Zoom 125%');

  await drag(400);
  await expect.poll(chatWide).toBeGreaterThan(690);
  await expect(size).toHaveText('Zoom 110%');
  await expect.poll(cutOff).toBeLessThanOrEqual(1);
  // It never takes more than half, and never takes the contract's place.
  await drag(900);
  await expect.poll(chatWide).toBeLessThanOrEqual(828);
  await expect.poll(cutOff).toBeLessThanOrEqual(1);
  await noFaults(page);

  // A size that someone chose stays, unless the page would no longer fit beside the chat.
  await drag(-400);
  await press(page, 'Larger');
  await press(page, 'Larger');
  await expect(size).toHaveText(/Zoom 1[57]5?0?%/);
  await drag(300);
  await expect.poll(cutOff).toBeLessThanOrEqual(1);
  for (let i = 0; i < 2; i++) await press(page, 'Smaller');
  const small = await size.textContent();
  await drag(-300);
  await expect(size).toHaveText(small!);

  // By keyboard, and it opens again as it was.
  const before = await chatWide();
  await line.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(chatWide).toBeGreaterThan(before);
  const now = await chatWide();
  await press(page, 'AI chat');
  await expect(line).toBeHidden();
  await press(page, 'AI chat');
  await expect.poll(chatWide).toBe(now);
});

test('someone can stop waiting for the AI, and its edits then wait for them', async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 1700, height: 768 }); // Room for the reply too.
  const key = newKey(usual);
  let answerNow = () => {};
  const late: Edits = [{ target_text: 'lasts for one year', new_text: 'lasts for two years' }, { target_text: 'within 14 days of its date', new_text: 'within 30 days of receiving it' }];
  await usually(context, key, { ...says(late), wait: new Promise<void>((done) => { answerNow = done; }) });
  const { who, address } = await sit(page, baseURL, 'running');
  await withOwnKey(page, who.attemptId);
  await page.goto(address);
  await addKey(page, key);
  await opened(page);
  await ask(page, 'Protect the customer');
  await expect(page.getByText('Locked while the AI is thinking')).toBeVisible();
  await page.getByLabel('Your reply to the sales manager').fill('Written while the AI was thinking');
  await press(page, 'Stop waiting');
  await expect(page.getByText('Locked while the AI is thinking')).toBeHidden();
  await expect(chat(page)).toContainText('Its edits will wait here for you.');
  await clickWord(page, 'year', 2);
  await page.keyboard.type('decade');
  answerNow();
  await expect(chat(page)).toContainText('These edits aren’t in the contract yet.');
  await expect(contract(page)).not.toContainText('receiving it');
  await expect(saving(page)).toHaveText('Saved', slow);
  await press(page, 'Put them in');
  await expect(contract(page)).toContainText('receiving it', { timeout: 30_000 });
  await expect(saving(page)).toHaveText('Saved', slow);
  // The clause that the candidate had changed is still theirs.
  expect((await currentParagraphs(await fileOf(who.attemptId))).join()).toContain('lasts for one decade.');
  expect(await outcomes(who.attemptId)).toEqual([['refused', 'kept']]);
  expect(await kept(who.attemptId)).toMatchObject({ reply: 'Written while the AI was thinking' });
});
