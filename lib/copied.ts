// Finds words that an answer from the AI took from somewhere that it shouldn't.

// Every piece of text in an answer, however deep.
export function allWords(value: unknown): string[] {
  return typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(allWords) : [];
}

const run = 12; // This many words in a row, the same as in a document, count as copied.
const split = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const companies = /\b((?:[A-Z][\w&’'-]*\s+(?:(?:and|of|&)\s+)?){1,5})(?:Limited|LIMITED|Ltd|LTD|plc|PLC|LLP|LLC|Inc|INC|GmbH)\b/g;
const emails = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

// The words in `texts` that were taken from a document: long runs, the names of
// companies, and email addresses. The same position in other words is fine.
export function copied(documents: string[], texts: string[]): string[] {
  const runs = new Set<string>();
  const names = new Set<string>();
  for (const document of documents) {
    const words = split(document);
    for (let i = 0; i + run <= words.length; i++) runs.add(words.slice(i, i + run).join(' '));
    for (const [, name] of document.matchAll(companies)) names.add(split(name).join(' ').replace(/^the /, ''));
    for (const [address] of document.matchAll(emails)) names.add(address.toLowerCase());
  }
  names.delete('');
  const found = new Set<string>();
  for (const text of texts) {
    const words = split(text);
    for (let i = 0; i + run <= words.length; i++) {
      let end = i + run;
      if (!runs.has(words.slice(i, end).join(' '))) continue;
      while (end < words.length && runs.has(words.slice(end + 1 - run, end + 1).join(' '))) end++;
      found.add(words.slice(i, end).join(' '));
      i = end - 1;
    }
    const [plain, asTyped] = [` ${words.join(' ')} `, text.toLowerCase()];
    for (const name of names) if (name.includes('@') ? asTyped.includes(name) : plain.includes(` ${name} `)) found.add(name);
  }
  return [...found];
}
