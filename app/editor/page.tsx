import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import { Button } from '@/components/ui/button';
import { writeContract } from '@/lib/contract';
import { put } from '@/lib/files';
import { sampleContract } from '@/lib/sample-contract';
import { siteName } from '@/lib/site';
import { trialFile } from '@/lib/trial';

export const metadata: Metadata = { title: `Try the editor – ${siteName}` };

async function start() {
  'use server';
  const id = randomUUID();
  await put(trialFile(id), await writeContract(sampleContract));
  redirect(`/editor/${id}`);
}

export default function EditorStart() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="font-medium">{siteName}</p>
      <h1 className="mt-10 text-4xl font-semibold tracking-tight">Try the editor</h1>
      <p className="mt-4 text-lg">
        This writes a new made-up contract and opens it. Everything you change is tracked.
      </p>
      <form action={start}>
        <Button type="submit" size="lg" className="mt-8">Write a contract</Button>
      </form>
    </main>
  );
}
