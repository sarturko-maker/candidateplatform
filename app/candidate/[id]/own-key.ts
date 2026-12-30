// A candidate's own API key. It lives in the variable below and nowhere else: not in React,
// storage, an address, a log or anything sent to our server. A reload or a closed tab loses
// it, and handing in clears it. It goes only to the company it is from, straight from this page.
import { editsShape, question, readEdits, standing, type Edit, type Material } from '../../../lib/ai-chat.ts';
import { companies, type Company, type CompanyId, type Model } from '../../../lib/own-ai.ts';

type Held = { key: string; company: Company };
let held: Held | null = null;

type Shown = { company: CompanyId | null; models: Model[]; model: string }; // What the page may know. No models means no key.
const none: Shown = { company: null, models: [], model: '' };
let shown = none;
const watchers = new Set<() => void>();
const show = (next: Shown) => { shown = next; for (const tell of watchers) tell(); };
export const watchKey = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };
export const keyNow = () => shown;
export const noKey = () => none; // For the server, which never has one.
export const pickModel = (model: string) => { if (shown.models.some(({ id }) => id === model)) show({ ...shown, model }); };
export const forgetKey = () => { held = null; show(none); };

export const noKeyNow = 'there is no key on this page any more';
const patience = 120_000; // A model of their choice can think for longer than ours.
const longest = 16_000; // In tokens, for one answer and the thinking before it.

// The parts of the four companies' answers that we read. Any of them can be missing.
type Wrong = { code?: unknown; type?: unknown; details?: { error_code?: unknown }; metadata?: { limit_source?: unknown; error_type?: unknown; reasons?: unknown } };
type Choice = { finish_reason?: string; error?: Wrong; message?: { content?: unknown; refusal?: unknown } };
type Part = { type?: string; text?: unknown };
type Answer = {
  error?: Wrong;
  data?: { id?: unknown; capabilities?: { structured_outputs?: { supported?: boolean } } }[] | { limit_remaining?: unknown; is_management_key?: unknown }; // OpenRouter's is about the key itself.
  stop_reason?: string; content?: Part[]; // Anthropic
  incomplete_details?: { reason?: string }; output?: { type?: string; content?: Part[] }[]; // OpenAI
  choices?: Choice[]; // OpenRouter and Fireworks
};
type Read = { words: unknown; end?: 'cut short' | 'refused' | 'wrong shape'; error?: Wrong };

const list = <T>(some: T[] | object | undefined): T[] => (Array.isArray(some) ? some : []);
const joined = (parts: Part[] | undefined, type: string) => list(parts).filter((part) => part?.type === type).map((part) => String(part.text)).join('');
const inWords = `${standing}\n\nThe shape of your answer, as a JSON schema:\n${JSON.stringify(editsShape)}`;
const chat = {
  ask: 'chat/completions',
  // The shape is in the words too, because not every service behind these two keeps to it otherwise.
  body: (asked: string) => ({
    max_tokens: longest, messages: [{ role: 'system', content: inWords }, { role: 'user', content: asked }],
    response_format: { type: 'json_schema', json_schema: { name: 'edits', strict: true, schema: editsShape } },
  }),
  read: ({ choices }: Answer): Read => {
    const { finish_reason: end, message, error } = list(choices)[0] ?? {};
    return { words: message?.content, error, end: end === 'length' ? 'cut short' : end === 'content_filter' || message?.refusal ? 'refused' : undefined };
  },
};
// How to talk to each company. `check` is free, and shows whether a key works. `lists` says
// whether its answer has every model that the key can use.
const ways: Record<CompanyId, { headers?: Record<string, string>; check: string; lists: boolean; ask: string; body: (asked: string) => object; read: (answer: Answer) => Read }> = {
  anthropic: {
    headers: { 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
    check: 'models?limit=100', lists: true, ask: 'messages',
    body: (asked) => ({ max_tokens: longest, system: standing, messages: [{ role: 'user', content: asked }], output_config: { format: { type: 'json_schema', schema: editsShape } } }),
    read: ({ stop_reason: end, content }) => ({ words: joined(content, 'text'), end: end === 'refusal' ? 'refused'
      : end === 'max_tokens' || end === 'model_context_window_exceeded' ? 'cut short' : end === 'schema_enforcement_failed' ? 'wrong shape' : undefined }),
  },
  openai: {
    check: 'models', lists: true, ask: 'responses',
    body: (asked) => ({ max_output_tokens: longest, store: false, instructions: standing, input: [{ role: 'user', content: asked }],
      text: { format: { type: 'json_schema', name: 'edits', strict: true, schema: editsShape } } }),
    read: ({ output, incomplete_details: cut, error }) => {
      const parts = list(output).filter((one) => one?.type === 'message').flatMap(({ content }) => list(content));
      const refused = cut?.reason === 'content_filter' || parts.some((part) => part?.type === 'refusal');
      return { words: joined(parts, 'output_text'), error, end: refused ? 'refused' : cut ? 'cut short' : undefined };
    },
  },
  // It passes a question on to whoever runs the model, so only to those that say they don't
  // collect it and that can answer in this shape.
  openrouter: { ...chat, check: 'key', lists: false, body: (asked) => ({ ...chat.body(asked), provider: { require_parameters: true, data_collection: 'deny' } }) },
  // Nothing says that its list is complete.
  fireworks: { ...chat, check: 'models', lists: false },
};

// Errors are never logged or passed on. One could repeat what was sent.
async function call({ key, company }: Held, path: string, body?: object): Promise<{ status: number; answer: Answer }> {
  try {
    const response = await fetch(`${company.address}${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(patience),
      cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...ways[company.id].headers },
    });
    const answer = response.ok ? await response.json() : await response.json().catch(() => null);
    return { status: response.status, answer: answer && typeof answer === 'object' ? answer : {} };
  } catch (e) {
    return { status: (e as Error)?.name === 'TimeoutError' ? -1 : 0, answer: {} };
  }
}
// What went wrong, in our words. The company's own names for it are only compared, never shown.
function why({ name }: Company, status: number, error?: Wrong): string {
  const said = [error?.code, error?.type, error?.details?.error_code, error?.metadata?.limit_source, error?.metadata?.error_type].join(' ');
  if (/spend_limit|usage_limit|key_limit/.test(said)) return 'the key has reached its spending limit';
  if (status === 402 || /credit_balance|insufficient_quota/.test(said)) return 'the key’s account has no credit left';
  if (/\brefusal\b/.test(said) || error?.metadata?.reasons) return 'it refused to do that';
  return status === -1 || status === 408 || status === 504 || status === 524 ? 'it took too long'
    : status === 401 ? `${name} doesn’t accept this key here`
    : status === 403 ? `${name} doesn’t let this key do that`
    : status === 404 ? 'this key can’t use that model, so try another one'
    : status === 412 ? `${name} has paused the key’s account`
    : status === 429 || /rate_limit/.test(said) ? 'the key has reached a limit'
    : status === 502 || status === 503 || status === 529 ? 'it is too busy at the moment'
    : status === 400 || status === 422 ? 'it refused the request, so try another model or check the key’s spending limit'
    : status ? `it gave error ${status}` : 'there is no connection to it';
}

// Asks the company something free, which shows whether the key works. Gives back a problem, or ''.
export async function tryKey(from: CompanyId, typed: string): Promise<string> {
  forgetKey();
  const company = companies[from];
  if (!/^[\x21-\x7e]{8,400}$/.test(typed)) return 'That doesn’t look like a key. Copy the whole of it, with no spaces.';
  if (!company.keys.test(typed)) return `That isn’t an ordinary key from ${company.name}, so we haven’t sent it anywhere. Choose the company that it is from. An admin key won’t work.`;
  const mine = held = { key: typed, company };
  const { check, lists } = ways[from];
  const { status, answer } = await call(mine, check);
  if (held !== mine) return ''; // Forgotten, or another one typed, in the meantime.
  if (status !== 200) {
    forgetKey();
    // A key for a whole organisation needs the name of a workspace with it, which we don't ask for.
    return `The key didn’t work: ${status === 400 && from === 'anthropic' ? 'Anthropic refused it. It has to belong to one workspace, not to a whole organisation' : why(company, status, answer.error)}.`;
  }
  const about = answer.data && !Array.isArray(answer.data) ? answer.data : {};
  const cant = about.is_management_key === true ? 'it is an admin key, which can’t ask an AI'
    : typeof about.limit_remaining === 'number' && about.limit_remaining <= 0 ? 'the key has reached its spending limit' : '';
  if (cant) {
    forgetKey();
    return `The key didn’t work: ${cant}.`;
  }
  const its = list<{ id?: unknown; capabilities?: { structured_outputs?: { supported?: boolean } } }>(answer.data).filter((m) => m?.capabilities?.structured_outputs?.supported !== false).map((m) => m?.id);
  const models = lists ? company.models.filter(({ id }) => its.includes(id)) : company.models;
  if (!models.length) {
    forgetKey();
    return 'The key works, but it can’t use any of the models that we have tried.';
  }
  show({ company: from, models, model: models[0].id });
  return '';
}

// The key and the model as they are when the candidate presses "Ask the AI". The page saves
// first, and they could change either one meanwhile. The key itself stays in this file.
// Null if there is no key, or it is still being tested.
export function takeKey(): { model: string; ask: (material: Material) => Promise<Answered> } | null {
  const [mine, { model }] = [held, shown];
  return mine && model ? { model, ask: (material) => askWith(mine, model, material) } : null;
}

// The edits, or why there are none.
type Answered = { edits: Edit[]; why: string };
async function askWith(mine: Held, model: string, material: Material): Promise<Answered> {
  const failed = (reason: string) => ({ edits: [], why: reason });
  if (held !== mine) return failed(noKeyNow); // Forgotten or replaced since.
  const { company } = mine;
  const { ask, body, read } = ways[company.id];
  const { status, answer } = await call(mine, ask, { model, ...body(question(material)) });
  if (status !== 200) return failed(why(company, status, answer.error));
  const { words, end, error = answer.error } = read(answer);
  if (error) return failed(why(company, Number(error.code) || 500, error)); // OpenRouter can say so in an answer that looks fine.
  if (end === 'refused') return failed('it refused to do that');
  if (end === 'cut short') return failed('its answer was cut short');
  if (typeof words !== 'string' || !words.trim()) return failed('its answer was empty');
  const edits = end === 'wrong shape' ? null : readEdits(words);
  return edits ? { edits, why: '' } : failed('its answer was in the wrong shape');
}
