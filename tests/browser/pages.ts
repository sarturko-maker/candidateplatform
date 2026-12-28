// Every address on the site, with who may open it. Where one names a company, a
// role or a used test, the record is company a's. access.test.ts fails if an
// address is missing here, and leaks.test.ts visits them all as a candidate.
import type { newWorld } from '../world.ts';

export const viewers = ['signed out', 'forged cookie', 'candidate', 'company a', 'company b', 'admin'] as const;
export type Viewer = (typeof viewers)[number];
export type World = Awaited<ReturnType<typeof newWorld>>;
const companies: Viewer[] = ['company a', 'company b'];
const anyone = [...viewers];
const admin: Viewer[] = ['admin'];

export const pages: Record<string, Viewer[]> = {
  '/': anyone, '/how-it-works': anyone, '/sign-in': ['signed out', 'forged cookie'], '/sign-in/link': anyone,
  '/outbox': anyone, // The laptop only. Tests in tests/database cover Vercel.
  '/editor': anyone,
  '/candidate': ['candidate'],
  '/company': companies, '/company/team': companies, '/company/roles/new': companies,
  '/company/roles/[id]': ['company a'],
  '/admin': admin, '/admin/customers/new': admin, '/admin/customers/[id]': admin,
  '/admin/tests': admin, '/admin/tests/new': admin, '/admin/tests/[id]': admin,
  '/admin/tests/[id]/wording': admin, '/admin/tests/[id]/guide': admin,
  '/admin/tests/[id]/guide/[item]': admin, // "new" adds one.
  '/admin/tests/[id]/preview': admin, '/admin/tests/[id]/preview/twist': admin, '/admin/tests/[id]/preview/contract': admin,
};
// Covered by a test of their own, in access.test.ts or editor.test.ts.
export const others = ['/files', '/editor/[id]', '/editor/[id]/ai-edit', '/editor/[id]/contract', '/editor/[id]/download'];

export const addressOf = (pattern: string, world: World) => pattern
  .replace('[item]', world.a.trapId)
  .replace('[id]', pattern.startsWith('/admin/tests') ? world.a.versionId
    : pattern.startsWith('/admin') ? world.a.id : world.a.roleId);
