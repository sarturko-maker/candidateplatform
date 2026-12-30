// Made-up keys for the four companies that a candidate can bring one from, and scripted
// answers in the way that each company writes them.
import { companies, type CompanyId } from '../lib/own-ai.ts';

const starts: Record<CompanyId, string> = { anthropic: 'sk-ant-api03-', openai: 'sk-proj-', openrouter: 'sk-or-v1-', fireworks: 'fw_' };
export const newKey = (id: CompanyId = 'anthropic') => `${starts[id]}made-up-key-${crypto.randomUUID()}`;

const chat = (content: unknown, finish_reason = 'stop', more = {}) => ({ choices: [{ finish_reason, message: { content, ...more } }] });
const openai = (words: string, more = {}) => ({ status: 'completed', error: null, incomplete_details: null,
  output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text: words }] }], ...more });
const anthropic = (text: string, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });
export const saying = { anthropic, openai, openrouter: chat, fireworks: chat } satisfies Record<CompanyId, unknown>;

export const cutShort: Record<CompanyId, object> = {
  anthropic: anthropic('{"edits": [', 'max_tokens'), openrouter: chat('{"edits": [', 'length'), fireworks: chat('', 'length'),
  openai: openai('{"edits": [', { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }),
};
// What a company answers when a key is tested.
export const listing = (id: CompanyId) => ({ data: [
  { id: 'made-up-model', display_name: 'Made up' }, ...companies[id].models.map((model) => ({ id: model.id, display_name: 'Not our name for it' }))] });
// What the candidate asked, and gave the AI to see.
export const askedOf = (body: { messages?: { content: string }[]; input?: { content: string }[] }) => JSON.parse((body.messages ?? body.input)!.at(-1)!.content);
