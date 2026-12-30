// Every address on the site, with who may open it. Where one names a company, a
// role or a used test, the record is company a's. access.test.ts fails if an
// address is missing here, and leaks.test.ts visits them all as a candidate.
import type { newWorld } from '../world.ts';

export const viewers = ['signed out', 'forged cookie', 'candidate', 'company a', 'company b', 'new company', 'admin'] as const;
export type Viewer = (typeof viewers)[number];
export type World = Awaited<ReturnType<typeof newWorld>>;
const companies: Viewer[] = ['company a', 'company b', 'new company']; // The new one isn't approved yet.
const anyone = [...viewers];
const admin: Viewer[] = ['admin'];
const ofA: Viewer[] = ['company a', 'admin'];

export const pages: Record<string, Viewer[]> = {
  '/': anyone, '/how-it-works': anyone, '/sign-in': ['signed out', 'forged cookie'], '/sign-in/link': anyone,
  '/start/link': anyone, '/demos': anyone, '/demos/[id]': anyone,
  '/outbox': anyone, // The laptop only. Tests in tests/database cover Vercel.
  // The candidate here has done their test. sitting.test.ts covers the other stages.
  '/candidate': ['candidate'], '/candidate/[id]': ['candidate'],
  '/company': companies, '/company/team': companies, '/company/roles/new': companies,
  '/company/roles/[id]': ['company a'], '/company/results/[id]': ['company a'], '/company/results/[id]/contract': ['company a'],
  '/company/templates': companies, '/company/templates/[id]': ['company a', 'company b'], '/company/templates/[id]/change': ['company a', 'company b'],
  '/admin': admin, '/admin/customers/new': admin, '/admin/customers/[id]': admin,
  // The one test here is company a's own. For the admin's, see access.test.ts.
  '/tests': [...companies, 'admin'], '/tests/new': [...companies, 'admin'], '/tests/[id]': ofA,
  '/tests/[id]/wording': ofA, '/tests/[id]/guide': ofA,
  '/tests/[id]/guide/[item]': ofA, // "new" adds one.
  '/tests/[id]/preview': ofA, '/tests/[id]/preview/twist': ofA, '/tests/[id]/preview/contract': ofA,
};
// Covered by tests of their own, in access.test.ts. What the candidate's give depends on the stage.
export const others = ['/files', '/candidate/[id]/practice', '/candidate/[id]/practice/contract', '/candidate/[id]/contract', '/candidate/[id]/save', '/candidate/[id]/ask', '/candidate/[id]/opened', '/company/results/[id]/account'];

export const addressOf = (pattern: string, world: World) => pattern
  .replace('[item]', world.a.own.draftTrapId)
  .replace('[id]', pattern.startsWith('/demos') ? world.demoId : pattern.startsWith('/candidate') || pattern.startsWith('/company/results') ? world.a.candidates.done.attemptId
    : pattern.startsWith('/tests') ? world.a.own.draftId : pattern.startsWith('/company/templates') ? world.a.versionId
    : pattern.startsWith('/admin') ? world.a.id : world.a.roleId);
