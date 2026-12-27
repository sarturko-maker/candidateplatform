'use client';

// A form that says what went wrong, in words, and keeps what was typed.
import { CircleAlert } from 'lucide-react';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

export type Outcome = { problem?: string; done?: string } | null;

type Props = {
  action: (before: Outcome, form: FormData) => Promise<Outcome>;
  button: string;
  minor?: boolean; // For a second form on a page, which has one main button.
  children?: React.ReactNode;
};

export function ActionForm({ action, button, minor, children }: Props) {
  const [outcome, submit, busy] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (outcome?.done) form.current?.reset(); }, [outcome]);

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
      className="mt-6 grid max-w-md gap-5"
    >
      {children}
      {outcome?.problem && (
        <p role="alert" className="flex gap-2 text-sm font-medium">
          <CircleAlert aria-hidden className="size-5 shrink-0" />{outcome.problem}
        </p>
      )}
      <Button type="submit" size="lg" variant={minor ? 'outline' : 'default'} disabled={busy} className="justify-self-start">{button}</Button>
      <p role="status" className="text-sm empty:hidden">{outcome?.done}</p>
    </form>
  );
}
