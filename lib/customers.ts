// The admin's tools for customers and orders.
import { asAdmin } from './admin.ts';
import type { Person } from './sign-in.ts';

export type Customer = {
  id: string; name: string; billingContact: string;
  rolesOrdered: number; rolesMade: number; unpaidPence: number;
};
export type Order = {
  id: string; orderedOn: string; roles: number; pence: number; reference: string; paidOn: string | null;
};

const customerColumns = `c.id, c.name, c.billing_contact as "billingContact",
  (select coalesce(sum(roles), 0)::int from app.customer_order where company_id = c.id) as "rolesOrdered",
  (select count(*)::int from app.role where company_id = c.id) as "rolesMade",
  (select coalesce(sum(amount_pence), 0)::int from app.customer_order
   where company_id = c.id and paid_on is null) as "unpaidPence"
  from app.company c`;

export const customers = (me: Person): Promise<Customer[]> => asAdmin(me, async (db) =>
  (await db.query(`select ${customerColumns} order by c.name, c.created_at`)).rows);

export const customer = (me: Person, id: string) => asAdmin(me, async (db) => {
  const { rows: [found] } = await db.query<Customer>(`select ${customerColumns} where c.id = $1`, [id]);
  if (!found) return null;
  const team = await db.query<{ id: string; name: string; email: string }>(
    'select id, name, email from app.person where company_id = $1 order by name, email', [id]);
  const roles = await db.query<{ id: string; jobTitle: string; closesOn: string }>(
    `select id, job_title as "jobTitle", closes_on::text as "closesOn"
     from app.role where company_id = $1 order by closes_on desc`, [id]);
  const orders = await db.query<Order>(
    `select id, ordered_on::text as "orderedOn", roles, amount_pence as pence, reference, paid_on::text as "paidOn"
     from app.customer_order where company_id = $1 order by ordered_on desc, created_at desc`, [id]);
  return { ...found, team: team.rows, roles: roles.rows, orders: orders.rows };
});

type NewCustomer = { company: string; billingContact: string; name: string; email: string };

// Adds the company and the first person on its team, who can then add the rest.
// Null if somebody already signs in with that address.
export async function addCustomer(me: Person, { company, billingContact, name, email }: NewCustomer) {
  try {
    return await asAdmin(me, async (db) => {
      const { rows: [{ id }] } = await db.query<{ id: string }>(
        'insert into app.company (name, billing_contact) values ($1, $2) returning id', [company, billingContact]);
      await db.query(`insert into app.person (kind, company_id, name, email) values ('company', $1, $2, $3)`,
        [id, name, email]);
      return id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return null;
    throw e;
  }
}

// For putting a team right, such as when the first address was mistyped.
export async function addToTeam(me: Person, companyId: string, { name, email }: { name: string; email: string }) {
  try {
    await asAdmin(me, (db) => db.query(
      `insert into app.person (kind, company_id, name, email) values ('company', $1, $2, $3)`, [companyId, name, email]));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return false;
    throw e;
  }
}
export const removeFromTeam = (me: Person, companyId: string, id: string) => asAdmin(me, (db) =>
  db.query('delete from app.person where id = $1 and company_id = $2', [id, companyId]));

type NewOrder = { orderedOn: string; roles: number; pence: number; reference: string };

export const addOrder = (me: Person, companyId: string, { orderedOn, roles, pence, reference }: NewOrder) =>
  asAdmin(me, (db) => db.query(
    `insert into app.customer_order (company_id, ordered_on, roles, amount_pence, reference)
     values ($1, $2, $3, $4, $5)`, [companyId, orderedOn, roles, pence, reference]));

// Dated today, by the database's clock.
export const markPaid = (me: Person, orderId: string) => asAdmin(me, (db) => db.query(
  `update app.customer_order set paid_on = (now() at time zone 'Europe/London')::date
   where id = $1 and paid_on is null`, [orderId]));
