'use client';

// Changing a template: say what should be different, agree what the AI will
// change, then get a copy. The list holds only for the words it was made from,
// so typing anything else takes it away.
import { CircleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useStarted } from '@/components/action-form';
import { TextField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  list: (change: string) => Promise<{ changes: string[] } | { problem: string }>;
  make: (change: string, agreed: string[]) => Promise<{ to: string } | { problem: string }>; // Gives back the copy's address.
};

export function ChangeTemplate({ list, make }: Props) {
  const router = useRouter();
  const started = useStarted();
  const heading = useRef<HTMLHeadingElement>(null);
  const [change, setChange] = useState('');
  const [agreed, setAgreed] = useState<string[] | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, start] = useTransition();
  useEffect(() => { if (agreed) heading.current?.focus(); }, [agreed]);

  const send = () => {
    if (!change.trim()) return setProblem('Say what should be different.');
    setProblem('');
    start(async () => {
      try {
        const answer = await (agreed ? make(change, agreed) : list(change));
        if ('problem' in answer) setProblem(answer.problem);
        else if ('to' in answer) router.push(answer.to);
        else setAgreed(answer.changes);
      } catch {
        setProblem('That didn’t work. Nothing you typed is lost. Check your connection and try again.');
      }
    });
  };

  return (
    <form className="mt-6 grid gap-6" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <fieldset disabled={!started || busy} className="min-w-0 [&_:disabled]:bg-transparent! [&_:disabled]:opacity-100!">
        <TextField name="change" label="What should be different?" value={change} className="min-h-28"
          onChange={(e) => { setChange(e.target.value); setAgreed(null); }}
          hint="Say it in your own words, such as “We buy software, not plants, and our cap on liability is two years’ fees.”" />
      </fieldset>
      {agreed && (
        <section aria-labelledby="changes-heading">
          <h2 id="changes-heading" ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">What the AI will change</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">{agreed.map((words, i) => <li key={i}>{words}</li>)}</ul>
          <p className="mt-4 max-w-2xl text-muted-foreground">Not quite right? Change what you typed above, and ask for the list again. The template itself stays as it is.</p>
        </section>
      )}
      {problem && <p role="alert" className="flex max-w-2xl gap-2 text-sm font-medium"><CircleAlert aria-hidden className="size-5 shrink-0" />{problem}</p>}
      <Button type="submit" size="lg" disabled={!started || busy} className={cn('justify-self-start', !started && 'disabled:opacity-100')}>
        {agreed ? 'Make our copy' : 'Show me what will change'}
      </Button>
      <p role="status" className="text-sm empty:hidden">
        {busy && (agreed ? 'Writing your copy. This can take two or three minutes, so leave this page open.' : 'Working out what has to change. This can take a minute.')}
      </p>
    </form>
  );
}
