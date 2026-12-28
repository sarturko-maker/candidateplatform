// Every kind of person, and someone signed out, against every page and file.
import { readdirSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { asSystem } from '../../lib/db.ts';
import { link, put } from '../../lib/files.ts';
import { newPerson, newWorld, sessionFor, type Someone } from '../world.ts';

const viewers = ['signed out', 'forged cookie', 'candidate', 'company a', 'company b', 'admin'] as const;
type Viewer = (typeof viewers)[number];
const companies: Viewer[] = ['company a', 'company b'];
const anyone = [...viewers];

// Each address, with who may open it. In the last two, the record is company a's.
const pages: Record<string, Viewer[]> = {
  '/': anyone, '/how-it-works': anyone, '/sign-in': ['signed out', 'forged cookie'], '/sign-in/link': anyone,
  '/outbox': anyone, // The laptop only. Tests in tests/database cover Vercel.
  '/editor': anyone,
  '/candidate': ['candidate'],
  '/company': companies, '/company/team': companies, '/company/roles/new': companies,
  '/company/roles/[id]': ['company a'],
  '/admin': ['admin'], '/admin/customers/new': ['admin'],
  '/admin/customers/[id]': ['admin'],
};
// Covered by a test of their own, here or in editor.test.ts.
const others = ['/files', '/editor/[id]', '/editor/[id]/ai-edit', '/editor/[id]/contract', '/editor/[id]/download'];

test('this file covers every address on the site', () => {
  const found = readdirSync('app', { recursive: true, encoding: 'utf8' })
    .filter((file) => /(^|\/)(page\.tsx|route\.ts)$/.test(file))
    .map((file) => `/${file.replace(/\/?(page\.tsx|route\.ts)$/, '')}`);
  expect(found.sort()).toEqual([...Object.keys(pages), ...others].sort());
});

async function newSetting() {
  const world = await newWorld();
  const people: Partial<Record<Viewer, Someone>> = {
    candidate: world.a.candidates.done, 'company a': world.a.team[1], 'company b': world.b.team[1], admin: world.admin,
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
  const homes: Record<string, string> = { candidate: '/candidate', 'company a': '/company', 'company b': '/company', admin: '/admin' };
  for (const [pattern, allowed] of Object.entries(pages)) {
    const address = pattern.replace('[id]', pattern.startsWith('/admin') ? world.a.id : world.a.roleId);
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
      }
    }
  }
});

test('a page never sends the contents of a test, or another company’s names', async ({ request }) => {
  const { world, as } = await newSetting();
  for (const address of ['/company', '/company/team', '/company/roles/new', `/company/roles/${world.a.roleId}`]) {
    const body = await (await open(request, address, as('company a'))).text();
    expect(body).not.toContain('secret-');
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
type World = Awaited<ReturnType<typeof newWorld>>;
type Form = { name: string; by: 'admin' | 'company a'; at: (w: World) => string; fill: (p: Page, mark: string) => Promise<unknown>; button: string; sent: string };
const email = (mark: string) => `${mark}@people.example`;
const person = (count: string) => `select from app.person where company_id = $2 and email = $1 || '@people.example' ${count}`;
const forms: Form[] = [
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
    fill: async (p, mark) => { await p.getByLabel('Job title').fill(mark); await p.getByLabel('Closing date').fill('2099-01-01'); },
    sent: 'select from app.role where job_title = $1 and company_id = $2' },
];

for (const form of forms) test(`only the right person can ${form.name}`, async ({ page, request, baseURL }) => {
  const { world, as } = await newSetting();
  const mark = `mark-${crypto.randomUUID()}`;
  await signInAs(page, form.by === 'admin' ? world.admin : world.a.team[1], baseURL!);
  await page.goto(form.at(world));
  await form.fill(page, mark);
  const { url, headers, data } = await capture(page, () =>
    page.getByRole('main').getByRole('button', { name: new RegExp(`^${form.button}`) }).first().click());
  const done = async () => (await asSystem((db) => db.query(form.sent, [mark, world.a.id]))).rowCount;
  // Company b's own copy of a form may do something to company b, but never to company a.
  for (const viewer of viewers.filter((v) => v !== form.by && !(form.by === 'admin' && v === 'admin'))) {
    // Adding the same address to company b would block the real one, so b is tried after.
    if (viewer === 'company b' && form.name === 'add to a team') continue;
    await request.post(url, { headers: { ...headers, ...as(viewer) }, data, maxRedirects: 0 });
    expect(await done(), viewer).toBe(0);
  }
  await request.post(url, { headers: { ...headers, ...as(form.by) }, data, maxRedirects: 0 });
  expect(await done(), 'the right person').toBe(1); // Proves that the copy works.
});
