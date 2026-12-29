'use client';

// The first step: a work email, and then the page says to look for the link.
import { CircleAlert } from 'lucide-react';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { useStarted } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type Asked = { problem: string } | { sentTo: string } | null;
const big = 'text-4xl font-semibold tracking-tight text-balance sm:text-5xl';

export function StartForm({ action }: { action: (before: Asked, form: FormData) => Promise<Asked> }) {
  const [asked, submit, busy] = useActionState(action, null);
  const started = useStarted();
  const heading = useRef<HTMLHeadingElement>(null);
  const sentTo = asked && 'sentTo' in asked ? asked.sentTo : '';
  useEffect(() => { if (sentTo) heading.current?.focus(); }, [sentTo]);

  if (sentTo) return (
    <div className="text-center">
      <h1 ref={heading} tabIndex={-1} className={`${big} outline-none`}>Check your email</h1>
      <p className="mt-5 text-lg wrap-break-word">We’ve sent a link to {sentTo}. It works once, for one hour.</p>
      <p className="mt-3 text-muted-foreground">Nothing there? Look in your junk folder, or <a href="/" className="text-primary underline underline-offset-4">try again</a>. You can ask for five links an hour.</p>
    </div>
  );
  return (
    <>
      <div className="text-center">
        <h1 className={big}>See how a contracts lawyer really works</h1>
        <p className="mt-5 text-lg text-muted-foreground">They redline a one-page contract against the clock. You see how they work. Try it free with five candidates.</p>
      </div>
      <form className="mx-auto mt-10 grid max-w-sm gap-4" onSubmit={(e) => {
        e.preventDefault();
        const typed = new FormData(e.currentTarget);
        startTransition(() => submit(typed));
      }}>
        <div className="grid gap-2">
          <Label htmlFor="email">Work email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required readOnly={!started} />
        </div>
        {asked && 'problem' in asked && (
          <p role="alert" className="flex gap-2 text-sm font-medium"><CircleAlert aria-hidden className="size-5 shrink-0" />{asked.problem}</p>
        )}
        <Button type="submit" size="lg" disabled={busy || !started} className={started ? '' : 'disabled:opacity-100'}>Continue</Button>
        <p className="text-center text-sm text-muted-foreground">There is no password to remember.</p>
      </form>
    </>
  );
}
