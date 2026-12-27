-- Run once on a new laptop, before the first `npm run reset`:
--   sudo -u postgres psql -f - < db/setup-laptop.sql
-- It makes the account the site uses and two databases: one to try things out
-- in, and one that only the checks use. The password is for the laptop only.
create role site login password 'site' createrole;
create database site owner site;
create database site_test owner site;
