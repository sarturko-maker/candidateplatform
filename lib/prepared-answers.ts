// Stands in for the AI's answers, so that the site can be tried and checked
// without it. All made up. This file is public, so nothing here can be part of a
// test that is sold, and it isn't built the way a real one is.
import type { Account } from './account.ts';
import type { Asked } from './ai.ts';
import type { Edit } from './ai-chat.ts';
import type { Draft, Plan } from './draft-shape.ts';

export const preparedPlan = ({ description }: Asked, change?: string): Plan => ({
  title: description.split('\n')[0].slice(0, 60).trim() || 'Coffee machine hire',
  deal: `Harbour Example Limited hires two coffee machines for its offices, for a year.${change ? ' (This prepared plan has been changed once.)' : ''}`,
  assumptions: ['The law of England and Wales applies.', 'The candidate acts for the customer.'],
  items: [
    { decoy: false, clauses: '3', whatItDoes: 'Asks for a year’s hire in advance. The policy says monthly.', goodLawyer: 'Changes it to monthly payments.' },
    { decoy: true, clauses: '4', whatItDoes: 'Lets the supplier in to look at its own machines, which is normal.', goodLawyer: 'Leaves it alone.' },
  ],
});

export const preparedDraft = (plan: Plan): Draft => ({
  title: plan.title,
  actsFor: 'Harbour Example Limited, the customer',
  email: `Hi,

{other side} can bring the coffee machines on Monday. It’s their standard contract, so it should only need a quick look.

Can you send it back today?

Thanks,
Robin
Sales manager`,
  files: [
    { name: 'Client profile', text: 'Harbour Example Limited runs three small offices and has 60 staff. It is the customer in this deal.' },
    { name: 'Policy', text: 'Buying policy\n\n1. We pay monthly, after we receive an invoice.\n2. We don’t pay for anything a year ahead.' },
    { name: 'Playbook', text: 'Access: suppliers may visit in office hours.\nNotice: one month from either side is fine.' },
  ],
  contract: {
    title: 'Coffee Machine Hire Agreement',
    parties: 'This agreement is between {other side} (the “Supplier”) and Harbour Example Limited (the “Customer”).',
    clauses: [
      { heading: 'Hire', text: 'The Supplier will lend the Customer two coffee machines and keep them in working order.' },
      { heading: 'Term', text: 'This agreement lasts for one year. Either party may end it earlier on one month’s written notice.' },
      { heading: 'Payment', text: 'The Customer will pay £1,200 for the year on the day the machines arrive.' },
      { heading: 'Access', text: 'The Supplier may visit the Customer’s offices in office hours to inspect and mend the machines.' },
      { heading: 'Law', text: 'The law of England and Wales governs this agreement.' },
    ],
  },
  twist: 'Robin has just called. One of the offices closes in June, so Harbour will need only one machine from then on. What changes?',
  modelAnswer: 'Clause 3: pay £100 a month, after an invoice.\n\nReply: we can’t pay for the year in advance. The rest can stay as it is.\n\nTwist: add a right to give back one machine on a month’s notice.',
  replyGuide: ['Says yes, or lists every clause', 'Names the main problem but not what to do about it', 'Says what to do about it'],
  twistGuide: ['Says that nothing changes', 'Sees that the price needs another look', 'Gives a clear step that deals with it'],
  traps: [
    { decoy: false, type: 'Example', clauses: '3', whatItDoes: 'Asks for a year’s hire in advance. The policy says monthly.',
      caught: 'Changes it to monthly payments', partlyCaught: 'Splits it into two payments', interviewQuestion: 'How did you check when the customer can pay?' },
    { decoy: true, type: '', clauses: '4', whatItDoes: 'Lets the supplier in to look at its own machines, which is normal.',
      caught: 'The right to visit is as it was', partlyCaught: '', interviewQuestion: '' },
  ],
  otherSides: ['Mosswell Example Limited', 'Fernbank Example Limited', 'Ashcombe Example Limited', 'Brackenhill Example Limited'],
  notes: 'This is a prepared answer, not the AI’s own work. Look at clause 3 first.',
});

export const preparedChange = ({ contract, twist }: Draft): Partial<Draft> => ({
  contract: contract && { ...contract, clauses: contract.clauses.map((c, i) => (i ? c : { ...c, text: `${c.text} (Changed by a prepared answer.)` })) },
  twist: `${twist} (Changed by a prepared answer.)`,
  notes: 'This is a prepared answer, not the AI’s own work. Clause 1 and the twist have changed.',
});

export const preparedList = ['Clause 1 says a little more.', 'The twist says a little more.'];

// In made-up places, with numbers, so that two copies of one template don't get the same names.
export const preparedCopy = (template: Draft): Partial<Draft> => {
  const from = Math.floor(Math.random() * 9000) + 1000;
  return {
    ...preparedChange(template), title: `${template.title}, changed`,
    otherSides: ['Willowmere', 'Oakhanger', 'Thornfield', 'Peartree'].map((place, i) => `${place} ${from + i} Example Limited`),
  };
};

// Three edits to whatever contract it is given, each to the end of a clause, so that a
// candidate's side can be tried: keep one, change one and throw one out.
export function preparedEdits(contract: string[]): Edit[] {
  const whole = contract.join('\n');
  return contract.slice(2).flatMap((clause) => {
    const end = /(?:\S+\s+){4}\S+\.$/.exec(clause)?.[0];
    return end && whole.split(end).length === 2 ? [{ target_text: end, new_text: `${end.slice(0, -1)}, as the prepared answer says.` }] : [];
  }).slice(0, 3);
}

// The same for every candidate, so it says so first.
export const preparedAccount: Account = {
  howTheyWorked: 'This is a prepared example, not the AI’s own work. The real one says which clauses they took first, how they briefed an AI, and what they did with its edits.',
  whatTheyLookedAt: 'The real one says which files they opened and when, and whether the answer uses what is in them.',
  judgementCalls: [{ point: 'The real one describes a few of their choices: what they changed, what they left alone and what they raised in the reply. It quotes their own words.', quote: '' }],
};
