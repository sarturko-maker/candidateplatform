'use client';

// A form that says what went wrong, in words, and keeps what was typed.
import { CircleAlert } from 'lucide-react';
import { startTransition, useActionState, useEffect, useRef, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type Outcome = { problem?: string; done?: string } | null;

type Props = {
  action: (before: Outcome, form: FormData) => Promise<Outcome>;
  button: string;
  minor?: boolean; // For a second form on a page, which has one main button.
  wide?: boolean;
  keep?: boolean; // For changing something that is already there: the boxes aren't emptied.
  locked?: boolean; // Shows what is there, with nothing to press.
  waiting?: string; // For something slow: what to say until the answer comes.
  children?: React.ReactNode;
};

// False until the page has started up. React then puts large boxes back to how
// they were sent, so anything typed before that would be lost without a word.
const never = () => () => {};
export const useStarted = () => useSyncExternalStore(never, () => true, () => false);

export function ActionForm({ action, button, minor, wide, keep, locked, waiting, children }: Props) {
  const [outcome, submit, busy] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  const started = useStarted();
  useEffect(() => { if (outcome?.done && !keep) form.current?.reset(); }, [outcome, keep]);

  return (
    <form
      ref={form}
      action={submit}
      onSubmit={(e) => {
        // Left to itself, React empties the form even when something was wrong.
        e.preventDefault();
        const typed = new FormData(e.currentTarget);
        startTransition(() => submit(typed));
      }}
      className={cn('mt-6 grid gap-5', !wide && 'max-w-md')}
    >
      {/* What is locked still has to be easy to read, so it isn't faded. While the page starts up, nothing looks different. */}
      <fieldset
        disabled={locked || !started}
        className={cn('grid min-w-0 gap-5 empty:hidden [&_:disabled]:opacity-100! [&_[data-slot=native-select-wrapper]]:opacity-100!',
          !locked && '[&_:disabled]:bg-transparent!')}
      >
        {children}
      </fieldset>
      {outcome?.problem && (
        <p role="alert" className="flex gap-2 text-sm font-medium">
          <CircleAlert aria-hidden className="size-5 shrink-0" />{outcome.problem}
        </p>
      )}
      {!locked && (
        <Button type="submit" size="lg" variant={minor ? 'outline' : 'default'} disabled={busy || !started}
          className={cn('justify-self-start', !started && 'disabled:opacity-100')}>{button}</Button>
      )}
      <p role="status" className="text-sm empty:hidden">{busy ? waiting : outcome?.done}</p>
    </form>
  );
}
