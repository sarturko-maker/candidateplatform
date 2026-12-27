-- Made-up companies and people, for trying the site out. Nobody here is real.
-- `npm run reset` puts them in. The checks make their own.
with larkfield as (
  insert into app.company (name) values ('Larkfield Legal') returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Priya Example', 'priya@larkfield.example' from larkfield;

with tamsin_vale as (
  insert into app.company (name) values ('Tamsin & Vale') returning id
)
insert into app.person (kind, company_id, name, email)
select 'company', id, 'Owen Example', 'owen@tamsinvale.example' from tamsin_vale;
