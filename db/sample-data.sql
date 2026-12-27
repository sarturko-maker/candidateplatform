-- Made-up companies and people, for trying the site out. Nobody here is real.
-- `npm run reset` puts them in. The checks make their own.
with larkfield as (
  insert into app.company (name, billing_contact) values ('Larkfield Legal', 'accounts@larkfield.example') returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Priya Example', 'priya@larkfield.example' from larkfield;

with tamsin_vale as (
  insert into app.company (name, billing_contact) values ('Tamsin & Vale', 'Morgan Example') returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Owen Example', 'owen@tamsinvale.example' from tamsin_vale;

insert into app.person (kind, name, email) values
  ('admin', 'Alex Example', 'alex@site.example'),
  ('candidate', 'Kit Example', 'kit@candidate.example');

-- Only a title for now. Chunk 4 writes the rest.
insert into app.test_version (title, state) values ('Plant care agreement', 'live');

insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on)
select c.id, job, v.id, current_date + 30, current_date + 210
from (values ('Larkfield Legal', 'Commercial contracts lawyer'), ('Tamsin & Vale', 'Senior legal counsel')) as made_up (company, job)
join app.company c on c.name = company cross join app.test_version v;

insert into app.customer_order (company_id, ordered_on, roles, amount_pence, reference)
select id, current_date, 1, 25000, 'Invoice 1' from app.company;
