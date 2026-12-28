// What a candidate gets of a test. This is the only way from a test version to a
// candidate's screen: read the version with these columns and no others, then
// send what copyFor gives back. tests/browser/leaks.test.ts checks what arrives.
import type { Contract } from './contract.ts';

export type CandidateCopy = {
  actsFor: string; // Who the candidate acts for.
  email: string;
  files: { name: string; text: string }[];
  contract: Contract | null;
  twist: string;
};
export const candidateColumns = 'acts_for as "actsFor", email, files, contract, twist';

export const otherSide = '{other side}';
const placeholder = /\{\s*other\s+side\s*\}/gi;

export const fillIn = (text: string, name: string) => text.replace(placeholder, () => name);
export const namesOtherSide = (text: string) => text.search(placeholder) >= 0;
// Curly brackets that aren't {other side} are a slip, which a candidate would see.
// Gives back the first slip and what is in it, or "" if there is none.
export const strayBracket = (text: string) => /\{[^{}\n]{0,40}\}?|\}/.exec(fillIn(text, ''))?.[0] ?? '';

// Picks out each part by name, so that anything else in the row stays behind.
export function copyFor({ actsFor, email, files, contract, twist }: CandidateCopy, name: string): CandidateCopy {
  const fill = (text: string) => fillIn(text, name);
  return {
    actsFor: fill(actsFor),
    email: fill(email),
    files: files.map((file) => ({ name: file.name, text: fill(file.text) })),
    contract: contract && {
      title: fill(contract.title),
      parties: fill(contract.parties),
      clauses: contract.clauses.map((c) => ({ heading: fill(c.heading), text: fill(c.text) })),
    },
    twist: fill(twist),
  };
}
