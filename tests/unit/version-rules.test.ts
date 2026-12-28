import { expect, test } from 'vitest';
import { copyFor, fillIn, strayBracket, type CandidateCopy } from '@/lib/candidate-copy';
import { fileNames, label, missing, readClauses, writeClauses, type Trap } from '@/lib/version-rules';

const trap: Trap = {
  id: '1', decoy: false, type: 'Example', clauses: '2', whatItDoes: 'Does this', caught: 'Fixed',
  partlyCaught: 'Noticed', interviewQuestion: 'Why?',
};
const whole = {
  title: 'Test', actsFor: 'A buyer', email: 'Hello', twist: 'News',
  files: fileNames.map((name) => ({ name, text: 'Words' })),
  contract: { title: 'Agreement', parties: 'Between {other side} and us.', clauses: [
    { heading: 'Term', text: 'One year.' }, { heading: 'Price', text: '£400 a month.' },
  ] },
  modelAnswer: 'Answer', replyGuide: ['Poor', 'Good'], twistGuide: ['Poor', 'Good'], otherSides: ['Mosswell Example Limited'],
  traps: [trap, { ...trap, decoy: true, type: '', partlyCaught: '', interviewQuestion: '' }],
};

test('clauses are read one to a line, with or without numbers', () => {
  const clauses = [{ heading: 'Term', text: 'This lasts for 2.5 years. Then it ends.' }, { heading: 'Price', text: '£400 a month.' }];
  for (const typed of [
    'Term. This lasts for 2.5 years. Then it ends.\nPrice. £400 a month.',
    '1. Term. This lasts for 2.5 years. Then it ends.\n\n  2) Price.  £400 a month.  ',
    writeClauses(clauses),
  ]) expect(readClauses(typed)).toEqual({ clauses });
  expect(readClauses('')).toEqual({ clauses: [] });
  for (const wrong of ['Term. Fine.\nNo heading here', 'Term. Fine.\nPrice.', '1. Term. Fine.\n2. Price £100 a month', `Term. Fine.\n${'x'.repeat(81)}. Too long.`]) {
    expect(readClauses(wrong)).toEqual({ problem: expect.stringMatching(/^Clause 2 needs a short heading/) });
  }
});

test('the other side’s name goes in everywhere, exactly as it is written', () => {
  const copy = copyFor({
    actsFor: 'Not {other side}', email: '{other side} {Other  Side}', files: [{ name: 'Policy', text: 'About {other side}' }],
    contract: { title: '{other side} terms', parties: 'With {other side}.', clauses: [{ heading: 'Of {other side}', text: 'By {other side}.' }] },
    twist: 'From {other side}',
  }, 'A $& B');
  expect(copy).toEqual({
    actsFor: 'Not A $& B', email: 'A $& B A $& B', files: [{ name: 'Policy', text: 'About A $& B' }],
    contract: { title: 'A $& B terms', parties: 'With A $& B.', clauses: [{ heading: 'Of A $& B', text: 'By A $& B.' }] },
    twist: 'From A $& B',
  });
  expect(fillIn('No name here', 'X')).toBe('No name here');
});

test('a candidate’s copy leaves out everything it doesn’t know', () => {
  const extra = 'a marker word';
  const row = { ...whole, modelAnswer: extra, traps: [extra], files: [{ name: 'Policy', text: 'Words', note: extra }],
    contract: { ...whole.contract, note: extra, clauses: [{ heading: 'Term', text: 'One year.', trap: extra }] } };
  expect(JSON.stringify(copyFor(row as CandidateCopy, 'X'))).not.toContain(extra);
});

test('a slip in the curly brackets is noticed', () => {
  for (const wrong of ['{otherside}', '{other side', 'other side}', '{customer}', '{{other side}}']) expect(strayBracket(wrong), wrong).toBe(true);
  for (const right of ['{other side}', '{ Other side }', 'none', '']) expect(strayBracket(right), right).toBe(false);
});

test('a whole test has nothing missing, and each gap is named', () => {
  expect(missing(whole)).toEqual([]);
  const without = (change: object) => missing({ ...whole, ...change });
  expect(without({ email: '' })).toEqual(['Wording: add the email.']);
  expect(without({ files: whole.files.slice(1) })).toEqual(['Wording: add the client profile.']);
  expect(without({ contract: null })).toEqual(['Wording: add the contract’s title.', 'Wording: add the contract’s parties.', 'Wording: add the clauses.']);
  expect(without({ contract: { ...whole.contract, parties: 'Between them and us.' } })).toEqual([expect.stringContaining('write {other side} in the contract')]);
  expect(without({ twistGuide: [] })).toEqual(['Guide: add the guide to the twist.']);
  expect(without({ traps: [trap] })).toEqual(['Guide: add a decoy.']);
  expect(without({ traps: [...whole.traps, { ...trap, clauses: '2 and 3', caught: '' }] }))
    .toEqual(['Trap, clauses 2 and 3: add what counts as caught.', 'Trap, clauses 2 and 3: the contract has no clause 3.']);
  expect(without({ otherSides: [] })).toEqual(['Names: add at least one for the other side.']);
});

test('a trap is known by its clauses', () => {
  expect([label(trap), label({ decoy: true, clauses: '3 and 11' }), label({ decoy: false, clauses: '' })])
    .toEqual(['Trap, clause 2', 'Decoy, clauses 3 and 11', 'Trap']);
});
