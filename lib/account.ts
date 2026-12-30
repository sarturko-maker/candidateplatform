// The AI's account of how a candidate worked: its shape, and what every one is checked for
// before anybody sees it. It describes. It never scores, counts, compares or advises, and it
// quotes only what is in the answer.
import type { ObjectShape } from './draft-shape.ts';

export type Account = { howTheyWorked: string; whatTheyLookedAt: string; judgementCalls: { point: string; quote: string }[] };

const text = { type: 'string' } as const;
export const accountShape: ObjectShape = {
  type: 'object', required: ['howTheyWorked', 'whatTheyLookedAt', 'judgementCalls'],
  properties: { howTheyWorked: text, whatTheyLookedAt: text, judgementCalls: { type: 'array', items: { type: 'object', required: ['point', 'quote'], properties: { point: text, quote: text } } } },
};
// In letters. All of it has to fit on one printed page with the rest of the result.
export const most = { howTheyWorked: 500, whatTheyLookedAt: 400, calls: 5, point: 300, quote: 160 };

const some = '(?:\\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const found = '(?:problems?|issues?|risks?|mistakes?|errors?|flaws?|pitfalls?|concerns?|weaknesses|points? (?:to|that) (?:find|spot|catch))';
const rules: [why: string, pattern: RegExp][] = [
  ['it gave a score', /\b(?:scor(?:e[sd]?|ing)|grade[sd]?|ratings?|percentile|pass mark|full marks|marks? (?:out )?of|(?:pass|fail)(?:es|ed)? (?:the|this) test)\b/i],
  ['it gave a score', new RegExp(`\\b${some}\\s*(?:out of\\s*${some}|/\\s*(?:5|10|20|100))\\b|\\bout of (?:a hundred|${some})\\b`, 'i')],
  ['it counted what they found', new RegExp(`\\b(?:one|none|${some}) of (?:the |its |these |those )?${some}\\b`, 'i')],
  ['it counted what they found', new RegExp(`\\b(?:${some}|all|every|each|most|half|none|many|several|few)(?: of)?(?: the| these| those| its)?(?: [\\w’'-]+)? ${found}\\b|\\b\\d+% of (?:the )?${found}`, 'i')],
  ['it used a word that we don’t use about answers', /\b(?:traps?|decoys?)\b/i],
  ['it compared them with others', /\b(?:rank(?:s|ed|ing)?|(?:other|another|most|average|typical) candidates?|(?:above|below) average|better than (?:most|others?|average|the AI)|top (?:candidate|performer|\d))\b/i],
  ['it gave advice about hiring', /\b(?:(?:to|should|would|could|not|n[’']t) (?:hire|interview|shortlist|reject)|(?:hire|hiring|interviewing|shortlist|reject) (?:them|this|the candidate)|shortlist(?:ed|ing)|recommend(?:s|ed|ation)?\b[^.]{0,30}\b(?:candidate|them|hir\w+|interview\w*)|worth (?:hiring|interviewing|meeting)|(?:good|strong|weak|poor|excellent|ideal|promising|outstanding|suitable|unsuitable|right) (?:candidate|hire|fit)|(?:suited|suitable|unsuitable|qualified|ready|right|fit) for (?:the|this|a) (?:job|role|post|position))\b/i],
  ['it guessed who they are', /\b(?:he|she|his|hers?|him)\b/i],
  ['it said what somebody didn’t bring', /\b(?:didn[’']t|did not|doesn[’']t|does not|hasn[’']t|had no|has no|never|without|rather than|instead of)\b[^.;]{0,50}\b(?:own|API) (?:AI )?key\b/i],
];
const opened = '(?:reads?(?! as| like)|reading|studie[sd]|studying|reviewed|consulted|checked|skimmed|ignored|relied on|understood)';
const plain = (words: string) => words.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Why some words can't be shown, or ''. The record shows only that a file was opened.
function wrongWith(words: string, files: string[]): string {
  const said = new RegExp(`\\b${opened}\\b[^.;]{0,30}\\b(?:${['email', ...files].map(escaped).join('|')})\\b`, 'i');
  return rules.find(([, pattern]) => pattern.test(words))?.[0] ?? (said.test(words) ? 'it said that a file was read, which nobody knows' : '');
}

// The account as it can be shown, or why it can't be. `answer` is what the candidate handed in.
export function checked(account: Account, answer: string[], files: string[]): { account: Account } | { wrong: string } {
  const handedIn = answer.map(plain);
  const isThere = (quote: string) => handedIn.some((one) => one.includes(plain(quote)));
  const { howTheyWorked, whatTheyLookedAt } = account;
  const calls = account.judgementCalls.filter(({ point }) => point).slice(0, most.calls);
  const prose = [howTheyWorked, whatTheyLookedAt, ...calls.map(({ point }) => point)];
  if (!howTheyWorked || !whatTheyLookedAt) return { wrong: 'it left a part out' };
  if (howTheyWorked.length > most.howTheyWorked || whatTheyLookedAt.length > most.whatTheyLookedAt || calls.some(({ point }) => point.length > most.point)) return { wrong: 'it was too long' };
  for (const words of prose) {
    const wrong = wrongWith(words, files);
    if (wrong) return { wrong };
    for (const [, quoted] of words.matchAll(/[“"]([^”"]+)[”"]/g)) if (!isThere(quoted.replace(/[.,;:]$/, ''))) return { wrong: 'it quoted words that aren’t in the answer' };
  }
  // A quote that isn't in the answer is dropped, and so is one that would break the rules by itself.
  const judgementCalls = calls.map(({ point, quote }) => {
    const words = quote.replace(/^[“"']+|[”"']+$/g, '').replace(/\s+/g, ' ').trim();
    return { point, quote: words && words.length <= most.quote && isThere(words) && !wrongWith(words, []) ? words : '' };
  });
  return { account: { howTheyWorked, whatTheyLookedAt, judgementCalls } };
}

// Takes the candidate's name and address out of words that they typed, such as the end of the
// reply. A part of the name goes only where it is written with a capital.
export function withoutName(words: string, { name, email }: { name: string; email: string }): string {
  const parts = name.split(/\s+/).filter((part) => part.length > 1);
  let clean = words;
  for (const whole of [email, name]) if (whole) clean = clean.replace(new RegExp(escaped(whole), 'gi'), '[name]');
  for (const part of parts) clean = clean.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(part[0].toUpperCase() + part.slice(1))}(?![\\p{L}\\p{N}])`, 'gu'), '[name]');
  return clean;
}
