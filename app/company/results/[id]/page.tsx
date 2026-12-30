import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GuideView } from '@/components/guide-view';
import { SignedInPage } from '@/components/signed-in-page';
import { buttonVariants } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isId, listed } from '@/lib/forms';
import type { Asked } from '@/lib/how-they-worked';
import { signedIn } from '@/lib/people';
import type { Shown } from '@/lib/redline';
import { result } from '@/lib/result';
import { siteName } from '@/lib/site';
import { cn } from '@/lib/utils';
import { countWords } from '@/lib/words';
import { AccountBox, PrintButton } from './account-box';

export const metadata: Metadata = { title: `Result – ${siteName}` };

const day = (time: Date) => time.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
const words = 'whitespace-pre-wrap wrap-break-word';
const heading = 'text-xl font-semibold print:text-base';

const Redline = ({ contract }: { contract: Shown[][] }) => (
  <div className="grid gap-4">
    {contract.map((paragraph, i) => (
      <p key={i} className={cn(words, i === 0 && 'text-center text-lg font-semibold')}>
        {paragraph.map(({ words, change }, n) => (change === 'added' ? <ins key={n} className="text-added underline">{words}</ins>
          : change === 'gone' ? <del key={n} className="text-gone line-through">{words}</del> : words))}
      </p>
    ))}
  </div>
);

const became = { 'kept': 'Kept', 'changed': 'Changed afterwards', 'thrown out': 'Thrown out', 'no change': 'Made no difference', 'refused': 'Couldn’t be put in' };
const Asks = ({ asks }: { asks: Asked[] }) => (
  <ol className="grid gap-6">
    {asks.map(({ way, instruction, files, edits }, i) => (
      <li key={i}>
        <p className={words}>“{instruction}”</p>
        <p className="mt-1 text-sm text-muted-foreground">To {way === 'own key' ? 'an AI on their own key' : 'the site’s AI'}, with the contract, the email{files.length > 0 && `, and ${listed(files)}`}</p>
        <ul className="mt-2 grid gap-2 border-l-2 pl-4 text-sm">
          {edits.map(({ target_text, new_text, outcome }, n) => (
            <li key={n} className={words}><span className="font-medium">{outcome ? became[outcome] : 'Never put in'}:</span> <del className="text-gone">{target_text}</del> <ins className="text-added">{new_text}</ins></li>
          ))}
          {!edits.length && <li>No edits came back.</li>}
        </ul>
      </li>
    ))}
  </ol>
);

export default async function ResultPage({ params }: PageProps<'/company/results/[id]'>) {
  const me = await signedIn('company');
  const { id } = await params;
  const found = isId(id) ? await result(me, id) : null;
  if (!found) notFound();
  const { roleId, jobTitle, name, handedIn, lines, added, deleted, contract, reply, twist, twistAnswer, asks, guide, untried, account } = found;
  const parts: [string, React.ReactNode][] = [
    ['Contract', <div key="contract">
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span><ins className="text-added underline">Added</ins> and <del className="text-gone line-through">taken out</del></span>
        <a href={`/company/results/${id}/contract`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'ml-auto')}><Download aria-hidden />Word file</a>
      </div>
      <Redline contract={contract} />
    </div>],
    ['Reply', <div key="reply"><p className={words}>{reply || 'They didn’t write a reply.'}</p>{reply && <p className="mt-4 text-sm text-muted-foreground">{countWords(reply)} words</p>}</div>],
    ['The twist', <div key="twist"><h3 className="font-semibold">What they were told</h3><p className={`mt-2 ${words}`}>{twist}</p>
      <h3 className="mt-6 font-semibold">What they said it changes</h3><p className={`mt-2 ${words}`}>{twistAnswer || 'They didn’t write an answer.'}</p></div>],
  ];
  if (asks.length) parts.push(['What they asked the AI', <Asks key="asks" asks={asks} />]);
  return (
    <SignedInPage me={me} title={name}>
      <div className="print:text-[9pt] print:leading-snug">
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="wrap-break-word text-muted-foreground"><Link href={`/company/roles/${roleId}`} className="underline underline-offset-4 print:no-underline">{jobTitle}</Link>, handed in on {day(handedIn)}</p>
          <PrintButton />
        </div>

        <section aria-labelledby="worked" className="mt-10 print:mt-4">
          <h2 id="worked" className={heading}>How they worked</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-8 border-t print:mt-1">
            {[...lines.map(({ name, words }) => [name, words]), ['Words in the contract', `${added} added, ${deleted} taken out`]].map(([name, words]) => (
              <div key={name} className="col-span-2 grid grid-cols-subgrid border-b py-2.5 print:py-1"><dt className="text-muted-foreground">{name}</dt><dd>{words}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-sm text-muted-foreground print:text-[8pt]">These lines describe. None of them is good or bad by itself, and no way of working is better than another.</p>
        </section>

        <section aria-labelledby="account" className="mt-10 print:mt-4">
          <h2 id="account" className={heading}>The AI’s account</h2>
          <p className="mt-1 text-sm text-muted-foreground print:text-[8pt]">Written by AI from the answer and the record of work. It can be wrong, so check it against the answer. It gives no score and no advice, and the decision is yours.</p>
          <AccountBox id={id} start={account} />
          {untried && <p className="mt-4 text-sm print:mt-2">This is your own test, and we haven’t tried AI on it. So we can’t say how much of it an AI could do alone.</p>}
        </section>
      </div>

      <section aria-labelledby="answer" className="mt-12 print:hidden">
        <h2 id="answer" className={heading}>The whole answer</h2>
        <Tabs defaultValue="Contract" className="mt-4 gap-3">
          <TabsList className="h-auto! max-w-full flex-wrap justify-start">
            {parts.map(([name]) => <TabsTrigger key={name} value={name} className="h-9 px-3.5 text-foreground/70">{name}</TabsTrigger>)}
          </TabsList>
          {parts.map(([name, part]) => (
            <TabsContent key={name} value={name} className="rounded-xl border p-6 text-[15px] leading-relaxed focus-visible:ring-3 focus-visible:ring-ring/50">{part}</TabsContent>
          ))}
        </Tabs>
      </section>
      <div className="print:hidden"><GuideView {...guide} /></div>
    </SignedInPage>
  );
}
