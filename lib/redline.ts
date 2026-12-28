// Reads and changes the tracked changes in a contract. Server only.
import { DocumentObject, RedlineEngine } from '@adeu/core';
import { unpackedSize } from './documents.ts';
import { countWords } from './words.ts';

export type Edit = { target_text: string; new_text: string; comment?: string };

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
export async function hideTyping(file: Uint8Array) {
  const doc = await load(file);
  if (tooDeep(doc.element)) throw new Error('This isn’t a contract from the editor');
  // The contract itself, and the parts that hold its comments.
  for (const { partname, _element } of doc.pkg.parts) {
    if (!_element || !/^\/word\/(document|comments\w*)\.xml$/.test(partname)) continue;
    for (const node of [_element, ..._element.getElementsByTagName('*')]) {
      for (const { name, value } of [...node.attributes]) if (/:date(Utc)?$/.test(name)) node.setAttribute(name, minuteOf(value));
    }
  }
  return new Uint8Array(await doc.save());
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
// A contract is a few layers deep. One made to be thousands deep would take minutes to measure.
function tooDeep(top: Node) {
  for (let layer = [top], depth = 0; layer.length; depth++) {
    if (depth > 60) return true;
    layer = layer.flatMap((node) => ([...node.childNodes] as Node[]).filter((c) => c.nodeType === 1));
  }
  return false;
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
