'use client';

// The AI's account. If there isn't one yet, the page asks for it as soon as it opens, and
// everything else on the result is there already.
import { Printer } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { AccountNow } from '@/lib/result';

const look = 5000; // How long until it looks again, if someone else's page is asking.
const lost: AccountNow = { state: 'problem', problem: 'The AI’s account isn’t here: there is no connection to the site.' };

export function AccountBox({ id, start }: { id: string; start: AccountNow }) {
  const [now, setNow] = useState(start);
  const here = useRef(false);
  const ask = useCallback(async () => {
    try {
      let answer: AccountNow = { state: 'waiting' };
      while (here.current && answer.state === 'waiting') {
        const response = await fetch(`/company/results/${id}/account`, { method: 'POST', cache: 'no-store', redirect: 'error' });
        answer = response.ok ? await response.json() : lost;
        if (answer.state === 'waiting') await new Promise((done) => setTimeout(done, look));
      }
      if (here.current) setNow(answer);
    } catch {
      if (here.current) setNow(lost);
    }
  }, [id]);
  const asks = start.state === 'none' || start.state === 'waiting';
  useEffect(() => {
    here.current = true;
    if (asks) void ask();
    return () => { here.current = false; };
  }, [ask, asks]);

  if (now.state === 'problem') return (
    <div className="mt-3 grid justify-items-start gap-3">
      <p role="alert">{now.problem} The rest of the result is complete without it.</p>
      <Button variant="outline" className="print:hidden" onClick={() => { setNow({ state: 'waiting' }); void ask(); }}>Ask the AI again</Button>
    </div>
  );
  if (now.state !== 'ready') return <p role="status" className="mt-3">The AI is writing this now, which can take a minute. Everything else is here already.</p>;
  const { howTheyWorked, whatTheyLookedAt, judgementCalls } = now.account;
  return (
    <div className="mt-3 grid gap-4 wrap-break-word print:gap-2">
      {([['How they worked', howTheyWorked], ['What they looked at', whatTheyLookedAt]] as const).map(([name, words]) => (
        <section key={name}><h3 className="font-medium">{name}</h3><p className="mt-1">{words}</p></section>
      ))}
      {judgementCalls.length > 0 && (
        <section>
          <h3 className="font-medium">Their judgement calls</h3>
          <ul className="mt-1 grid list-disc gap-2 pl-5 print:gap-1">
            {judgementCalls.map(({ point, quote }, i) => <li key={i}>{point}{quote && <> <q className="text-foreground/75">{quote}</q></>}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

export const PrintButton = () => <Button variant="outline" className="print:hidden" onClick={() => window.print()}><Printer aria-hidden />Print on one page</Button>;
