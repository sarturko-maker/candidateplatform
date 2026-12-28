// The shape of a plan and of a draft from the AI. The AI is given the shape, and
// whatever it sends back is checked against it before anything else happens.
import { fileNames, readClauses, readNames, untitled, writeClauses, type Trap, type Version } from './version-rules.ts';
import { longest } from './forms.ts';

export type Plan = {
  title: string;
  deal: string;
  assumptions: string[]; // What the AI chose because nobody said.
  items: { decoy: boolean; clauses: string; whatItDoes: string; goodLawyer: string }[];
};
export type Draft = Omit<Version, 'id' | 'state' | 'kind' | 'companyName' | 'about' | 'candidates' | 'inUse' | 'traps'> & { traps: Omit<Trap, 'id'>[] };

// The parts of JSON Schema that we use.
type Shape =
  | { type: 'string'; enum?: string[] }
  | { type: 'boolean' }
  | { type: 'array'; items: Shape }
  | { type: 'object'; properties: Record<string, Shape>; required: string[] };
export type ObjectShape = Extract<Shape, { type: 'object' }>;

const text: Shape = { type: 'string' };
const list = (items: Shape): Shape => ({ type: 'array', items });
const whole = (properties: Record<string, Shape>): ObjectShape => ({ type: 'object', properties, required: Object.keys(properties) });

export const planShape = whole({
  title: text, deal: text, assumptions: list(text),
  items: list(whole({ decoy: { type: 'boolean' }, clauses: text, whatItDoes: text, goodLawyer: text })),
});
const { otherSides, ...parts } = {
  title: text, actsFor: text, email: text,
  files: list(whole({ name: { type: 'string', enum: fileNames }, text })),
  contract: whole({ title: text, parties: text, clauses: list(whole({ heading: text, text })) }),
  twist: text, modelAnswer: text, replyGuide: list(text), twistGuide: list(text),
  traps: list(whole({
    decoy: { type: 'boolean' }, type: text, clauses: text, whatItDoes: text, caught: text, partlyCaught: text, interviewQuestion: text,
  })),
  otherSides: list(text), notes: text,
};
export const draftShape = whole({ ...parts, otherSides });
// For a change: only the parts that change. The names stay as they are.
export const changeShape: ObjectShape = { ...whole(parts), required: [] };
// For a copy of a template: the same, and always with new names.
export const copyShape: ObjectShape = { ...whole({ ...parts, otherSides }), required: ['otherSides'] };
export const listShape = whole({ changes: list(text) });

// Gives back what was sent, with only the parts that the shape names. Throws if
// one is missing, too long or of the wrong kind.
export function fit(shape: Shape, value: unknown): unknown {
  const wrong = () => new Error('Wrong shape'); // Says nothing of what was in it.
  if (shape.type === 'boolean') {
    if (typeof value !== 'boolean') throw wrong();
    return value;
  }
  if (shape.type === 'string') {
    const words = value === null ? '' : typeof value === 'number' ? String(value) : value;
    if (typeof words !== 'string' || words.length > longest || (shape.enum && !shape.enum.includes(words))) throw wrong();
    return words.replaceAll('\r\n', '\n').trim();
  }
  if (shape.type === 'array') {
    if (!Array.isArray(value) || value.length > 200) throw wrong();
    return value.map((item) => fit(shape.items, item));
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw wrong();
  const given = value as Record<string, unknown>;
  return Object.fromEntries(Object.entries(shape.properties).flatMap(([name, inner]) => {
    if (given[name] === undefined && !shape.required.includes(name)) return [];
    return [[name, fit(inner, given[name])]];
  }));
}

const oneLine = (words: string) => words.replace(/\s*\n\s*/g, ' ').trim();

// Puts a draft into the form that the site's own pages save, so that opening one
// and saving it by hand changes nothing.
export function tidy(draft: Draft): Draft {
  const clauses = (draft.contract?.clauses ?? []).map((c) => ({
    heading: oneLine(c.heading).replace(/^\d+[.)]\s*/, '').replace(/\.+$/, ''),
    text: oneLine(c.text).replace(/^\d+[.)]\s+/, ''),
  }));
  return {
    ...draft,
    title: oneLine(draft.title).slice(0, 200) || untitled,
    files: fileNames.map((name) => ({ name, text: draft.files.find((f) => f.name === name)?.text ?? '' })),
    contract: draft.contract && { ...draft.contract, title: oneLine(draft.contract.title), clauses: readClauses(writeClauses(clauses)) },
    replyGuide: draft.replyGuide.map(oneLine).filter(Boolean),
    twistGuide: draft.twistGuide.map(oneLine).filter(Boolean),
    traps: draft.traps.map((t) => ({ ...t, type: t.type.slice(0, 200), clauses: t.clauses.slice(0, 200) })),
    otherSides: readNames(draft.otherSides).names,
  };
}
