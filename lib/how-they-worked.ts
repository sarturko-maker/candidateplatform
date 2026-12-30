// How a candidate worked, in a few lines that describe and never score. It reads the work
// log, and nothing here says how good an answer is.
import type { Edit, Way } from './ai-chat.ts';
import { listed } from './forms.ts';
import type { Outcome } from './redline.ts';

// `minutes` is how long after the clock started. `at` is the time itself.
export type Happening = { at: string; minutes: number; event: string; detail: Record<string, unknown> };
export type Asked = { minutes: number; way: Way; instruction: string; files: string[]; edits: (Edit & { outcome?: Outcome })[] };

// The lines, in the order that a result shows them. A company can pick up to three to come first.
export const lineNames = { 'route': 'Route', 'suggestions': 'AI suggestions', 'first change': 'First change', 'clauses': 'Order of clauses', 'time left': 'Time left at hand-in' };
export type LineKey = keyof typeof lineNames;
export const lineKeys = Object.keys(lineNames) as LineKey[];
export type Line = { key: LineKey; name: string; words: string };
export const mostLines = 3;

export const asksIn = (log: Happening[]): Asked[] => log.filter(({ event }) => event === 'instruction').map(({ minutes, detail }) => {
  const { way, instruction, files, edits } = detail as unknown as Asked;
  return { minutes, way, instruction, files, edits };
});
export const filesIn = (log: Happening[]) => log.filter(({ event }) => event === 'file').map(({ minutes, detail }) => ({ file: String(detail.file), minutes }));

const wayNames = { 'by hand': 'by hand', 'house AI': 'the site’s AI', 'own key': 'an AI on their own key' };
// The editor dates typing to the minute, and an AI's edit to the second (lib/redline.ts).
const isTyped = (time: string) => /:00\.001Z$/.test(time);

// What they used, in order. Nothing in the record marks the moment when someone goes back to
// working by hand, so that comes from what they typed after the last instruction.
function route(log: Happening[], revisions: { date?: string }[]): string {
  const asks = log.filter(({ event }) => event === 'instruction');
  const chosen = log.filter(({ event }) => event === 'route').map(({ detail }) => detail.route as keyof typeof wayNames);
  // Choosing a way isn't using it. Nobody is told that someone chose their own key and had none.
  const used = chosen.filter((way) => way === 'by hand' || asks.some(({ detail }) => detail.way === way));
  if (!asks.length) return chosen.at(-1) === 'house AI' ? 'By hand, after choosing the site’s AI' : 'By hand';
  const last = Math.floor(Date.parse(asks.at(-1)!.at) / 60_000);
  if (revisions.some(({ date }) => date && isTyped(date) && Math.floor(Date.parse(date) / 60_000) > last)) used.push('by hand');
  const words = used.filter((way, i) => way !== used[i - 1]).map((way) => wayNames[way]).join(', then ');
  return words[0].toUpperCase() + words.slice(1);
}

function suggestions(asks: Asked[]): string {
  if (!asks.length) return 'None';
  const count = (what: Outcome) => asks.flatMap(({ edits }) => edits).filter(({ outcome }) => outcome === what).length;
  const [kept, changed, thrown] = [count('kept'), count('changed'), count('thrown out')];
  const parts = [[kept, 'kept'], [changed, 'changed'], [thrown, 'thrown out']].filter(([n]) => n).map(([n, what]) => `${n} ${what}`);
  return parts.length ? `${kept + changed + thrown} made: ${parts.join(', ')}` : 'None went into the contract';
}

const minutes = (n: number) => (n < 1 ? 'less than a minute' : n < 2 ? '1 minute' : `${Math.floor(n)} minutes`);
const part = (clause: string) => (clause === 'title' ? 'the title' : clause === 'parties' ? 'the parties' : clause);
export const clausesIn = (log: Happening[]) => log.filter(({ event }) => event === 'clause').map(({ detail }) => part(String(detail.clause)));

export function howTheyWorked({ log, revisions, mainMinutes }: { log: Happening[]; revisions: { date?: string }[]; mainMinutes: number }): Record<LineKey, string> {
  const first = log.find(({ event }) => event === 'first change');
  const end = log.find(({ event }) => event === 'hand-in');
  const clauses = clausesIn(log).join(', then ');
  return {
    'route': route(log, revisions),
    'suggestions': suggestions(asksIn(log)),
    'first change': first ? `After ${minutes(first.minutes)}` : 'No changes',
    'clauses': clauses ? clauses[0].toUpperCase() + clauses.slice(1) : 'No changes',
    'time left': end?.detail.pressed ? minutes(mainMinutes - end.minutes).replace(/^l/, 'L') : 'None, the time ran out',
  };
}

// The lines that the company picked come first.
export const inOrder = (words: Record<LineKey, string>, matters: LineKey[]): Line[] =>
  [...matters, ...lineKeys.filter((key) => !matters.includes(key))].map((key) => ({ key, name: lineNames[key], words: words[key] }));

export const matterNames = (matters: LineKey[]) => listed(matters.map((key, i) => (i ? lineNames[key].replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase()) : lineNames[key])));
