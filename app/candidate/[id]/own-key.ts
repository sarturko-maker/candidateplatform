// A candidate's own API key. It lives in the variable below and nowhere else: not in React,
// storage, an address, a log or anything sent to our server. A reload or a closed tab loses
// it, and handing in clears it. It goes only to the AI company, straight from this page.
import { editsShape, question, readEdits, standing, type Edit, type Material } from '@/lib/ai-chat';

let key = '';

export type Model = { id: string; name: string };
type Shown = { models: Model[]; model: string }; // What the page may know. No models means no key.
const none: Shown = { models: [], model: '' };
let shown = none;
const watchers = new Set<() => void>();
const show = (next: Shown) => { shown = next; for (const tell of watchers) tell(); };
export const watchKey = (tell: () => void) => { watchers.add(tell); return () => { watchers.delete(tell); }; };
export const keyNow = () => shown;
export const noKey = () => none; // For the server, which never has one.
export const pickModel = (model: string) => show({ ...shown, model });
export const forgetKey = () => { key = ''; show(none); };

const patience = 120_000; // A model of their choice can think for longer than ours.
const firstChoice = 'claude-opus-5-6';

// Errors are never logged or passed on. One could repeat what was sent.
async function call(path: string, body?: object): Promise<{ status: number; answer: unknown }> {
  try {
    const response = await fetch(`https://api.anthropic.com/v1/${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(patience),
      cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { authorization: `Bearer ${key}`, 'anthropic-version': '2026-10-21', 'content-type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' },
    });
    return { status: response.status, answer: response.ok ? await response.json() : null };
  } catch (e) {
    return { status: (e as Error)?.name === 'TimeoutError' ? -1 : 0, answer: null };
  }
}
const why = (status: number) => status === -1 ? 'it took too long'
  : status === 401 || status === 403 ? 'Anthropic doesn’t accept this key here'
  : status === 402 ? 'the key’s account has no credit left'
  : status === 429 ? 'the key has reached a limit'
  : status === 503 || status === 529 ? 'it is too busy at the moment'
  : status === 400 || status === 404 ? 'it refused the request, so try another model or check the key’s spending limit'
  : status ? `it gave error ${status}` : 'there is no connection to it';

// Asks for the list of models, which is free and shows whether the key works. Gives back a problem, or ''.
export async function tryKey(typed: string): Promise<string> {
  forgetKey();
  if (!/^[\x21-\x7e]{8,400}$/.test(typed)) return 'That doesn’t look like a key. Copy the whole of it, with no spaces.';
  key = typed;
  const { status, answer } = await call('models?limit=100');
  if (key !== typed) return ''; // Forgotten, or another one typed, in the meantime.
  type Listed = { id?: unknown; display_name?: unknown; capabilities?: { structured_outputs?: { supported?: boolean } } };
  const list = (answer as { data?: Listed[] } | null)?.data;
  const models = (Array.isArray(list) ? list : []).filter((m) => typeof m.id === 'string' && m.capabilities?.structured_outputs?.supported !== false)
    .map((m) => ({ id: String(m.id), name: String(m.display_name ?? m.id) }));
  if (!models.length) {
    forgetKey();
    // A key for a whole organisation needs the name of a workspace with it, which we don't ask for.
    return `The key didn’t work: ${status === 200 ? 'it has no models that can do this' : status === 400 ? 'Anthropic refused it. It has to belong to one workspace, not to a whole organisation' : why(status)}.`;
  }
  show({ models, model: (models.find((m) => m.id === firstChoice) ?? models[0]).id });
  return '';
}

// The edits, or why there are none.
export async function askOwn(material: Material): Promise<{ edits: Edit[]; why: string }> {
  const { model } = shown;
  const failed = (reason: string) => ({ edits: [], why: reason });
  if (!key) return failed('there is no key on this page any more');
  const { status, answer } = await call('messages', {
    model, max_tokens: 16_000, system: standing, messages: [{ role: 'user', content: question(material) }],
    output_config: { format: { type: 'json_schema', schema: editsShape } },
  });
  if (status !== 200) return failed(why(status));
  const { stop_reason, content } = (answer ?? {}) as { stop_reason?: string; content?: { type?: string; text?: unknown }[] };
  if (stop_reason === 'refusal') return failed('it refused to do that');
  if (stop_reason === 'max_tokens' || stop_reason === 'model_context_window_exceeded') return failed('its answer was cut short');
  const words = (Array.isArray(content) ? content : []).filter((part) => part?.type === 'text').map((part) => String(part.text)).join('');
  if (!words.trim()) return failed('its answer was empty');
  const edits = stop_reason === 'schema_enforcement_failed' ? null : readEdits(words);
  return edits ? { edits, why: '' } : failed('its answer was in the wrong shape');
}
