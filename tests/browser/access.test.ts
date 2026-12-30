// Every kind of person, and someone signed out, against every page and file.
import { readdirSync } from 'node:fs';
import { DocumentObject } from '@adeu/core';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { writeContract } from '../../lib/contract.ts';
import { asSystem } from '../../lib/db.ts';
import { link, put } from '../../lib/files.ts';
import { sampleContract } from '../../lib/sample-contract.ts';
import { newWorld, sessionFor, states, type Someone } from '../world.ts';
import { addressOf, others, pages, viewers, type Viewer, type World } from './pages.ts';

test('pages.ts covers every address on the site', () => {
  const found = readdirSync('app', { recursive: true, encoding: 'utf8' })
    .filter((file) => /(^|\/)(page\.tsx|route\.ts)$/.test(file))
    .map((file) => `/${file.replace(/\/?(page\.tsx|route\.ts)$/, '')}`);
  expect(found.sort()).toEqual([...Object.keys(pages), ...others].sort());
});

async function newSetting() {
  const world = await newWorld();
  const people: Partial<Record<Viewer, Someone>> = {
    candidate: world.a.candidates.done, 'company a': world.a.team[1], 'company b': world.b.team[1],
    'new company': world.fresh.team[0], admin: world.admin,
  };
  const cookies = { 'forged cookie': 'session=made-up' } as Record<Viewer, string>;
  for (const [viewer, person] of Object.entries(people)) {
    cookies[viewer as Viewer] = `session=${(await sessionFor(person)).value}`;
  }
  const as = (viewer: Viewer) => (cookies[viewer] ? { cookie: cookies[viewer] } : {}) as Record<string, string>;
  return { world, as };
}
const open = (request: APIRequestContext, address: string, headers: Record<string, string>) =>
  request.get(address, { headers, maxRedirects: 0 });

test('each person can open their own pages and nobody else’s', async ({ request }) => {
  const { world, as } = await newSetting();
  const homes: Record<string, string> = { candidate: '/candidate', 'company a': '/company', 'company b': '/company', 'new company': '/company', admin: '/admin' };
  for (const [pattern, allowed] of Object.entries(pages)) {
    const address = addressOf(pattern, world);
    for (const viewer of viewers) {
      const response = await open(request, address, as(viewer));
      const home = pattern === '/sign-in' ? homes[viewer] : undefined;
      const signedOut = viewer === 'signed out' || viewer === 'forged cookie';
      const expected = allowed.includes(viewer) ? 200 : home || signedOut ? 307 : 404;
      expect(response.status(), `${viewer} at ${pattern}`).toBe(expected);
      if (expected === 307) expect(response.headers().location).toBe(home ?? '/sign-in');
      if (!allowed.includes(viewer)) {
        const body = await response.text();
        for (const secret of [world.a.jobTitle, world.a.team[0].email]) expect(body).not.toContain(secret);
        expect(body).not.toMatch(/(secret|hidden)-/);
      }
    }
  }
});

test('a company can’t open a test that isn’t its own, by any address', async ({ request }) => {
  const { world, as } = await newSetting();
  const parts = Object.keys(pages).filter((pattern) => pattern.startsWith('/tests/[id]') && !pattern.includes('[item]'));
  for (const [id, trapId] of [[world.draftId, world.draftTrapId], [world.a.versionId, world.a.trapId], [world.b.own.draftId, world.b.own.draftTrapId]]) {
    const theirs = [...parts.map((part) => part.replace('[id]', id)), `/tests/${id}/guide/${trapId}`];
    for (const address of [...theirs, `/tests/${world.a.own.draftId}/guide/${trapId}`]) {
      const response = await open(request, address, as('company a'));
      expect(response.status(), address).toBe(404);
      expect(await response.text()).not.toMatch(/(secret|hidden)-/);
    }
    for (const address of theirs) expect((await open(request, address, as('admin'))).status(), address).toBe(200);
  }
});

test('a page never sends the contents of a test, or another company’s names', async ({ request }) => {
  const { world, as } = await newSetting();
  for (const address of ['/company', '/tests', '/company/team', '/company/roles/new', '/company/templates', `/company/roles/${world.a.roleId}`]) {
    const body = await (await open(request, address, as('company a'))).text();
    expect(body).not.toMatch(/(secret|hidden)-/);
    for (const theirs of [world.b.jobTitle, world.b.team[0].email, world.b.candidates.done.email]) expect(body).not.toContain(theirs);
  }
});

test('a file opens only for the company it belongs to, even with the exact link', async ({ request }) => {
  const { world, as } = await newSetting();
  for (const state of ['running', 'done'] as const) {
    const name = `attempt/${world.a.candidates[state].attemptId}/contract.docx`;
    await put(name, new TextEncoder().encode('a made-up file'));
    const address = await link(name);
    for (const viewer of viewers) {
      const response = await open(request, address, as(viewer));
      const allowed = viewer === 'company a' && state === 'done'; // Nobody sees an answer before it is in.
      expect(response.status(), `${viewer}, ${state}`).toBe(allowed ? 200 : 404);
      expect((await response.text()).includes('made-up file')).toBe(allowed);
    }
  }
  // Being allowed to see the file isn't enough either. The link has to be a real one.
  const name = `attempt/${world.a.candidates.done.attemptId}/contract.docx`;
  const forged = `/files?${new URLSearchParams({ name, until: '9999999999999', signature: 'x' })}`;
  expect((await open(request, forged, as('company a'))).status()).toBe(404);
});

test('a result opens only for the company it belongs to, once the answer is in', async ({ request }) => {
  const { world, as } = await newSetting();
  for (const state of states) for (const viewer of viewers) {
    const page = `/company/results/${world.a.candidates[state].attemptId}`;
    const allowed = viewer === 'company a' && state === 'done';
    const wrong = viewer === 'signed out' || viewer === 'forged cookie' ? 307 : 404;
    for (const part of ['', '/contract']) {
      const response = await open(request, page + part, as(viewer));
      expect(response.status(), `${viewer} at ${state} ${part}`).toBe(allowed ? 200 : wrong);
      if (!allowed) expect(await response.text()).not.toMatch(/(secret|hidden)-/);
    }
    const asked = await request.post(`${page}/account`, { headers: as(viewer), maxRedirects: 0 });
    expect(asked.status(), `${viewer} asking for the account at ${state}`).toBe(allowed ? 200 : wrong);
    if (!allowed) expect(await asked.text()).not.toMatch(/(secret|hidden)-/);
  }
});

test('a candidate’s test opens only for them, and each part of it only at its stage', async ({ request }) => {
  const { world, as } = await newSetting();
  const save = { part: 'main', page: crypto.randomUUID(), base: '0', turn: '1', words: 'Not mine', last: 'pressed' };
  for (const state of states) {
    const who = world.a.candidates[state];
    const own = { cookie: `session=${(await sessionFor(who)).value}` };
    const page = `/candidate/${who.attemptId}`;
    const before = state === 'invited' || state === 'ready';
    const open_ = { '': state !== 'deleted', '/practice': before, '/practice/contract': before, '/contract': state === 'running' || state === 'twist' };
    for (const [part, allowed] of Object.entries(open_)) {
      expect((await open(request, page + part, own)).status(), `${state} ${part}`).toBe(allowed ? 200 : 404);
      for (const viewer of viewers) {
        if (viewer === 'candidate' && state === 'done') continue; // That is this person.
        const response = await open(request, page + part, as(viewer));
        expect(response.status(), `${viewer} at ${state} ${part}`).toBe(viewer === 'signed out' || viewer === 'forged cookie' ? 307 : 404);
        expect(await response.text()).not.toMatch(/(secret|hidden)-/);
      }
    }
    for (const viewer of viewers) {
      const response = await request.post(`${page}/save`, { headers: as(viewer), multipart: save, maxRedirects: 0 });
      if (viewer === 'candidate') expect(await response.json()).toMatchObject({ result: 'late' });
      else expect(response.ok(), `${viewer} saving at ${state}`).toBe(false);
      const asked = await request.post(`${page}/ask`, { headers: as(viewer), data: { way: 'house AI', instruction: 'Not mine', files: [] }, maxRedirects: 0 });
      if (viewer === 'candidate') expect(await asked.json()).toEqual({ over: true });
      else expect(asked.ok(), `${viewer} asking the AI at ${state}`).toBe(false);
      const told = await request.post(`${page}/opened`, { headers: as(viewer), data: { file: 'Policy' }, maxRedirects: 0 });
      expect(told.status(), `${viewer} opening a file at ${state}`).not.toBe(204);
      const looked = await request.get(`${page}/ask`, { headers: as(viewer), maxRedirects: 0 });
      expect(looked.ok() ? await looked.json() : { asks: [] }, `${viewer} looking at the chat at ${state}`).toMatchObject({ asks: [] });
    }
  }
  const { rows } = await asSystem((db) => db.query(`select from app.answer where reply = 'Not mine' union all select from app.work_log where detail->>'instruction' = 'Not mine' or event = 'file'`));
  expect(rows).toEqual([]);

  // The closing day shuts it, for practice too.
  await asSystem((db) => db.query('update app.role set closes_on = current_date - 2 where id = $1', [world.a.roleId]));
  const late = world.a.candidates.ready;
  const own = { cookie: `session=${(await sessionFor(late)).value}` };
  expect(await (await open(request, `/candidate/${late.attemptId}`, own)).text()).toContain('This test has closed');
  expect((await open(request, `/candidate/${late.attemptId}/practice`, own)).status()).toBe(404);
});

test('a save that isn’t made properly is refused, and changes nothing', async ({ request, baseURL }) => {
  const { world } = await newSetting();
  const who = world.a.candidates.running;
  const headers = { cookie: `session=${(await sessionFor(who)).value}` };
  const good = { part: 'main', page: crypto.randomUUID(), base: '0', turn: '1', words: 'mine' };
  const file = (buffer: Buffer) => ({ name: 'blob', mimeType: 'application/octet-stream', buffer });
  const post = (multipart: Record<string, string | ReturnType<typeof file>>) => request.post(`/candidate/${who.attemptId}/save`, { headers, multipart });
  for (const wrong of [{ page: 'x' }, { base: '-1' }, { turn: '' }, { words: 'x'.repeat(20_001) }, { revisions: '{' }, { comments: '{}' },
    { contract: file(Buffer.from('hello')) }, { contract: file(Buffer.concat([Buffer.from('PK'), Buffer.alloc(1024 * 1024)])) }, { words: 'x'.repeat(5 * 1024 * 1024) }]) {
    expect((await post({ ...good, ...wrong } as typeof good)).status(), Object.keys(wrong)[0]).toBe(400);
  }
  // A Word file that the editor can't have made.
  const doc = await DocumentObject.load(Buffer.from(await writeContract(sampleContract)));
  let p = doc.element.getElementsByTagName('w:p')[0];
  for (let i = 0; i < 5; i++) p = p.appendChild(p.ownerDocument!.createElement('w:p'));
  expect((await post({ ...good, contract: file(Buffer.from(await doc.save())) })).status()).toBe(400);
  // One that doesn't say how long it is, and never seems to end.
  let sent = 0;
  const body = new ReadableStream({ pull(to) { if (sent++ > 200) to.close(); else to.enqueue(new Uint8Array(64 * 1024)); } });
  const endless = await fetch(`${baseURL}/candidate/${who.attemptId}/save`, { method: 'POST', body, duplex: 'half',
    headers: { ...headers, 'content-type': 'multipart/form-data; boundary=x' } } as RequestInit).then((r) => r.status, () => 400);
  expect(endless).toBe(400);
  expect((await request.post('/candidate/made-up/save', { headers, multipart: good })).status()).toBe(404);
  const own = { way: 'own key', instruction: 'mine', files: [], model: 'made-up' };
  const answered = { way: 'own key', ask: 1, why: '', edits: [] };
  for (const wrong of [{ way: 'by hand' }, { instruction: ' ' }, { instruction: 'x'.repeat(4001) }, { files: 'Policy' }, { model: null }]) {
    expect((await request.post(`/candidate/${who.attemptId}/ask`, { headers, data: { ...own, ...wrong } })).status(), JSON.stringify(wrong).slice(0, 60)).toBe(400);
  }
  for (const wrong of [{ ask: 'one' }, { edits: [{ target_text: 1 }] }, { edits: Array(41).fill({ target_text: 'a', new_text: 'b' }) }, { why: 'x'.repeat(201) }]) {
    expect((await request.post(`/candidate/${who.attemptId}/ask`, { headers, data: { ...answered, ...wrong } })).status(), JSON.stringify(wrong).slice(0, 60)).toBe(400);
  }
  expect(await (await post(good)).json()).toMatchObject({ result: 'saved' });
});

// Stops a form on its way to the server, so that it can be sent again as someone else.
async function capture(page: Page, press: () => Promise<void>) {
  const caught = new Promise<{ url: string; headers: Record<string, string>; data: Buffer }>((resolve) => {
    void page.route('**/*', async (route) => {
      const r = route.request();
      if (r.method() !== 'POST') return route.fallback();
      const { cookie: _, 'content-length': __, ...headers } = await r.allHeaders();
      resolve({ url: r.url(), headers: Object.fromEntries(Object.entries(headers).filter(([k]) => !k.startsWith(':'))), data: r.postDataBuffer()! });
      await route.abort();
    });
  });
  await press();
  return caught;
}
const signInAs = async (page: Page, person: Someone, baseURL: string) =>
  page.context().addCookies([{ ...(await sessionFor(person)), url: baseURL }]);

// Each form, filled in by the person it belongs to. `sent` counts what it did.
// Its $1 is a word that was typed in, and its $2 is company a, unless `about` names something else.
type Form = {
  name: string; by: 'admin' | 'company a' | 'candidate'; at: (w: World) => string; fill: (p: Page, mark: string) => Promise<unknown>;
  button: string; sent: string; about?: (w: World) => string;
  who?: (w: World) => Someone; // The one candidate it belongs to. The viewer called "candidate" is another.
  admin?: boolean; // The admin may send it too.
  press?: (w: World) => string; // The button's whole name, where a page has several alike.
};
const aTest = (w: World) => w.draftId;
const email = (mark: string) => `${mark}@people.example`;
const person = (count: string) => `select from app.person where company_id = $2 and email = $1 || '@people.example' ${count}`;
const forms: Form[] = [
  { name: 'approve a company', by: 'admin', at: () => '/admin', button: 'Approve', about: (w) => w.fresh.id, fill: async () => {},
    press: (w) => `Approve ${w.fresh.name}`, sent: 'select from app.company where $1::text is not null and approved_at is not null and id = $2' },
  { name: 'change how many candidates a company can invite', by: 'admin', at: (w) => `/admin/customers/${w.a.id}`, button: 'Save number',
    fill: async (p) => { await p.getByLabel(/^How many people they can invite/).fill('7'); },
    sent: 'select from app.company where $1::text is not null and candidates_allowed = 7 and id = $2' },
  { name: 'say who can open a test', by: 'admin', at: (w) => `/tests/${w.draftId}`, button: 'Save who can open it', about: aTest,
    fill: async (p, mark) => { await p.getByLabel('Template, demo or one company').selectOption('Demo'); await p.getByLabel(/^One line/).fill(mark); },
    sent: `select from app.test_version where about = $1 and kind = 'demo' and id = $2` },
  { name: 'add a customer', by: 'admin', at: () => '/admin/customers/new', button: 'Add customer',
    fill: async (p, mark) => {
      for (const label of ['Billing contact', 'First person on their team']) await p.getByLabel(label).fill('Someone');
      await p.getByLabel('Company name').fill(mark);
      await p.getByLabel('That person’s email address').fill(email(mark));
    }, sent: 'select from app.company where name = $1 and id <> $2' },
  { name: 'add an order', by: 'admin', at: (w) => `/admin/customers/${w.a.id}`, button: 'Add order',
    fill: async (p, mark) => {
      await p.getByLabel('Date').fill('2027-01-04');
      await p.getByLabel('Amount in pounds').fill('250');
      await p.getByLabel(/^Invoice number/).fill(mark);
    }, sent: 'select from app.customer_order where reference = $1 and company_id = $2' },
  { name: 'mark an order as paid', by: 'admin', at: (w) => `/admin/customers/${w.a.id}`, button: 'Mark as paid', fill: async () => {},
    sent: 'select from app.customer_order where $1::text is not null and company_id = $2 and paid_on is not null' },
  { name: 'add to a team, as the admin', by: 'admin', at: (w) => `/admin/customers/${w.a.id}`, button: 'Add to team',
    fill: async (p, mark) => { await p.getByLabel('Name', { exact: true }).fill('Jo'); await p.getByLabel('Email address').fill(email(mark)); }, sent: person('') },
  { name: 'remove from a team, as the admin', by: 'admin', at: (w) => `/admin/customers/${w.a.id}`, button: 'Remove', fill: async () => {},
    sent: 'select where $1::text is not null and (select count(*) from app.person where company_id = $2) = 1' },
  { name: 'add to a team', by: 'company a', at: () => '/company/team', button: 'Add to team',
    fill: async (p, mark) => { await p.getByLabel('Name').fill('Jo'); await p.getByLabel('Email address').fill(email(mark)); }, sent: person('') },
  { name: 'remove from a team', by: 'company a', at: () => '/company/team', button: 'Remove', fill: async () => {},
    sent: 'select where $1::text is not null and (select count(*) from app.person where company_id = $2) = 1' },
  { name: 'add a role', by: 'company a', at: () => '/company/roles/new', button: 'Add role',
    fill: async (p, mark) => { await p.getByLabel('Job title').fill(mark); await p.getByLabel('They can take the test until').fill('2099-01-01'); },
    sent: 'select from app.role where job_title = $1 and company_id = $2' },
  { name: 'start writing a test', by: 'admin', at: () => '/tests/new', button: 'Start writing',
    fill: async (p, mark) => { await p.getByText('Write it by hand instead').click(); await p.getByLabel('Title').fill(mark); },
    sent: 'select from app.test_version where title = $1 and company_id is null and id <> $2' },
  { name: 'write a test with AI', by: 'admin', at: () => '/tests/new', button: 'Write the test',
    fill: async (p, mark) => {
      await p.getByLabel('What test do you want?').fill(mark);
      await p.getByRole('button', { name: 'Make a plan' }).click();
      await expect(p.getByRole('heading', { name: `The plan: ${mark}` })).toBeVisible();
    }, sent: 'select from app.test_version where title = $1 and company_id is null and id <> $2' },
  { name: 'ask the AI to change a test', by: 'admin', at: (w) => `/tests/${w.draftId}/preview`, button: 'Change it', about: aTest,
    fill: async (p, mark) => { await p.getByLabel('What should change?').fill(mark); },
    sent: `select from app.test_version where $1::text is not null and twist like '%Changed by a prepared answer%' and id = $2` },
  { name: 'change a test’s wording', by: 'admin', at: (w) => `/tests/${w.draftId}/wording`, button: 'Save', about: aTest,
    fill: async (p, mark) => { await p.getByLabel('Twist').fill(mark); }, sent: 'select from app.test_version where twist = $1 and id = $2' },
  { name: 'change a test’s guide', by: 'admin', at: (w) => `/tests/${w.draftId}/guide`, button: 'Save', about: aTest,
    fill: async (p, mark) => { await p.getByLabel('Model answer').fill(mark); }, sent: 'select from app.test_version where model_answer = $1 and id = $2' },
  { name: 'add a trap', by: 'admin', at: (w) => `/tests/${w.draftId}/guide/new`, button: 'Save', about: aTest,
    fill: async (p, mark) => { await p.getByLabel('What it does').fill(mark); }, sent: 'select from app.trap where what_it_does = $1 and test_version_id = $2' },
  { name: 'change a trap', by: 'admin', at: (w) => `/tests/${w.draftId}/guide/${w.draftTrapId}`, button: 'Save', about: (w) => w.draftTrapId,
    fill: async (p, mark) => { await p.getByLabel('What it does').fill(mark); }, sent: 'select from app.trap where what_it_does = $1 and id = $2' },
  { name: 'remove a trap', by: 'admin', at: (w) => `/tests/${w.draftId}/guide/${w.draftTrapId}`, button: 'Remove it', about: aTest, fill: async () => {},
    sent: 'select where $1::text is not null and (select count(*) from app.trap where test_version_id = $2) = 1' },
  { name: 'change the names on a test', by: 'admin', at: (w) => `/tests/${w.draftId}`, button: 'Save names', about: aTest,
    fill: async (p, mark) => {
      const folded = p.locator('summary').filter({ hasText: 'Names for the other side' }); // For a company.
      if (await folded.count()) await folded.click();
      await p.getByLabel(/^Names still/).fill(mark);
    }, sent: 'select from app.test_version where other_sides = array[$1] and id = $2' },
  { name: 'make a test live', by: 'admin', at: (w) => `/tests/${w.draftId}`, button: 'Make it live', about: aTest, fill: async () => {},
    sent: `select from app.test_version where $1::text is not null and state = 'live' and id = $2` },
  { name: 'retire a test', by: 'admin', at: (w) => `/tests/${w.a.versionId}`, button: 'Retire this test', about: (w) => w.a.versionId, fill: async () => {},
    sent: `select from app.test_version where $1::text is not null and state = 'retired' and id = $2` },
  { name: 'turn a test back into a draft', by: 'admin', at: (w) => `/tests/${w.spareId}`, button: 'Go back to a draft', about: (w) => w.spareId, fill: async () => {},
    sent: `select from app.test_version where $1::text is not null and state = 'draft' and id = $2` },
];


// The same forms on a company's own tests. Company b has its own copy of each, which must never touch company a's.
const ownTests = (w: World): World => ({ ...w, draftId: w.a.own.draftId, draftTrapId: w.a.own.draftTrapId, spareId: w.a.own.liveId, a: { ...w.a, versionId: w.a.own.liveId } });
const companyForms = forms.filter((form) => form.name !== 'say who can open a test' && /\/tests/.test(String(form.at)))
  .map((form): Form => ({
    ...form, name: `${form.name}, as a company`, by: 'company a', at: (w) => form.at(ownTests(w)), about: form.about && ((w) => form.about!(ownTests(w))),
    button: form.button === 'Make it live' ? 'Approve this test' : form.button, sent: form.sent.replace('company_id is null and id <> $2', 'company_id = $2'),
    admin: true,
  }));
forms.push(...companyForms, {
  name: 'make a copy of a template', by: 'company a', at: (w) => `/company/templates/${w.a.versionId}/change`, button: 'Make our copy',
  fill: async (p, mark) => {
    await p.getByLabel('What should be different?').fill(mark);
    await p.getByRole('button', { name: 'Show me what will change' }).click();
    await expect(p.getByRole('heading', { name: 'What the AI will change' })).toBeFocused();
  }, sent: `select from app.test_version where $1::text is not null and title like '%, changed' and copied_from is not null and company_id = $2`,
});
const attemptIs = (rule: string) => `select from app.attempt where $1::text is not null and id = $2 and ${rule}`;
const candidateForm = (stage: 'invited' | 'ready'): Pick<Form, 'by' | 'who' | 'about'> => ({ by: 'candidate', who: (w) => w.a.candidates[stage], about: (w) => w.a.candidates[stage].attemptId });
forms.push(
  { ...candidateForm('invited'), name: 'accept the rules', at: (w) => `/candidate/${w.a.candidates.invited.attemptId}`, button: 'Accept and carry on',
    fill: async (p, mark) => { await p.getByLabel(/^Do you need extra time/).fill(mark); }, sent: 'select from app.attempt where needs = $1 and id = $2' },
  { ...candidateForm('ready'), name: 'choose how to work', at: (w) => `/candidate/${w.a.candidates.ready.attemptId}?choose=yes`, button: 'Continue',
    fill: async (p) => {
      await p.getByRole('radio', { name: /By hand/ }).check();
      await asSystem((db) => db.query('delete from app.work_log where attempt_id = $1', [new URL(p.url()).pathname.split('/')[2]]));
    }, sent: `select from app.work_log where $1::text is not null and attempt_id = $2 and event = 'route'` },
  { ...candidateForm('ready'), name: 'begin the test', at: (w) => `/candidate/${w.a.candidates.ready.attemptId}`, button: 'Begin',
    fill: async (p) => { await expect(p.getByRole('button', { name: 'Begin' })).toBeVisible({ timeout: 30_000 }); }, sent: attemptIs(`state = 'running'`) },
  { name: 'answer a candidate’s request', by: 'company a', at: (w) => `/company/roles/${w.a.roleId}`, button: 'Let Person', about: (w) => w.a.candidates.invited.attemptId,
    fill: async (p) => {
      const id = new URL(p.url()).pathname.split('/')[3];
      await asSystem((db) => db.query(`update app.attempt set needs = 'More time' where role_id = $1 and state = 'invited'`, [id]));
      await p.reload();
      await p.getByLabel('Extra time').selectOption('50% extra time');
    }, sent: attemptIs(`state = 'ready' and extra_time_percent = 50`) },
);
test('every form for writing a test is tried as a company too', () => expect(companyForms).toHaveLength(12));

for (const form of forms) test(`only the right person can ${form.name}`, async ({ page, request, baseURL }) => {
  const { world, as } = await newSetting();
  const mark = `mark-${crypto.randomUUID()}`;
  const who = form.who?.(world) ?? (form.by === 'admin' ? world.admin : world.a.team[1]);
  await signInAs(page, who, baseURL!);
  await page.goto(form.at(world));
  await form.fill(page, mark);
  const { url, headers, data } = await capture(page, () =>
    page.getByRole('main').getByRole('button', { name: form.press?.(world) ?? new RegExp(`^${form.button}`) }).first().click());
  const done = async () => (await asSystem((db) => db.query(form.sent, [mark, form.about?.(world) ?? world.a.id]))).rowCount;
  // Company b's own copy of a form may do something to company b, but never to company a.
  for (const viewer of viewers.filter((v) => (form.who || v !== form.by) && !(form.by === 'admin' && v === 'admin'))) {
    // Adding the same address to another company would block the real one.
    if (viewer === 'admin' && form.admin) continue;
    if ((viewer === 'company b' || viewer === 'new company') && form.name === 'add to a team') continue;
    await request.post(url, { headers: { ...headers, ...as(viewer) }, data, maxRedirects: 0 });
    expect(await done(), viewer).toBe(0);
  }
  await request.post(url, { headers: { ...headers, cookie: `session=${(await sessionFor(who)).value}` }, data, maxRedirects: 0 });
  expect(await done(), 'the right person').toBe(1); // Proves that the copy works.
});

for (const [what, at, label, button, words, allowed] of [
  ['ask the AI for a plan', () => '/tests/new', 'What test do you want?', 'Make a plan', 'Harbour Example Limited hires two coffee machines', ['company a', 'company b', 'new company', 'admin']],
  ['ask what would change in a template', (w) => `/company/templates/${w.a.versionId}/change`, 'What should be different?', 'Show me what will change', 'Clause 1 says a little more.', ['company a', 'company b']],
] as [string, (w: World) => string, string, string, string, Viewer[]][]) test(`only the right person can ${what}`, async ({ page, request, baseURL }) => {
  const { world, as } = await newSetting();
  await signInAs(page, world.a.team[1], baseURL!);
  await page.goto(at(world));
  await page.getByLabel(label).fill('Lorries');
  const { url, headers, data } = await capture(page, () => page.getByRole('button', { name: button }).click());
  for (const viewer of viewers) {
    const response = await request.post(url, { headers: { ...headers, ...as(viewer) }, data, maxRedirects: 0 });
    expect((await response.text()).includes(words), viewer).toBe(allowed.includes(viewer));
  }
});
