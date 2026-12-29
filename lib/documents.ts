// Reads the words in the documents that someone adds when writing a test. It
// works in memory and keeps nothing: no file, no record and no log. An error
// from a reader can quote the document, so none is ever passed on.
import { extractTextFromBuffer } from '@adeu/core';
import { extractText, getDocumentProxy } from 'unpdf';
import { mostDocuments, mostMegabytes } from './forms.ts';

// Its message is for the person who added the document.
export class Unreadable extends Error {}
const mostPages = 100; // In one PDF.
const mostUnpacked = 25 * 1024 * 1024; // In one Word file, which is a zip.

export async function readDocuments(files: File[]): Promise<string[]> {
  if (files.length > mostDocuments) throw new Unreadable(`Add up to ${mostDocuments} files at a time.`);
  if (files.reduce((sum, file) => sum + file.size, 0) > mostMegabytes * 1024 * 1024) {
    throw new Unreadable(`Those files are too big. Together they can be up to ${mostMegabytes} MB.`);
  }
  const read: string[] = [];
  for (const file of files) read.push(await readDocument(file));
  return read;
}

async function readDocument(file: File): Promise<string> {
  const kind = /\.(pdf|docx)$/i.exec(file.name)?.[1].toLowerCase();
  if (!kind) throw new Unreadable(`“${file.name}” isn’t a PDF or Word (.docx) file. Save it as one of those, or paste its words in.`);
  let words: string;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    words = kind === 'pdf' ? await readPdf(bytes, file.name) : await readWord(bytes, file.name);
  } catch (e) {
    if (e instanceof Unreadable) throw e;
    if ((e as Error).name === 'PasswordException') {
      throw new Unreadable(`“${file.name}” needs a password. Save a copy without one, or paste its words in.`);
    }
    throw new Unreadable(`We can’t open “${file.name}”. It may be damaged. Save it again, or paste its words in.`);
  }
  if ((words.match(/\p{L}/gu)?.length ?? 0) < 10) {
    throw new Unreadable(`“${file.name}” has no words in it that we can read. It may be a scan, which is only a picture. Paste its words in instead.`);
  }
  return words;
}

async function readPdf(bytes: Uint8Array, name: string) {
  // It is told to say nothing, and not to unpack huge pictures.
  const pdf = await getDocumentProxy(bytes, { verbosity: 0, maxImageSize: 16_777_216 });
  try {
    if (pdf.numPages > mostPages) {
      throw new Unreadable(`“${name}” has ${pdf.numPages} pages. Add up to ${mostPages}, such as the part that matters most.`);
    }
    return (await extractText(pdf)).text.join('\n\n').trim();
  } finally {
    await pdf.loadingTask.destroy();
  }
}

// How big a zip says it is once unpacked, from the list at its end. Adeu's own
// unzipper goes by the same list, and gives each file no more room than it says.
export function unpackedSize(bytes: Uint8Array): number {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
  const end = zip.lastIndexOf('PK\x05\x06', zip.length - 22, 'latin1');
  if (end < 0) throw new Error('Not a zip');
  // A second list, for zips over 4 GB, which the unzipper would go by instead.
  if (end >= 20 && zip.toString('latin1', end - 20, end - 16) === 'PK\x06\x07') throw new Error('Not from Word');
  let [size, at] = [0, zip.readUInt32LE(end + 16)];
  for (let left = zip.readUInt16LE(end + 8); left; left--) {
    // The larger of its size as it is here and unpacked. A file that isn't packed
    // takes the first, whatever it says about the second.
    size += Math.max(zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 24));
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return size;
}

async function readWord(bytes: Uint8Array, name: string) {
  if (unpackedSize(bytes) > mostUnpacked) {
    throw new Unreadable(`“${name}” is too big once it is unpacked. Save a copy without its pictures, or paste its words in.`);
  }
  // As the document reads with every tracked change made. Notes at the end have
  // a heading even when there are none.
  const text = await extractTextFromBuffer(bytes, true, false);
  return text.replace(/\n---\n## (Footnotes|Endnotes)\s*(?=\n---\n|$)/g, '').trim();
}
