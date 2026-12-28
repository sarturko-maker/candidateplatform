import { afterEach, expect, test, vi } from 'vitest';
import { readDocuments, Unreadable } from '@/lib/documents';
import { lockedPdf, pdf, word } from '../made-up-files';

const file = (name: string, bytes: Uint8Array) => new File([bytes as Uint8Array<ArrayBuffer>], name);
const why = async (...files: File[]) => {
  const e = await readDocuments(files).then(() => null, (e: unknown) => e);
  expect(e).toBeInstanceOf(Unreadable); // Anything else could carry words from the document.
  return (e as Error).message;
};
afterEach(() => vi.restoreAllMocks());

test('the words are read from PDF and Word files, page by page and row by row', async () => {
  const [fromPdf, fromWord] = await readDocuments([
    file('Playbook.pdf', pdf([['Liability: twelve months of fees.', 'Notice: one month.'], ['Law: England & Wales (always).']])),
    file('Policy.DOCX', await word(['Buying policy for everyone.'], [['Topic', 'We accept'], ['Payment', '30 days']])),
  ]);
  expect(fromPdf.replace(/\s+/g, ' ').trim()).toBe('Liability: twelve months of fees. Notice: one month. Law: England & Wales (always).');
  expect(fromWord).toContain('Buying policy for everyone.');
  expect(fromWord).toMatch(/Payment \| 30 days/);
  expect(fromWord).not.toMatch(/Footnotes|Endnotes/);
  expect(await readDocuments([])).toEqual([]);
});

test('a file that can’t be used is turned away, with the reason and what to do', async () => {
  const text = new TextEncoder().encode('Just some words');
  expect(await why(file('Scan.pdf', pdf([[], []])))).toMatch(/“Scan\.pdf” has no words in it.*scan/s);
  expect(await why(file('Empty.docx', await word([''])))).toMatch(/“Empty\.docx” has no words in it/);
  expect(await why(file('Locked.pdf', lockedPdf(['Words'])))).toMatch(/“Locked\.pdf” needs a password/);
  expect(await why(file('Old.doc', text))).toMatch(/PDF or Word \(\.docx\)/);
  expect(await why(file('Fake.pdf', text))).toMatch(/can’t open “Fake\.pdf”/);
  expect(await why(file('Fake.docx', new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])))).toMatch(/can’t open “Fake\.docx”/);
  expect(await why(...Array.from({ length: 11 }, () => file('a.pdf', text)))).toMatch(/10 files/);
  expect(await why(file('Big.pdf', new Uint8Array(4 * 1024 * 1024 + 1)))).toMatch(/4 MB/);
  expect(await why(file('Long.pdf', pdf(Array.from({ length: 101 }, () => ['A page of words'])))))
    .toMatch(/“Long\.pdf” has 101 pages.*100/s);
});

test('nothing from a document is written to a log, even when the document is damaged', async () => {
  const logged: unknown[] = [];
  for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, name).mockImplementation((...words) => { logged.push(...words); });
  }
  const whole = Buffer.from(pdf([['Marker-in-a-document stays here.']])).toString('latin1');
  for (const damaged of [
    whole.replace('/Length', '/Lenght'), whole.replace('startxref', 'startxxx').replace('/Root 1 0 R', ''), whole.slice(0, whole.length / 2),
    whole.replace(' Tj', ' Marker-in-a-document Tj'), whole.replace('endstream', ''),
  ]) {
    const found = await readDocuments([file('Damaged.pdf', new Uint8Array(Buffer.from(damaged, 'latin1')))]).catch((e: Error) => e);
    if (found instanceof Error) {
      expect(found).toBeInstanceOf(Unreadable);
      expect(`${found.message} ${found.stack} ${String(found.cause)}`).not.toContain('Marker');
    }
  }
  expect(logged).toEqual([]);
});
