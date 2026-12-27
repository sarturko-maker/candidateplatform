// Reads and changes the tracked changes in a contract. Server only.
import { DocumentObject, RedlineEngine } from '@adeu/core';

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

const load = (file: Uint8Array) => DocumentObject.load(Buffer.from(file));

const readParagraphs = (doc: DocumentObject) =>
  [...doc.element.getElementsByTagName('w:p')].map((p) =>
    [...p.getElementsByTagName('w:t')].map((t) => t.textContent ?? '').join(''));
