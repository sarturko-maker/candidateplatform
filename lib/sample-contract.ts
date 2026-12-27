// A made-up contract for trying out the editor. This file is public, so it can
// never be part of a test that is sold.
import type { Contract } from './contract.ts';
import type { Edit } from './redline.ts';

export const sampleContract: Contract = {
  title: 'Plant Care Agreement',
  parties:
    'This agreement is between Mosswell Example Limited (the “Supplier”) and Larkfield Example Limited (the “Customer”). It starts on 1 March 2027.',
  clauses: [
    { heading: 'Services', text: 'The Supplier will water, feed and prune the plants at the Customer’s offices once a week, with reasonable skill and care.' },
    { heading: 'Term', text: 'This agreement lasts for one year. After that it continues until either party gives the other one month’s written notice.' },
    { heading: 'Access', text: 'The Customer will let the Supplier into its offices between 7 am and 9 am on each visit day.' },
    { heading: 'Price', text: 'The Customer will pay £400 a month, plus VAT. The price is fixed for the first year.' },
    { heading: 'Payment', text: 'The Supplier will send an invoice at the end of each month. The Customer will pay each invoice within 14 days of its date.' },
    { heading: 'Replacing plants', text: 'The Supplier will replace any plant that dies because of its poor care, at no charge and within ten working days.' },
    { heading: 'Insurance', text: 'The Supplier will keep public liability insurance of at least £2 million while this agreement lasts.' },
    { heading: 'Ending early', text: 'Either party may end this agreement at once by written notice if the other seriously breaches it and does not put that right within 21 days of being asked.' },
    { heading: 'Confidentiality', text: 'Each party will keep the other’s confidential information secret and use it only for this agreement.' },
    { heading: 'Law', text: 'The law of England and Wales governs this agreement, and its courts have exclusive jurisdiction.' },
  ],
};

// Stands in for an AI's answer until the AI panel is built in chunk 6.
export const preparedEdit: Edit = {
  target_text: 'within 14 days of its date',
  new_text: 'within 30 days of receiving it',
};
