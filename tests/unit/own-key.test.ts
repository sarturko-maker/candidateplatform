// A candidate's own key, for each of the four companies: where it goes, and what the page says
// when something is wrong. Every key is made up and every answer is scripted. What a real
// browser does with a key is in tests/browser/working-with-ai.test.ts.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { forgetKey, keyNow, pickModel, takeKey, tryKey } from '@/app/candidate/[id]/own-key';
import { companies, companyList, ownModel, type CompanyId } from '@/lib/own-ai';
import { cutShort, listing, newKey, saying } from '../own-keys';

const askOwn = async (what: typeof material) => (await takeKey()?.ask(what)) ?? 'no key';
const material = { contract: ['1. Term. One year.'], email: 'An email', files: [{ name: 'Policy', text: 'A policy' }], instruction: 'Make it two' };
const edits = [{ target_text: 'One year', new_text: 'Two years' }];
const json = JSON.stringify({ edits });
const keys = Object.fromEntries((['anthropic', 'openai', 'openrouter', 'fireworks'] as const).map((id) => [id, newKey(id)])) as Record<CompanyId, string>;

type Sent = { url: URL; key: string; headers: Headers; options: RequestInit; body: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
let sent: Sent[];
let next: { status?: number; body?: unknown; fails?: string }[];
let logged: string;
const answerWith = (...replies: typeof next) => { next = replies; };
beforeEach(() => {
  [sent, next, logged] = [[], [], ''];
  for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, name).mockImplementation((...words) => { logged += words.join(' '); });
  vi.stubGlobal('fetch', async (address: string, options: RequestInit) => {
    const headers = new Headers(options.headers);
    sent.push({ url: new URL(address), key: headers.get('authorization')!.replace('Bearer ', ''), headers, options, body: options.body && JSON.parse(String(options.body)) });
    const { status = 200, body = {}, fails } = next.shift()!;
    if (fails) throw new DOMException('made-up-key', fails);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  });
});
afterEach(() => {
  forgetKey();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  expect(logged).toBe('');
});
const all = Object.values(companies);
// Every company's rules are tested, whether or not any of its models has been tried yet.
const [offered, waiting] = [companyList.map(({ id }) => id), all.flatMap(({ untried }) => untried)];
const refusedAtFirst = waiting.every(({ id }) => !ownModel(id));
for (const { models, untried } of all) models.push(...untried);
const ids = all.map(({ id }) => id);
async function ready(id: CompanyId) {
  answerWith({ body: listing(id) });
  expect(await tryKey(id, keys[id])).toBe('');
}

test('each company has its own address, and every model has one name and one place', () => {
  expect(all.map(({ name }) => name)).toEqual(['Anthropic', 'OpenAI', 'OpenRouter', 'Fireworks']);
  expect(all.map(({ address }) => new URL(address).origin)).toEqual(['https://api.anthropic.com', 'https://api.openai.com', 'https://openrouter.ai', 'https://api.fireworks.ai']);
  const models = all.flatMap((company) => company.models);
  expect(new Set(models.map(({ id }) => id)).size).toBe(models.length);
  for (const { id, name } of models) expect(ownModel(id)?.name).toBe(name);
  expect(ownModel('made-up-model')).toBeUndefined();
  for (const { models: some } of all) expect(some.length).toBeGreaterThan(0);
});

test('a company or a model that hasn’t been tried isn’t offered', () => {
  expect(offered.length).toBeGreaterThan(0);
  for (const { id, models, untried } of all) expect(offered.includes(id)).toBe(models.length > untried.length);
  expect(refusedAtFirst).toBe(true);
});

test.each(ids)('a key from %s is tested for free, asks for edits, and goes nowhere else', async (id) => {
  await ready(id);
  const { models } = companies[id];
  expect(keyNow()).toEqual({ company: id, models, model: models[0].id });
  const last = models.at(-1)!.id;
  pickModel('made-up-model'); // Not on the list, so nothing happens.
  expect(keyNow().model).toBe(models[0].id);
  pickModel(last);
  answerWith({ body: saying[id](json) });
  expect(await askOwn(material)).toEqual({ edits, why: '' });

  expect(sent).toHaveLength(2);
  expect(sent[0].options.method).toBe('GET');
  for (const { url, key, options, headers } of sent) {
    expect(url.href.startsWith(companies[id].address)).toBe(true);
    expect(url.href).not.toContain('made-up-key');
    expect(key).toBe(keys[id]);
    expect(options).toMatchObject({ redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    // Fireworks refuses a page that sends a header it doesn't know.
    expect([...headers.keys()].filter((name) => name.startsWith('anthropic-')).length > 0).toBe(id === 'anthropic');
  }
  const { body } = sent[1];
  expect(body.model).toBe(last);
  expect(JSON.stringify(body)).not.toContain('made-up-key');
  expect(JSON.stringify(body)).toContain('target_text');
  // The material is the user's message, and only what we wrote counts as an order.
  const messages: { role: string; content: string }[] = body.messages ?? body.input;
  expect(JSON.parse(messages.at(-1)!.content)).toEqual({ ...material, contract: material.contract.join('\n') });
  expect(messages.at(-1)!.role).toBe('user');
  if (id === 'openai') expect(body.store).toBe(false);
  // OpenRouter passes the question on, so only to services that don't collect it and can answer in this shape.
  if (id === 'openrouter') expect(body.provider).toEqual({ require_parameters: true, data_collection: 'deny' });
});

test.each(ids)('a key that isn’t from %s is never sent to it', async (id) => {
  const others = ids.filter((other) => other !== id).map((other) => keys[other]);
  for (const key of [...others, 'sk-ant-admin01-made-up-key', 'sk-admin-made-up-key', 'gsk_made-up-key', 'xai-made-up-key', 'AIzamade-up-key', 'short', 'two words of a key', 'ключ-made-up-key', '']) {
    // Only Fireworks has no beginning of its own, so it has to turn away the ones that belong to others.
    expect(await tryKey(id, key), key).toMatch(/^That (isn’t|doesn’t look like) /);
  }
  expect(sent).toEqual([]);
  expect(keyNow().models).toEqual([]);
});

test('a second key replaces the first, and never goes to the first one’s company', async () => {
  await ready('anthropic');
  await ready('openai');
  answerWith({ body: saying.openai(json) });
  await askOwn(material);
  expect(sent.map(({ url, key }) => [url.hostname, key])).toEqual([['api.anthropic.com', keys.anthropic], ['api.openai.com', keys.openai], ['api.openai.com', keys.openai]]);
  // One that is refused leaves none behind.
  expect(await tryKey('openai', keys.anthropic)).toMatch(/^That isn’t/);
  expect(await askOwn(material)).toBe('no key');
  expect(sent).toHaveLength(3);
});

test('an instruction keeps the model and the key that it was asked with', async () => {
  await ready('openai');
  const [first, second] = companies.openai.models;
  // Another model, picked while the page is still saving, is for the next instruction.
  const taken = takeKey()!;
  expect(taken.model).toBe(first.id);
  pickModel(second.id);
  answerWith({ body: saying.openai(json) });
  expect(await taken.ask(material)).toEqual({ edits, why: '' });
  expect(sent.at(-1)!.body.model).toBe(first.id);
  // A key that has been forgotten or replaced meanwhile isn't used, and neither is the new one.
  const [forgotten, replaced] = [takeKey()!, takeKey()!];
  forgetKey();
  const gone = { edits: [], why: 'there is no key on this page any more' };
  expect(await forgotten.ask(material)).toEqual(gone);
  await ready('anthropic');
  expect(await replaced.ask(material)).toEqual(gone);
  // One that is still being tested can't be used yet.
  answerWith({ body: listing('openai') });
  const testing = tryKey('openai', keys.openai);
  expect(takeKey()).toBeNull();
  await testing;
  expect(takeKey()).not.toBeNull();
  expect(sent.filter(({ body }) => body)).toHaveLength(1);
});

test('an OpenRouter key that can’t ask anything is turned away before the clock starts', async () => {
  for (const [data, words] of [[{ limit_remaining: 0 }, /reached its spending limit/], [{ limit_remaining: 4.2, is_management_key: true }, /admin key/]] as const) {
    answerWith({ body: { data } });
    expect(await tryKey('openrouter', keys.openrouter)).toMatch(words);
    expect(takeKey()).toBeNull();
  }
  for (const data of [{ limit_remaining: null, is_management_key: false }, { limit_remaining: 4.2 }]) {
    answerWith({ body: { data } });
    expect(await tryKey('openrouter', keys.openrouter)).toBe('');
  }
});

test('a key that can’t use any model on our list is turned away', async () => {
  for (const id of ['anthropic', 'openai'] as const) {
    answerWith({ body: { data: [{ id: 'made-up-model' }] } });
    expect(await tryKey(id, keys[id])).toBe('The key works, but it can’t use any of the models that we have tried.');
    expect(keyNow().models).toEqual([]);
  }
  // Only the ones that it can use are offered.
  answerWith({ body: { data: [{ id: companies.openai.models[1].id }] } });
  expect(await tryKey('openai', keys.openai)).toBe('');
  expect(keyNow().models).toEqual([companies.openai.models[1]]);
  const [first, second] = companies.anthropic.models;
  answerWith({ body: { data: [{ id: first.id, capabilities: { structured_outputs: { supported: false } } }, { id: second.id, capabilities: { structured_outputs: { supported: true } } }] } });
  expect(await tryKey('anthropic', keys.anthropic)).toBe('');
  expect(keyNow().models).toEqual([second]);
});

const echo = 'made-up-key and what was asked'; // Some companies repeat part of the key, or of the question.
const wrong = (error: object) => ({ error: { message: echo, ...error } });
// How each company says it: [what, company, status, body, what the page says].
test.each<[string, CompanyId, number, unknown, RegExp]>([
  ['an unknown key', 'anthropic', 401, wrong({ type: 'authentication_error' }), /^Anthropic doesn’t accept this key here$/],
  ['an unknown key', 'openai', 401, wrong({ code: 'invalid_api_key' }), /^OpenAI doesn’t accept this key here$/],
  ['an unknown key', 'openrouter', 401, wrong({ code: 401 }), /^OpenRouter doesn’t accept this key here$/],
  ['an unknown key', 'fireworks', 401, wrong({ code: 'UNAUTHORIZED' }), /^Fireworks doesn’t accept this key here$/],
  ['a key without permission', 'openai', 403, wrong({}), /^OpenAI doesn’t let this key do that$/],
  ['no credit', 'anthropic', 402, wrong({ type: 'billing_error' }), /no credit left/],
  ['no credit', 'openai', 429, wrong({ type: 'insufficient_quota', code: 'credit_balance_exhausted' }), /no credit left/],
  ['no credit', 'openrouter', 402, wrong({ code: 402 }), /no credit left/],
  ['no credit', 'fireworks', 402, wrong({}), /no credit left/],
  ['a paused account', 'fireworks', 412, wrong({}), /^Fireworks has paused the key’s account$/],
  ['a spending limit', 'anthropic', 429, wrong({ type: 'rate_limit_error', details: { error_code: 'enforced_spend_limit_reached' } }), /reached its spending limit/],
  ['a spending limit that the customer set', 'anthropic', 400, wrong({ type: 'invalid_request_error' }), /check the key’s spending limit/],
  ['a spending limit', 'openai', 429, wrong({ code: 'project_spend_limit_exceeded' }), /reached its spending limit/],
  ['a spending limit', 'openrouter', 403, wrong({ code: 403, metadata: { limit_source: 'openrouter_key_limit' } }), /reached its spending limit/],
  ['too many requests', 'anthropic', 429, wrong({ type: 'rate_limit_error' }), /^the key has reached a limit$/],
  ['too many requests', 'openai', 429, wrong({ code: 'rate_limit_exceeded' }), /^the key has reached a limit$/],
  ['too many requests', 'openrouter', 429, wrong({ code: 429 }), /^the key has reached a limit$/],
  ['too many requests', 'fireworks', 429, 'not JSON', /^the key has reached a limit$/],
  ['too busy', 'anthropic', 529, wrong({ type: 'overloaded_error' }), /too busy/],
  ['too busy', 'openai', 503, wrong({ code: 'server_is_overloaded' }), /too busy/],
  ['too busy', 'openrouter', 502, wrong({ code: 502 }), /too busy/],
  ['too busy, inside an answer that says it is fine', 'openrouter', 200, { error: { code: 503, message: echo } }, /too busy/],
  ['a fault halfway through', 'openrouter', 200, { choices: [{ finish_reason: 'error', error: { code: 502, message: echo }, message: { content: '{"edits"' } }] }, /too busy/],
  ['too busy', 'fireworks', 503, '', /too busy/],
  ['too slow at their end', 'openrouter', 408, wrong({ code: 408 }), /took too long/],
  ['a model that the key can’t use', 'anthropic', 404, wrong({ type: 'not_found_error' }), /can’t use that model/],
  ['a model that the key can’t use', 'openai', 404, wrong({ code: 'model_not_found' }), /can’t use that model/],
  ['no service that fits', 'openrouter', 404, wrong({ code: 404 }), /can’t use that model/],
  ['a model that has gone', 'fireworks', 404, wrong({ code: 'NOT_FOUND' }), /can’t use that model/],
  ['a refusal', 'anthropic', 200, { stop_reason: 'refusal', content: [] }, /refused to do that/],
  ['a refusal', 'openai', 200, { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: echo }] }] }, /refused to do that/],
  ['a filter', 'openai', 200, saying.openai('', { status: 'incomplete', incomplete_details: { reason: 'content_filter' } }), /refused to do that/],
  ['a refusal', 'openrouter', 200, saying.openrouter(null, 'content_filter', { refusal: echo }), /refused to do that/],
  ['a refusal as an error', 'openrouter', 403, wrong({ code: 403, metadata: { error_type: 'refusal' } }), /refused to do that/],
  ['a filter on what was asked', 'openrouter', 403, wrong({ code: 403, metadata: { reasons: ['violence'], flagged_input: echo } }), /refused to do that/],
  ['a limit, inside an answer that says it is fine', 'openai', 200, saying.openai('', { status: 'failed', error: { code: 'rate_limit_exceeded', message: echo } }), /^the key has reached a limit$/],
  ['a shape that the AI couldn’t keep to', 'anthropic', 200, { stop_reason: 'schema_enforcement_failed', content: [{ type: 'text', text: json }] }, /wrong shape/],
  ['something new', 'fireworks', 500, echo, /^it gave error 500$/],
])('%s (%s, %i) is explained in our own words', async (_, id, status, body, words) => {
  await ready(id);
  answerWith({ status, body });
  const { edits: none, why } = (await takeKey()!.ask(material));
  expect(none).toEqual([]);
  expect(why).toMatch(words);
  expect(why).not.toContain('made-up-key');
  expect(why.length).toBeLessThan(200); // The most that our server takes.
});

test.each(ids)('a bad answer from %s is explained too', async (id) => {
  await ready(id);
  for (const [reply, words] of [
    [{ body: cutShort[id] }, 'its answer was cut short'], [{ body: saying[id](' ') }, 'its answer was empty'], [{ body: {} }, 'its answer was empty'], [{ body: saying[id]('Certainly!') }, 'its answer was in the wrong shape'],
    [{ fails: 'TimeoutError' }, 'it took too long'], [{ fails: 'TypeError' }, 'there is no connection to it'], [{ body: '<html>' }, 'there is no connection to it'],
  ] as const) {
    answerWith(reply);
    expect(await askOwn(material)).toEqual({ edits: [], why: words });
  }
  // The same when the key is first tested.
  answerWith({ status: 401, body: wrong({}) });
  expect(await tryKey(id, keys[id])).toBe(`The key didn’t work: ${companies[id].name} doesn’t accept this key here.`);
  expect(await askOwn(material)).toBe('no key');
});
