import { crc32, deflateRawSync } from 'node:zlib';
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

test('a small Word file that unpacks into a huge one is turned away before it is read', async () => {
  // A zip with one file in it. `says` is the size it claims to have when unpacked,
  // and `copies` is how many times its list names that file. More than one isn't packed.
  const zip = (contents: Buffer, says: number, copies = 1) => {
    const [name, packed] = [Buffer.from('word/document.xml'), copies > 1 ? contents : deflateRawSync(contents)];
    const how = copies > 1 ? '0000' : '0800';
    const sizes = Buffer.alloc(12);
    [crc32(contents), packed.length, says].forEach((n, i) => sizes.writeUInt32LE(n >>> 0, i * 4));
    const names = Buffer.from([name.length, 0]);
    const local = Buffer.concat([Buffer.from(`504b030414000000${how}00000000`, 'hex'), sizes, names, Buffer.alloc(2), name, packed]);
    const entry = Buffer.concat([Buffer.from(`504b0102140014000000${how}00000000`, 'hex'), sizes, names, Buffer.alloc(16), name]);
    const central = Buffer.concat(Array.from({ length: copies }, () => entry));
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    [copies, copies].forEach((n, i) => end.writeUInt16LE(n, 8 + i * 2));
    end.writeUInt32LE(central.length, 12);
    end.writeUInt32LE(local.length, 16);
    return new Uint8Array(Buffer.concat([local, central, end]));
  };
  const huge = Buffer.alloc(60 * 1024 * 1024, 'words ');
  const bomb = zip(huge, huge.length);
  expect(bomb.length).toBeLessThan(1024 * 1024);
  expect(await why(file('Bomb.docx', bomb))).toMatch(/“Bomb\.docx” is too big once it is unpacked/);
  // Nor can it list the same two megabytes many times over and say that each takes no room.
  expect(await why(file('Copies.docx', zip(Buffer.alloc(2 * 1024 * 1024, 'words '), 0, 40)))).toMatch(/“Copies\.docx” is too big once it is unpacked/);
  // Nor can it point to a second list, which the check wouldn't have added up.
  const good = Buffer.from(await word(['A good file with plenty of words.']));
  const second = Buffer.concat([Buffer.from('PK\x06\x07', 'latin1'), Buffer.alloc(16)]);
  const hidden = new Uint8Array(Buffer.concat([good.subarray(0, -22), second, good.subarray(-22)]));
  expect(await why(file('Hidden.docx', hidden))).toMatch(/can’t open “Hidden\.docx”/);
  // One that lies about its size gets only as much room as it asked for.
  const before = process.memoryUsage().arrayBuffers;
  expect(await why(file('Liar.docx', zip(huge, 100)))).toMatch(/can’t open “Liar\.docx”/);
  expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(30 * 1024 * 1024);
});
