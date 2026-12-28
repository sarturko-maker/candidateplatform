'use client';

// The bar above both parts of a test: what it is, how the saving goes, the time left
// and the button that ends this part. They stay in the same place throughout.
import { CircleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStarted } from '@/components/action-form';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { countWords } from '@/lib/words';
import type { TestClock } from './use-test-clock';

type Props = {
  title: string;
  clock: TestClock;
  msLeft: number; // When the page was sent.
  warnings: number[]; // Minutes left at which to say so in words.
  button: string;
  ask: string; // The question before this part ends, and what to know first.
  about: string;
  children: React.ReactNode;
};

export function TestFrame({ title, clock: { stage, saving, missed, finish, timeLeft }, msLeft, warnings, button, ask, about, children }: Props) {
  const [asking, setAsking] = useState(false);
  const started = useStarted();
  const open = stage === 'open';
  const problem = stage === 'elsewhere' ? 'This test is open in another window, which has saved since. Carry on there, or press “Carry on here”.'
    : saving === 'refused' ? 'The contract has become too big to save. Undo whatever you pasted into it last. Your other writing is still being saved.' + (missed ? ' You haven’t handed in yet.' : '')
    : saving === 'failing' ? `We can’t reach the site, so your latest changes aren’t saved yet. Keep this page open. We’re trying again.${missed ? ' We can’t tell yet whether your hand-in arrived.' : ''}` : '';
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-5 border-b px-5 py-2.5">
        <h1 className="min-w-0 truncate text-sm font-semibold">{title}</h1>
        <p className="mr-auto shrink-0 text-sm text-muted-foreground">{stage === 'ending' ? 'Handing in…' : problem ? '' : saving === 'saved' ? 'Saved' : 'Saving…'}</p>
        <TimeLeft timeLeft={timeLeft} msLeft={msLeft} warnings={warnings} />
        <AlertDialog open={asking && open} onOpenChange={setAsking}>
          <AlertDialogTrigger render={<Button size="lg" disabled={!open || !started} />}>{button}</AlertDialogTrigger>
          <AlertDialogContent className="sm:max-w-md!">
            <AlertDialogHeader>
              <AlertDialogTitle>{ask}</AlertDialogTitle>
              <AlertDialogDescription>{about}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep working</AlertDialogCancel>
              <AlertDialogAction onClick={() => { setAsking(false); void finish(); }}>{button} now</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </header>
      {problem && (
        <div role="alert" className="flex items-center gap-3 border-b bg-muted px-5 py-2.5 text-sm font-medium">
          <CircleAlert aria-hidden className="size-5 shrink-0" />{problem}
          {stage === 'elsewhere' && <Button variant="outline" onClick={() => location.reload()}>Carry on here</Button>}
        </div>
      )}
      <main inert={!open} className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  );
}

function TimeLeft({ timeLeft, msLeft, warnings }: { timeLeft: () => number; msLeft: number; warnings: number[] }) {
  const [seconds, setSeconds] = useState(Math.ceil(msLeft / 1000));
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.ceil(timeLeft() / 1000)), 250);
    return () => clearInterval(timer);
  }, [timeLeft]);
  const warning = warnings.filter((minutes) => seconds < minutes * 60).sort((a, b) => a - b)[0];
  return (
    <div className="flex shrink-0 items-baseline gap-3">
      <p role="status" className="text-sm font-medium">{warning && `Less than ${warning === 1 ? 'one minute' : `${warning} minutes`} left`}</p>
      <p role="timer" aria-label="Time left" className="text-lg font-semibold tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>
    </div>
  );
}

// How long an answer is. Going over the limit is pointed out, and never stops anyone.
export function WordCount({ id, words, most }: { id: string; words: string; most: number }) {
  const count = countWords(words);
  return count > most
    ? <p id={id} className="flex gap-1.5 text-sm font-medium"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{count} words. The limit is {most}, so take out {count - most}.</p>
    : <p id={id} className="text-sm text-muted-foreground">{count} of {most} words</p>;
}
