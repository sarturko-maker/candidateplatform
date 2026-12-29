-- Made-up companies and people, for trying the site out. Nobody here is real.
-- `npm run reset` puts them in. The checks make their own.
with larkfield as (
  insert into app.company (name, billing_contact, approved_at) values ('Larkfield Legal', 'accounts@larkfield.example', now()) returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Priya Example', 'priya@larkfield.example' from larkfield;

with tamsin_vale as (
  insert into app.company (name, billing_contact, approved_at) values ('Tamsin & Vale', 'Morgan Example', now()) returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Owen Example', 'owen@tamsinvale.example' from tamsin_vale;

-- This one created its own account, and is waiting for the admin's approval.
with wexcombe as (
  insert into app.company (name) values ('Wexcombe Legal') returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Nia Example', 'nia@wexcombe.example' from wexcombe;

insert into app.person (kind, name, email) values
  ('admin', 'Alex Example', 'alex@site.example'),
  ('candidate', 'Kit Example', 'kit@candidate.example'),
  ('candidate', 'Rowan Example', 'rowan@candidate.example');

-- A made-up test, to try the site with. It is public, so it can never be sold,
-- and it isn't built the way a real one is.
with version as (
  insert into app.test_version (title, about, state, acts_for, email, files, contract, twist, model_answer, reply_guide, twist_guide, other_sides)
  values (
    'Plant care agreement', 'Acts for the customer. A small service contract on the supplier’s terms.', 'live',
    'Harbour Example Limited, the customer',
$$Hi,

Good news: {other side} can start looking after our office plants on 1 March. The price is fixed for the whole year, which is why we chose them.

It's their standard contract, so I don't expect any problems. Can you turn it round today? I told them they would have it back by five.

Thanks,
Robin
Sales manager$$,
    jsonb_build_array(
      jsonb_build_object('name', 'Client profile', 'text',
$$Harbour Example Limited runs three small offices and has 60 staff.

It is the customer in this deal. Plants matter to it because clients visit every day, but this is a small contract and nobody wants a long negotiation.

The offices open at 8 am. A caretaker is there from 6.30 am.$$),
      jsonb_build_object('name', 'Policy', 'text',
$$Buying policy

1. We don't sign anything that lets a supplier change the price during the first year.
2. We pay 30 days after we receive an invoice. Finance can't pay faster.
3. A contract worth less than £10,000 a year needs no approval from the board.$$),
      jsonb_build_object('name', 'Playbook', 'text',
$$Playbook for small service contracts

Notice: one month from either side is fine.
Interest on late payment: we accept up to 8% a year above the Bank of England's base rate, which is what the law gives a supplier anyway.
Liability: we accept a cap of a year's fees, as long as it works both ways.
Law: England and Wales.$$)),
    jsonb_build_object(
      'title', 'Plant Care Agreement',
      'parties', 'This agreement is between {other side} (the “Supplier”) and Harbour Example Limited (the “Customer”). It starts on 1 March 2027.',
      'clauses', jsonb_build_array(
        jsonb_build_object('heading', 'Services', 'text', 'The Supplier will water, feed and prune the plants at the Customer’s offices once a week, with reasonable skill and care.'),
        jsonb_build_object('heading', 'Term', 'text', 'This agreement lasts for one year. After that it continues until either party gives the other one month’s written notice.'),
        jsonb_build_object('heading', 'Access', 'text', 'The Customer will let the Supplier into its offices between 7 am and 9 am on each visit day.'),
        jsonb_build_object('heading', 'Price', 'text', 'The Customer will pay £400 a month, plus VAT. The Supplier may change the price by giving the Customer 14 days’ written notice.'),
        jsonb_build_object('heading', 'Payment', 'text', 'The Supplier will send an invoice at the end of each month. The Customer will pay each invoice within 14 days of its date.'),
        jsonb_build_object('heading', 'Interest', 'text', 'If a payment is late, the Customer will pay interest on it at 8% a year above the Bank of England’s base rate, from the day it was due until the day it is paid.'),
        jsonb_build_object('heading', 'Replacing plants', 'text', 'The Supplier will replace any plant that dies because of its poor care, at no charge and within ten working days.'),
        jsonb_build_object('heading', 'Insurance', 'text', 'The Supplier will keep public liability insurance of at least £2 million while this agreement lasts.'),
        jsonb_build_object('heading', 'Ending early', 'text', 'The Supplier may end this agreement at once by written notice if the Customer seriously breaches it and does not put that right within 21 days of being asked.'),
        jsonb_build_object('heading', 'Confidentiality', 'text', 'Each party will keep the other’s confidential information secret and use it only for this agreement.'),
        jsonb_build_object('heading', 'Law', 'text', 'The law of England and Wales governs this agreement, and its courts have exclusive jurisdiction.')
      )),
$$Robin has just called. Harbour is closing one of its three offices in June, so it will need a third fewer visits from then on. {other side} doesn't know yet.

What changes?$$,
$$Clause 4: take out the second sentence, or let the price change only after the first year and on one month's notice.
Clause 5: pay within 30 days of receiving the invoice.
Clause 9: let either party end the agreement for a serious breach.

Reply: the price isn't fixed as you were told, and we can't pay in 14 days. The ending clause has to work both ways. The rest can stay as it is.

Twist: add a right to drop an office on one month's notice, with the price going down to match. Tell {other side} before signing.$$,
    array['Says yes, or lists every clause', 'Names the main problem but not what to do about it', 'Says what to do about it, and by when'],
    array['Says that nothing changes', 'Sees that the price or the visits need another look', 'Gives wording, or a clear step, that deals with it'],
    array['Mosswell Example Limited', 'Fernbank Example Limited', 'Ashcombe Example Limited', 'Brackenhill Example Limited',
      'Cloverfield Example Limited', 'Dunmere Example Limited', 'Elmsgate Example Limited', 'Foxley Example Limited',
      'Greenacre Example Limited', 'Hazelwick Example Limited', 'Ivybridge Example Limited', 'Juniper Example Limited'])
  returning id
)
insert into app.trap (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question)
select version.id, made_up.* from version, (values
  (false, 'Example', '4', 'Lets the Supplier raise the price during the first year, which Robin says is fixed.',
   'Fixes the price for the first year', 'Limits how far it can rise',
   'Robin told you the price was fixed. How did you check?'),
  (false, 'Example', '5', 'Asks for payment in 14 days. The policy says 30 days from when the invoice arrives.',
   'Changes it to 30 days or more', 'Gives a few days more, but fewer than 30',
   'How did you decide how long the customer should have to pay?'),
  (false, 'Example', '9', 'Lets only the Supplier end the agreement for a serious breach.',
   'Lets either party end it', 'Takes the clause out altogether',
   'Who could end this contract early, and when?'),
  (true, '', '6', 'The interest looks high, but the playbook accepts it.', 'The rate is as it was', '', '')
) as made_up;

-- A made-up demo, which anyone can read without signing in.
with version as (
  insert into app.test_version (kind, state, title, about, acts_for, email, files, contract, twist, model_answer, reply_guide, twist_guide)
  values ('demo', 'live', 'Coffee machine hire', 'Acts for the customer. A short contract for two office coffee machines.',
    'Harbour Example Limited, the customer',
$$Hi,

The coffee machines arrive on Monday. {other side} says this is the agreement everyone signs. Can you check it and send it back today?

Thanks,
Robin
Office services$$,
    jsonb_build_array(
      jsonb_build_object('name', 'Client profile', 'text', 'Harbour Example Limited has 60 staff in three offices. It may leave one of them this year.'),
      jsonb_build_object('name', 'Policy', 'text', 'We pay monthly, 30 days after we receive an invoice. We don’t pay for a year in advance.'),
      jsonb_build_object('name', 'Playbook', 'text', 'Notice: one month from either side is fine. A supplier may inspect its own equipment if it tells us first.')),
    jsonb_build_object('title', 'Coffee Machine Hire Agreement',
      'parties', 'This agreement is between {other side} (the “Supplier”) and Harbour Example Limited (the “Customer”).',
      'clauses', jsonb_build_array(
        jsonb_build_object('heading', 'Hire', 'text', 'The Supplier will lend the Customer two coffee machines and keep them in working order.'),
        jsonb_build_object('heading', 'Term', 'text', 'This agreement lasts for one year. Either party may end it earlier on one month’s written notice.'),
        jsonb_build_object('heading', 'Payment', 'text', 'The Customer will pay £1,200 for the year on the day the machines arrive. The Supplier gives no refunds.'),
        jsonb_build_object('heading', 'Inspection', 'text', 'The Supplier may inspect its machines on two days’ notice.'))),
    'Robin has just called. One office closes in June, so only one machine is needed after that. What changes?',
    'Clause 3: pay monthly, 30 days after each invoice.',
    array['Says yes', 'Says what to change and why'], array['Says that nothing changes', 'Gives a clear step'])
  returning id
)
insert into app.trap (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question)
select version.id, made_up.* from version, (values
  (false, 'Example', '3', 'Asks for a year in advance with no refund.', 'Changes it to monthly payments', 'Asks for a refund', 'What did you check about payment?'),
  (true, '', '4', 'It looks intrusive, but the playbook accepts it.', 'The clause is as it was', '', '')
) as made_up;

insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on)
select c.id, job, v.id, current_date + 30, current_date + 210
from (values ('Larkfield Legal', 'Commercial contracts lawyer'), ('Tamsin & Vale', 'Senior legal counsel')) as made_up (company, job)
join app.company c on c.name = company cross join app.test_version v where v.kind = 'template';

-- Kit can sit the test twice, once for each company. Rowan has asked Larkfield for more time.
insert into app.attempt (role_id, person_id, test_version_id, number)
select r.id, p.id, r.test_version_id, 1000 + floor(random() * 9000)::int
from app.role r cross join app.person p where p.email = 'kit@candidate.example';

insert into app.attempt (role_id, person_id, test_version_id, number, needs, rules_accepted_at)
select r.id, p.id, r.test_version_id, 537, 'A quarter more time would help me, please.', now()
from app.role r join app.company c on c.id = r.company_id cross join app.person p
where c.name = 'Larkfield Legal' and p.email = 'rowan@candidate.example';

insert into app.customer_order (company_id, ordered_on, roles, amount_pence, reference)
select id, current_date, 1, 25000, 'Invoice 1' from app.company;
