import type { Metadata } from 'next';
import { connection } from 'next/server';
import { PublicPage } from '@/components/public-page';
import { TestList } from '@/components/test-list';
import { demos } from '@/lib/open-tests';
import { siteName } from '@/lib/site';

export const metadata: Metadata = { title: `Demos – ${siteName}` };

export default async function Demos() {
  await connection(); // Read them now, and not when the site was built.
  const list = await demos();
  return (
    <PublicPage wide>
      <h1 className="text-4xl font-semibold tracking-tight">Demos</h1>
      <p className="mt-4 text-lg">See what a candidate gets. These tests are only for looking at, and no company uses them.</p>
      {list.length ? <TestList under="/demos" tests={list} /> : <p className="mt-8">There are no demos yet.</p>}
    </PublicPage>
  );
}
