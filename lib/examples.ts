// Something to look at beside each box when writing a test. All made up, and in
// line with the made-up test in db/sample-data.sql. This file is public, so
// never put anything from a real test in it.
export const examples: Record<string, string> = {
  description: `A test for a contracts lawyer with about three years’ experience.

They act for the customer, a small company that is hiring coffee machines for its offices. It cares most about being able to leave early and about not paying in advance.

People we interview often miss what happens to the price after the first year.`,
  actsFor: 'Harbour Example Limited, the customer',
  email: `Hi,

Good news: {other side} can start looking after our office plants on 1 March.

It’s their standard contract, so I don’t expect any problems. Can you turn it round today?

Thanks,
Robin
Sales manager`,
  'client-profile': 'Harbour Example Limited runs three small offices and has 60 staff. It is the customer in this deal. Plants matter to it because clients visit every day.',
  policy: `Buying policy

1. We pay 30 days after we receive an invoice.
2. A contract worth less than £10,000 a year needs no approval from the board.`,
  playbook: `Notice: one month from either side is fine.
Liability: we accept a cap of a year’s fees, as long as it works both ways.
Law: England and Wales.`,
  contractTitle: 'Plant Care Agreement',
  parties: 'This agreement is between {other side} (the “Supplier”) and Harbour Example Limited (the “Customer”).',
  clauses: `Services. The Supplier will water and feed the plants once a week.
Price. The Customer will pay £400 a month, plus VAT.
The Supplier will replace any plant that dies because of its poor care.`,
  twist: 'Robin has just called. Harbour is closing one of its three offices in June. {other side} doesn’t know yet. What changes?',
  modelAnswer: `Clause 5: pay within 30 days of receiving the invoice.

Reply: we can’t pay in 14 days. The rest can stay as it is.

Twist: add a right to drop an office on one month’s notice.`,
  replyGuide: `Says yes, or lists every clause
Names the main problem but not what to do about it
Says what to do about it, and by when`,
  twistGuide: `Says that nothing changes
Sees that the price or the visits need another look
Gives wording, or a clear step, that deals with it`,
  whatItDoes: 'Asks for payment in 14 days. The policy says 30 days from when the invoice arrives.',
  caught: 'Changes it to 30 days or more',
  partlyCaught: 'Gives a few days more, but fewer than 30',
  interviewQuestion: 'How did you decide how long the customer should have to pay?',
};
