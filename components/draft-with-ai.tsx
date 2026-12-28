'use client';

// Writing a test with AI: say what you want, agree the plan, then get a draft.
// The page that shows this says who may use it and where the draft goes.
//
// Nothing is kept between the steps, so the documents stay here in the browser
// and are sent again each time.
import { CircleAlert, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useStarted } from '@/components/action-form';
import { TextField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import type { Plan } from '@/lib/draft-shape';
import { mostDocuments, mostMegabytes } from '@/lib/forms';
import { cn } from '@/lib/utils';
import { label } from '@/lib/version-rules';

type Props = {
  makePlan: (form: FormData) => Promise<{ plan: Plan } | { problem: string }>;
  write: (form: FormData) => Promise<{ to: string } | { problem: string }>; // Gives back the draft's address.
  example: string;
};
const waits = {
  plan: 'Reading what you sent and making a plan. This can take a minute.',
  change: 'Changing the plan. This can take a minute.',
  write: 'Writing the whole test. This can take two or three minutes, so leave this page open.',
};

export function DraftWithAi({ makePlan, write, example }: Props) {
  const router = useRouter();
  const started = useStarted();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [documents, setDocuments] = useState<File[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [asking, setAsking] = useState(true); // The first step is on the page, not the plan.
  const [problem, setProblem] = useState('');
  const [doing, setDoing] = useState<keyof typeof waits>('plan');
  const [busy, start] = useTransition();
  useEffect(() => { if (!asking) heading.current?.focus(); }, [asking, plan]);

  const add = (added: Iterable<File>) => {
    const all = [...documents, ...added];
    const wrong = all.find((file) => !/\.(pdf|docx)$/i.test(file.name));
    const tooBig = all.reduce((sum, file) => sum + file.size, 0) > mostMegabytes * 1024 * 1024;
    if (wrong) setProblem(`“${wrong.name}” isn’t a PDF or Word (.docx) file. Save it as one of those, or paste its words in.`);
    else if (all.length > mostDocuments) setProblem(`Add up to ${mostDocuments} files at a time.`);
    else if (tooBig) setProblem(`Those files are too big. Together they can be up to ${mostMegabytes} MB.`);
    else {
      setProblem('');
      setDocuments(all);
    }
  };

  const send = (what: keyof typeof waits) => {
    const sent = new FormData(form.current!);
    documents.forEach((file) => sent.append('documents', file));
    if (what !== 'plan') sent.set('plan', JSON.stringify(plan));
    const change = String(sent.get('change') ?? '').trim();
    if (what === 'change' && !change) return setProblem('Say what to change in the plan.');
    if (what === 'write' && change) return setProblem('You asked for a change. Press “Change the plan” first, or empty that box.');
    setProblem('');
    setDoing(what);
    start(async () => {
      try {
        const answer = await (what === 'write' ? write(sent) : makePlan(sent));
        if ('problem' in answer) setProblem(answer.problem);
        else if ('to' in answer) router.push(answer.to);
        else {
          setPlan(answer.plan);
          setAsking(false);
        }
      } catch {
        setProblem('That didn’t work. Nothing you typed is lost. Check your connection and try again.');
      }
    });
  };

  const locked = !started || busy;
  return (
    <form ref={form} className="mt-6 grid gap-6" onSubmit={(e) => { e.preventDefault(); send(asking ? 'plan' : 'write'); }}>
      {/* Hidden and not taken away, so that nothing typed here is lost. */}
      <fieldset disabled={locked} hidden={!asking} className="grid min-w-0 gap-6 [&[hidden]]:hidden [&_:disabled]:bg-transparent! [&_:disabled]:opacity-100!">
        <TextField name="description" label="What test do you want?" className="min-h-36" example={example}
          hint="Say what the job is, which side the lawyer acts for and what the deal is. Leave out whatever you don’t mind about, and the AI will choose." />
        <div className="grid gap-2">
          <h2 className="text-sm font-medium" id="documents-label">Your own documents (optional)</h2>
          <p className="max-w-2xl text-sm text-muted-foreground" id="documents-hint">
            Add playbooks or policies, and the AI takes the positions from them and writes made-up ones for the test.
            We don’t keep your documents. An AI service reads them so that it can draft the test. The privacy policy will be linked here.
          </p>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (!locked) add(e.dataTransfer.files); }}
            className="rounded-lg border border-dashed border-input px-4 py-6 text-sm"
          >
            <label htmlFor="documents" className="mb-2 block">Drop PDF or Word files here, or choose them:</label>
            {/* It has no name, because the files are sent from the list below. */}
            <input id="documents" type="file" multiple accept=".pdf,.docx" aria-describedby="documents-hint" className="max-w-full file:mr-3 file:h-8 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-border file:bg-background file:px-2.5 file:font-medium hover:file:bg-muted"
              onChange={(e) => { add(e.target.files ?? []); e.target.value = ''; }} />
            {documents.length > 0 && (
              <ul className="mt-4 grid gap-1" aria-label="Documents added">
                {documents.map((file, i) => (
                  <li key={`${i} ${file.name}`} className="flex items-center gap-2">
                    <span className="min-w-0 wrap-break-word">{file.name}</span>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Take out ${file.name}`}
                      onClick={() => setDocuments(documents.filter((other) => other !== file))}><X aria-hidden /></Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <details className="text-sm">
            <summary className="w-fit cursor-pointer text-primary">Paste a document instead</summary>
            <div className="mt-3"><TextField name="pasted" label="Words from a playbook or policy" maxLength={undefined} /></div>
          </details>
        </div>
      </fieldset>

      {plan && !asking && (
        <section className="grid gap-5" aria-labelledby="plan-heading">
          <h2 id="plan-heading" ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">The plan: {plan.title}</h2>
          <p className="max-w-2xl whitespace-pre-wrap">{plan.deal}</p>
          {plan.assumptions.length > 0 && (
            <div>
              <h3 className="font-medium">What the AI chose for you</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">{plan.assumptions.map((text, i) => <li key={i}>{text}</li>)}</ul>
            </div>
          )}
          <div>
            <h3 className="font-medium">What the candidate has to find, and what to leave alone</h3>
            <ol className="mt-2 grid gap-3">
              {plan.items.map((item, i) => (
                <li key={i} className="border-l-2 pl-3">
                  <p><span className="font-medium">{label(item)}.</span> {item.whatItDoes}</p>
                  <p className="text-sm text-muted-foreground">A good lawyer: {item.goodLawyer}</p>
                </li>
              ))}
            </ol>
          </div>
          <fieldset disabled={locked} className="grid min-w-0 gap-3 [&_:disabled]:bg-transparent! [&_:disabled]:opacity-100!">
            <TextField key={JSON.stringify(plan)} name="change" label="What should change? (optional)" className="min-h-16"
              hint="Say it in your own words. This is the easiest moment to change anything." />
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" size="lg" onClick={() => send('change')}>Change the plan</Button>
              <Button type="button" variant="ghost" size="lg" onClick={() => { setProblem(''); setAsking(true); }}>Back to what you asked for</Button>
            </div>
          </fieldset>
        </section>
      )}

      {problem && (
        <p role="alert" className="flex max-w-2xl gap-2 text-sm font-medium"><CircleAlert aria-hidden className="size-5 shrink-0" />{problem}</p>
      )}
      <Button type="submit" size="lg" disabled={locked} className={cn('justify-self-start', !started && 'disabled:opacity-100')}>
        {asking ? 'Make a plan' : 'Write the test'}
      </Button>
      <p role="status" className="text-sm empty:hidden">{busy ? waits[doing] : ''}</p>
    </form>
  );
}
