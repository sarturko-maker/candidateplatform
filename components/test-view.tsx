'use client';

// A test to look through before choosing it, in the order a candidate meets it.
// It gets only what a candidate would get.
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CandidateCopy } from '@/lib/candidate-copy';
import { clauseStart } from '@/lib/version-rules';

export function TestView({ copy: { actsFor, email, files, contract, twist } }: { copy: CandidateCopy }) {
  const words = 'whitespace-pre-wrap wrap-break-word';
  const parts: [string, React.ReactNode][] = [
    ['Email', <p key="email" className={words}>{email}</p>],
    ['Files', files.map((file) => (
      <section key={file.name} className="not-first:mt-8"><h3 className="font-semibold">{file.name}</h3><p className={`mt-2 ${words}`}>{file.text}</p></section>
    ))],
    ['Contract', contract && (
      <div key="contract" className="grid gap-4">
        <h3 className="text-center text-xl font-semibold">{contract.title}</h3>
        <p>{contract.parties}</p>
        {contract.clauses.map((clause, i) => <p key={i}><b className="font-semibold">{clauseStart(clause, i)}</b> {clause.text}</p>)}
      </div>
    )],
    ['The twist', <p key="twist" className={words}>{twist}</p>],
  ];
  return (
    <div className="mt-8">
      <p>The candidate acts for: {actsFor}</p>
      <Tabs defaultValue="Contract" className="mt-5 gap-3">
        <TabsList className="h-11! max-w-full">
          {parts.map(([name]) => <TabsTrigger key={name} value={name} className="px-3.5 text-foreground/70">{name}</TabsTrigger>)}
        </TabsList>
        {parts.map(([name, words]) => (
          <TabsContent key={name} value={name} className="rounded-xl border p-6 text-[15px] leading-relaxed focus-visible:ring-3 focus-visible:ring-ring/50">{words}</TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
