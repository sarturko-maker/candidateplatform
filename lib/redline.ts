// Reads and changes the tracked changes in a contract. Server only.
import { DocumentObject, RedlineEngine } from '@adeu/core';
import type { Edit } from './ai-chat.ts';
import { unpackedSize } from './documents.ts';
import { countWords } from './words.ts';

// Applies one AI answer to the contract as last saved, one edit at a time, so
// that a refused edit doesn't block the rest. `start` is a whole second, later
// than any earlier edit. Each edit's time identifies it afterwards.
export async function applyAiEdits(file: Uint8Array, edits: Edit[], candidate: string, start: number) {
  const doc = await load(file);
  const applied: (Edit & { stamp: string })[] = [];
  const refused: (Edit & { reason: string })[] = [];
  for (const [i, edit] of edits.entries()) {
    const time = new Date(start + i * 1000);
    try {
      await new RedlineEngine(doc, candidate, { timestamp: time }).process_batch([{ type: 'modify', ...edit }]);
      applied.push({ ...edit, stamp: time.toISOString().replace(/\.\d+Z$/, 'Z') });
    } catch (e) {
      refused.push({ ...edit, reason: (e as Error).message });
    }
  }
  return { file: new Uint8Array(await doc.save()), applied, refused };
}

// The contract in pieces, paragraph by paragraph, with the time at which each piece was added
// or taken out. The last piece of a paragraph is its end, which can be either too.
type Piece = { words: string; added?: string; gone?: string };
async function inPieces(file: Uint8Array): Promise<Piece[][]> {
  const doc = await load(file);
  return [...doc.element.getElementsByTagName('w:p')].map((p) => {
    const pieces: Piece[] = [];
    for (const t of p.getElementsByTagName('*')) {
      if (!t.textContent || (t.tagName !== 'w:t' && t.tagName !== 'w:delText')) continue;
      const piece: Piece = { words: t.textContent };
      for (let up = t.parentNode as Node | null; up && up !== p; up = up.parentNode as Node | null) {
        if (up.tagName === 'w:ins') piece.added = up.getAttribute('w:date') ?? '';
        if (up.tagName === 'w:del') piece.gone = up.getAttribute('w:date') ?? '';
      }
      pieces.push(piece);
    }
    const marks = child(p, 'w:pPr') && child(child(p, 'w:pPr')!, 'w:rPr');
    const time = (name: string) => (marks && child(marks, name))?.getAttribute('w:date') ?? undefined;
    return [...pieces, { words: '\n', added: time('w:ins'), gone: time('w:del') }];
  });
}
// Added and then taken out again. The editor drops these words when it opens the file.
const dropped = ({ added, gone }: Piece) => added !== undefined && gone !== undefined;

// The contract with its changes, a list of pieces for each paragraph, for a page to show or an AI to read.
export type Shown = { words: string; change?: 'added' | 'gone' };
export async function withChanges(file: Uint8Array): Promise<Shown[][]> {
  return (await inPieces(file)).map((paragraph) => paragraph.reduce<Shown[]>((all, piece) => {
    const change = piece.added !== undefined ? 'added' : piece.gone !== undefined ? 'gone' : undefined;
    // The end of a paragraph shows only if it was added or taken out itself.
    if (dropped(piece) || (piece.words === '\n' && !change)) return all;
    const words = piece.words === '\n' ? '¶' : piece.words;
    const last = all.at(-1);
    if (last && last.change === change) last.words += words;
    else all.push({ words, ...(change && { change }) });
    return all;
  }, []));
}

// What each edit has left in the contract, found by its time: the words that it added and took
// out, with a bar wherever anything else comes between them. Nothing for one that is gone.
// Goes through the contract once, however many edits there are.
function traces(contract: Piece[][]) {
  const found = new Map<string, { trace: string; sign: string; at: number }>();
  let at = 0;
  for (const paragraph of contract) for (const piece of paragraph) {
    if (dropped(piece)) continue;
    at++;
    const stamp = piece.added ?? piece.gone;
    if (stamp === undefined) continue;
    const sign = piece.added === undefined ? '-' : '+';
    const last = found.get(stamp);
    const beside = last?.at === at - 1;
    const label = beside && last.sign === sign ? '' : `${last && !beside ? '|' : ''}[${sign}]`; // The editor can save one piece as several.
    found.set(stamp, { trace: (last?.trace ?? '') + label + piece.words, sign, at });
  }
  return (stamp: string) => found.get(stamp)?.trace ?? '';
}

// `date` is when they were added, and `before` and `after` are the words on either side.
const mostTaken = 100; // For one edit. Only a contract made to be slow to read has more.
export type Taken = { words: string; date: string; before: string; after: string };
// The words that an edit took out and that were themselves an addition, by the candidate or by
// an earlier edit. The file can't hold them once the editor has opened it, so undoing the edit
// puts them back from here, between the words that would then be on either side.
function takenBy(contract: Piece[][], stamp: string): Taken[] {
  return contract.flatMap((paragraph) => {
    const undone: { words: string; date?: string }[] = []; // The paragraph without the edit.
    for (const { words, added, gone } of paragraph.slice(0, -1)) {
      const taken = gone === stamp && added !== undefined && added !== stamp;
      if (added === stamp || (gone !== undefined && gone !== stamp)) continue;
      const last = undone.at(-1);
      if (last && last.date === (taken ? added : undefined)) last.words += words;
      else undone.push({ words, ...(taken && { date: added }) });
    }
    // They go back in order, so the earlier ones are there already and the later ones aren't.
    return undone.flatMap(({ words, date }, i) => {
      if (date === undefined) return [];
      let [before, after] = ['', ''];
      for (let n = i - 1; n >= 0 && before.length < 30; n--) before = undone[n].words.slice(-30) + before;
      for (let n = i + 1; n < undone.length && after.length < 30; n++) if (undone[n].date === undefined) after += undone[n].words.slice(0, 30);
      return [{ words, date, before: before.slice(-30), after: after.slice(0, 30) }];
    });
  }).slice(0, mostTaken);
}

// Puts them back once the edit has been undone, as a change by the candidate with the date they
// had, so that an earlier edit by the AI counts as it did before. `lost` is what has no place now.
export async function giveBack(file: Uint8Array, taken: Taken[], candidate: string): Promise<{ file: Uint8Array<ArrayBuffer>; lost: string[] }> {
  const doc = await load(file);
  const all = [...doc.element.getElementsByTagName('w:p')];
  const textsOf = (p: Node) => [...p.getElementsByTagName('w:t')].filter((t) => !inside(t, p, 'w:del'));
  const read = (texts: Node[]) => texts.map((t) => t.textContent ?? '').join('');
  const seen = all.map(textsOf);
  const paragraphs = seen.map(read);
  let id = 0;
  for (const node of doc.element.getElementsByTagName('*')) id = Math.max(id, Number(node.getAttribute('w:id')) || 0);
  const lost = taken.filter((one) => {
    const place = placeOf(one, paragraphs);
    if (!place) return true;
    const p = all[place.paragraph];
    const page = p.ownerDocument!;
    const make = (name: string, inner: Node | Text, attributes: Record<string, string> = {}) => {
      const node = page.createElement(name);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      node.appendChild(inner as Node);
      return node;
    };
    // Before the first letter that comes after it, and so after anything struck out here.
    let left = place.at;
    const next = seen[place.paragraph].find((t) => left < (t.textContent ?? '').length || ((left -= (t.textContent ?? '').length), false));
    const beside = (next ?? seen[place.paragraph].at(-1))?.parentNode as Node | undefined;
    const look = beside && child(beside, 'w:rPr');
    const run = make('w:r', make('w:t', page.createTextNode(one.words), { 'xml:space': 'preserve' }));
    if (look) run.insertBefore(look.cloneNode(true), run.firstChild);
    const added = make('w:ins', run, { 'w:id': String(++id), 'w:author': candidate, 'w:date': one.date });
    if (next) {
      let at = left ? splitText(next, left) : next;
      while (at.parentNode !== p) at = splitBefore(at);
      p.insertBefore(added, at);
    } else p.appendChild(added);
    seen[place.paragraph] = textsOf(p);
    paragraphs[place.paragraph] = read(seen[place.paragraph]);
    return false;
  }).map(({ words }) => words);
  return { file: new Uint8Array(await doc.save()), lost };
}
// Cuts one piece of text in two, and gives back the second.
function splitText(t: Node, at: number) {
  const words = t.textContent ?? '';
  const rest = t.cloneNode(true) as Node;
  for (const [node, text] of [[t, words.slice(0, at)], [rest, words.slice(at)]] as const) {
    node.textContent = text;
    node.setAttribute('xml:space', 'preserve');
  }
  t.parentNode!.insertBefore(rest, t.nextSibling);
  return rest;
}
// Cuts whatever holds a node in two, just before it, and gives back the second half. If the
// node comes first there, that is the whole of it.
function splitBefore(node: Node) {
  const holder = node.parentNode as Node;
  const isLook = (other: unknown) => (other as Node).tagName === 'w:rPr';
  if (!node.previousSibling || (isLook(node.previousSibling) && !node.previousSibling.previousSibling)) return holder;
  const rest = holder.cloneNode(false) as Node;
  const look = child(holder, 'w:rPr');
  if (look) rest.appendChild(look.cloneNode(true));
  for (let one: Node | null = node; one;) { const following = one.nextSibling as Node | null; rest.appendChild(one); one = following; }
  holder.parentNode!.insertBefore(rest, holder.nextSibling);
  return rest;
}
// Where words belong in the contract as it now reads. Whoever undid the edit may have changed
// the words around it since, so less and less of them has to match. Null if no place does, or two do.
export function placeOf({ before, after }: Pick<Taken, 'before' | 'after'>, paragraphs: string[]): { paragraph: number; at: number } | null {
  if (!before && !after) { // They were all of their paragraph.
    const paragraph = paragraphs.indexOf('');
    return paragraph >= 0 && paragraphs.indexOf('', paragraph + 1) < 0 ? { paragraph, at: 0 } : null;
  }
  for (const [left, right] of [[30, 30], [8, 8], [30, 0], [0, 30], [8, 0], [0, 8]]) {
    const start = left ? before.slice(-left) : '';
    const words = start + after.slice(0, right);
    if (!words) continue;
    const places: { paragraph: number; at: number }[] = [];
    for (let paragraph = 0; paragraph < paragraphs.length && places.length < 2; paragraph++) { // Two are as bad as a thousand.
      for (let at = paragraphs[paragraph].indexOf(words); at >= 0 && places.length < 2; at = paragraphs[paragraph].indexOf(words, at + 1)) places.push({ paragraph, at: at + start.length });
    }
    if (places.length === 1) return places[0];
  }
  return null;
}

// What became of an AI's edit. `was` is what it left in the contract when it went in.
export type Outcome = 'kept' | 'changed' | 'thrown out' | 'no change' | 'refused';
export type LoggedEdit = Edit & { stamp?: string; was?: string; taken?: Taken[]; outcome?: Outcome; fresh?: true }; // No outcome if it never went in.
// `fresh` until the page's next save shows that it has the edits.
export type Logged = { id: number; edits: LoggedEdit[] };

// The record of every edit, brought up to date with the contract.
export async function followUp(file: Uint8Array, asks: Logged[]): Promise<Logged[]> {
  if (!asks.some((ask) => ask.edits.some(({ stamp }) => stamp))) return asks;
  const contract = await inPieces(file);
  const trace = traces(contract);
  return asks.map((ask) => ({ ...ask, edits: ask.edits.map(({ fresh, ...edit }) => {
    if (!edit.stamp) return edit;
    const is = trace(edit.stamp);
    const was = edit.was ?? is;
    const taken = edit.taken ?? takenBy(contract, edit.stamp); // The first time, before the editor has opened it.
    // One that only took out earlier additions leaves no mark, so there is nothing to throw out.
    const outcome = !was ? (taken.length ? 'kept' : 'no change') : !is ? 'thrown out' : is === was ? 'kept' : 'changed';
    return { ...edit, was, taken, outcome };
  }) }));
}

// Puts one answer's edits into the contract, signed by the candidate. Each has a time of its
// own, later than any earlier edit's, by which it is known afterwards.
export async function putIn(file: Uint8Array, asks: Logged[], which: number, candidate: string) {
  const ask = asks.find(({ id }) => id === which)!;
  const others = asks.filter((other) => other !== ask).flatMap((other) => other.edits.flatMap((edit) => (edit.stamp ? Date.parse(edit.stamp) : [])));
  const start = Math.max(Math.ceil(Date.now() / 1000) * 1000, ...others.map((time) => time + 1000));
  const words = ask.edits.map(({ target_text, new_text }) => ({ target_text, new_text }));
  const { file: after, applied } = await applyAiEdits(file, words, candidate, start);
  const stamps = new Map(applied.map(({ stamp }) => [(Date.parse(stamp) - start) / 1000, stamp]));
  const edits = words.map((edit, i): LoggedEdit => ({ ...edit, ...(stamps.has(i) ? { stamp: stamps.get(i) } : { outcome: 'refused' }) }));
  const now = await followUp(after, asks.map((other) => (other === ask ? { id: which, edits } : other)));
  return { file: after, asks: now.map((one) => (one.id === which ? { id: which, edits: one.edits.map((edit) => ({ ...edit, fresh: true as const })) } : one)) };
}

// The contract as it was before anyone changed it, one line for each paragraph:
// additions are taken out and deletions put back.
export async function originalParagraphs(file: Uint8Array) {
  const doc = await load(file);
  new RedlineEngine(doc, 'site').reject_all_revisions();
  return readParagraphs(doc);
}

// The contract as it now stands, with every change made.
export async function currentParagraphs(file: Uint8Array) {
  const doc = await load(file);
  new RedlineEngine(doc, 'site').accept_all_revisions();
  return readParagraphs(doc);
}

// Reads the Word file that the editor sent with a save, or null if it isn't one.
export const mostContract = 1024 * 1024;
export function readContract(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  try {
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // A Word file is a zip.
    return isZip && bytes.length <= mostContract && unpackedSize(bytes) <= 10 * mostContract ? new Uint8Array(bytes) : null;
  } catch {
    return null;
  }
}

// The editor dates every letter that someone types, and every comment, to the millisecond. We tell
// candidates that we don't record each key they press, so only the minute is kept.
// Times in any other form are left as they are.
export const minuteOf = (time: string) => time.replace(/^(\d{4}-\d\d-\d\dT\d\d:\d\d):\d\d\.\d+Z$/, '$1:00.001Z');
const times = ['w:date', 'w16du:dateUtc', 'w16cex:dateUtc'];
// Null if it can't be a contract from the editor.
export async function hideTyping(file: Uint8Array) {
  const doc = await load(file).catch(() => null);
  for (const { partname, _element } of doc?.pkg.parts ?? []) {
    const nodes = _element ? everyNode(_element) : [];
    // Saving looks for each name in this list in the whole file. Word lists about ten.
    if (!nodes || (_element?.getAttribute('mc:Ignorable') ?? '').length > 1000) return null;
    // The contract itself, and the parts that hold its comments.
    if (!/^\/word\/(document|comments\w*)\.xml$/.test(partname)) continue;
    for (const node of nodes) for (const name of times) {
      const time = node.getAttribute(name);
      if (time) node.setAttribute(name, minuteOf(time));
    }
  }
  return doc && new Uint8Array(await doc.save());
}
// Everything in one part of the file, or null if someone has made it to be slow to read.
// 12,000 typed letters come to 60,000 elements, a few layers deep.
function everyNode(top: Node) {
  const found: Node[] = [];
  const next = [{ node: top, depth: 0, paragraphs: 0 }];
  for (let at = next.pop(); at; at = next.pop()) {
    const paragraphs = at.paragraphs + (at.node.tagName === 'w:p' ? 1 : 0);
    if (found.push(at.node) > 200_000 || at.depth > 60 || paragraphs > 3) return null;
    for (const node of [...at.node.childNodes] as Node[]) if (node.nodeType === 1) next.push({ node, depth: at.depth + 1, paragraphs });
  }
  return found;
}

// The words added and deleted, and the parts of the contract that have a change in
// them, in order: "title", "parties", or the number of a clause as it was at the start.
export async function measure(file: Uint8Array) {
  const doc = await load(file);
  let [added, deleted, place] = [0, 0, 0];
  const parts = new Set<string>();
  for (const p of doc.element.getElementsByTagName('w:p')) {
    let [ins, del] = ['', ''];
    // Changes that touch are one change, because the editor saves each typed letter as its own.
    const count = () => { added += countWords(ins); deleted += countWords(del); ins = del = ''; };
    let changed = has(p, 'w:ins') || has(p, 'w:del');
    for (const t of p.getElementsByTagName('*')) {
      if (t.tagName !== 'w:t' && t.tagName !== 'w:delText') continue;
      const [added, gone] = [inside(t, p, 'w:ins'), inside(t, p, 'w:del')];
      const words = t.textContent ?? '';
      if (!words || (added && gone)) continue; // Added and then taken out again.
      if (added) ins += words; else if (gone) del += words; else count();
      if (added || gone) changed = true;
    }
    count();
    if (changed) parts.add(place === 0 ? 'title' : place === 1 ? 'parties' : String(place - 1));
    // A paragraph that the candidate split in two still counts as one.
    if (!has(p, 'w:ins')) place++;
  }
  return { added, deleted, parts: [...parts] };
}
type Node = ReturnType<DocumentObject['element']['getElementsByTagName']>[number];
const child = (node: Node, name: string) => ([...node.childNodes] as Node[]).find((c) => c.tagName === name);
// Whether the end of a paragraph was itself added or deleted.
function has(p: Node, name: string) {
  const properties = child(p, 'w:pPr');
  const mark = properties && child(properties, 'w:rPr');
  return !!mark && !!child(mark, name);
}
function inside(node: Node, top: Node, name: string) {
  for (let up = node.parentNode as Node | null; up && up !== top; up = up.parentNode as Node | null) if (up.tagName === name) return true;
  return false;
}

const load = (file: Uint8Array) => DocumentObject.load(Buffer.from(file));

const readParagraphs = (doc: DocumentObject) =>
  [...doc.element.getElementsByTagName('w:p')].map((p) =>
    [...p.getElementsByTagName('w:t')].map((t) => t.textContent ?? '').join(''));
