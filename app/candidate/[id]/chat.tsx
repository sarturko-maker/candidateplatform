'use client';

// The AI beside the contract. It gets one instruction at a time and answers with edits,
// which go into the contract as the candidate's own tracked changes.
import { CircleAlert } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStarted } from '@/components/action-form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Paper } from '@/components/workspace';
import { houseAsks, longestAsk, noAnswer, type Ask, type Way } from '@/lib/ai-chat';
import { KeyBox } from './key-box';
import { keyNow, noKey, noKeyNow, takeKey, watchKey } from './own-key';

export type ChatStart = { asks: Ask[]; used: number; prepared: boolean };
type Props = ChatStart & {
  id: string;
  way: Way | null; // Null for someone who chose to work by hand.
  email: string;
  files: Paper[];
  save: () => Promise<boolean>; // Before the AI is asked, so that it gets the contract as it stands.
  read: () => Promise<string[] | null>; // The contract's paragraphs, for a candidate's own AI.
  putIn: (ask: number) => Promise<Ask | null>; // Null if the edits couldn't be put in.
  lock: (on: boolean) => void; // Whether the contract can only be read.
};

type Answer = { over?: boolean; ask: number | null; edits: Ask['edits']; problem: string; used: number };
const post = async (id: string, what: object): Promise<Answer | null> => { // Null if nothing came back.
  try {
    const response = await fetch(`/candidate/${id}/ask`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(what), signal: AbortSignal.timeout(100_000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
};
// Something that is safe to do again, until it works. Null after two minutes, when our server
// has given up on an answer too.
async function keepTrying<T>(once: () => Promise<T | null>): Promise<T | null> {
  for (const until = Date.now() + 125_000; ;) {
    const done = await once();
    if (done || Date.now() > until) return done;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
}
// One of the instructions that our server knows of, once it has been answered. No `ask` if it isn't there.
const lookAgain = (id: string, which: (all: Ask[]) => Ask | undefined) => keepTrying(async () => {
  try {
    const response = await fetch(`/candidate/${id}/ask`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return null;
    const { asks, used }: { asks: Ask[]; used: number } = await response.json();
    const ask = which(asks);
    return ask?.waiting ? null : { ask, used };
  } catch {
    return null;
  }
});

export function Chat({ id, asks: before, used: usedBefore, prepared, way: chosen, email, files, save, read, putIn, lock }: Props) {
  const [asks, setAsks] = useState(before);
  const [used, setUsed] = useState(usedBefore);
  const [way, setWay] = useState(chosen);
  const [instruction, setInstruction] = useState('');
  const [given, setGiven] = useState<string[]>([]);
  const [busy, setBusy] = useState<'' | 'thinking' | 'putting in'>(before.some((ask) => ask.waiting) ? 'thinking' : '');
  const [problem, setProblem] = useState('');
  // The contract is locked while the AI thinks. Edits that arrive once it is open again are
  // late: the contract may have moved on, so they wait until the candidate puts them in.
  const [locked, setLocked] = useState(false);
  const late = useRef(false);
  const hold = (on: boolean) => { setLocked(on); lock(on); };
  const letGo = () => { late.current = true; hold(false); };
  const key = useSyncExternalStore(watchKey, keyNow, noKey);
  const started = useStarted();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [asks, busy, problem]);

  const put = async (ask: number) => {
    setBusy('putting in');
    const done = await putIn(ask);
    if (done) setAsks((now) => now.map((one) => (one.id === ask ? done : one)));
    setBusy('');
  };
  const show = (ask: Ask) => setAsks((now) => (now.some(({ id }) => id === ask.id) ? now.map((one) => (one.id === ask.id ? ask : one)) : [...now, ask]));
  const send = async (by: Way) => {
    const words = instruction.trim();
    if (!words || busy) return;
    setBusy('thinking');
    late.current = false;
    hold(true);
    try { await askFor(by, words); } finally { hold(false); }
  };
  const askFor = async (by: Way, words: string) => {
    setProblem('');
    const fail = (why: string) => { setProblem(why); setBusy(''); };
    const unreachable = 'We can’t reach the site, so the AI hasn’t been asked. Try again in a moment.';
    const mine = by === 'own key' ? takeKey() : null; // Before anything that takes time.
    if (!(await save())) return fail(unreachable);
    const asking = { way: by, instruction: words, files: given };
    let answer: Answer | null;
    if (by === 'own key') {
      if (!mine) return fail(noAnswer(noKeyNow));
      const contract = await read();
      const begun = contract && await post(id, { ...asking, model: mine.model });
      if (!begun) return fail(unreachable);
      if (begun.over) return setBusy('');
      if (!begun.ask) return fail(begun.problem);
      const own = await mine.ask({ contract, email, files: files.filter(({ name }) => given.includes(name)), instruction: words });
      answer = await keepTrying(async () => {
        const taken = await post(id, { way: by, ask: begun.ask, ...own });
        if (!taken) letGo();
        return taken;
      });
    } else {
      const known = asks.map((ask) => ask.id);
      answer = await post(id, asking);
      if (!answer) { // The line dropped. If the instruction arrived, our AI is still thinking, or has answered.
        letGo();
        const found = await lookAgain(id, (all) => all.find((ask) => !known.includes(ask.id)));
        if (found && !found.ask) return fail(unreachable);
        answer = found && { ask: found.ask!.id, edits: found.ask!.edits, problem: found.ask!.problem, used: found.used };
      }
    }
    if (!answer) return fail(noAnswer('we lost the connection'));
    if (answer.over) return setBusy(''); // The time is up, and the page is about to say so.
    setUsed(answer.used);
    if (!answer.ask) return fail(answer.problem);
    show({ id: answer.ask, way: by, instruction: words, files: given, problem: answer.problem, edits: answer.edits, putIn: false });
    if (answer.problem) return setBusy(''); // The words stay in the box, to ask again.
    setInstruction('');
    if (answer.edits.length && !late.current) await put(answer.ask);
    else setBusy('');
  };
  // The page was opened again while our AI was thinking.
  useEffect(() => {
    const waiting = before.find((ask) => ask.waiting);
    if (!waiting) return;
    let here = true;
    void lookAgain(id, (all) => all.find((ask) => ask.id === waiting.id)).then((found) => {
      if (!here) return;
      show(found?.ask ?? { ...waiting, waiting: false, problem: noAnswer('we lost the connection') });
      if (found) setUsed(found.used);
      setBusy('');
    });
    return () => { here = false; };
  }, [id, before]);

  const left = Math.max(0, houseAsks - used);
  const ready = way === 'house AI' ? left > 0 : way === 'own key' && key.models.length > 0;
  return (
    <div className="flex h-full flex-col">
      <div className="grid gap-2 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">AI chat</h2>
        <Label htmlFor="way" className="sr-only">Which AI</Label>
        <NativeSelect id="way" value={way ?? ''} disabled={!!busy || !started} onChange={(e) => setWay(e.target.value as Way)} className="w-full">
          {!way && <NativeSelectOption value="">Choose an AI</NativeSelectOption>}
          <NativeSelectOption value="house AI">Our AI</NativeSelectOption>
          <NativeSelectOption value="own key">Your own AI key</NativeSelectOption>
        </NativeSelect>
        {!way && <p className="text-sm text-muted-foreground">You can still edit the contract yourself. We record it if you ask an AI.</p>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm" tabIndex={0} role="region" aria-label="What you asked the AI">
        {way === 'own key' && <div className="mb-4"><KeyBox /></div>}
        {way && !asks.length && !busy && <p className="text-muted-foreground">Say what to change, such as “Make clause 5 say 30 days”. The edits go into the contract as tracked changes. To throw one out, click it there and press “Undo this change”.</p>}
        <ol className="grid gap-5">
          {asks.map((ask) => <Asked key={ask.id} ask={ask} waiting={!!busy} put={() => void put(ask.id)} />)}
        </ol>
        <div role="status" className="mt-4 font-medium empty:mt-0">
          {busy === 'putting in' ? 'Putting the edits into the contract…' : !busy ? ''
            : locked ? 'The AI is thinking. The contract is locked until its edits are in. You can still read it, and write your reply.'
            : 'The AI is still thinking. Its edits will wait here for you.'}
        </div>
        {busy === 'thinking' && locked && <Button variant="outline" className="mt-2" onClick={letGo}>Stop waiting</Button>}
        {problem && <p role="alert" className="mt-4 flex gap-1.5 font-medium"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{problem}</p>}
        <div ref={end} />
      </div>
      {way && (
        <div className="grid gap-2 border-t px-4 py-3">
          <fieldset className="text-sm">
            <legend className="font-medium">What the AI sees</legend>
            <p className="mt-1 text-muted-foreground">The contract as it stands and the email, each time. It doesn’t remember what you asked before.</p>
            {files.map(({ name }) => (
              <label key={name} className="mt-1.5 flex items-center gap-2">
                <input type="checkbox" checked={given.includes(name)} disabled={!!busy || !started} className="size-4 accent-foreground"
                  onChange={(e) => setGiven((now) => files.map((file) => file.name).filter((one) => (one === name ? e.target.checked : now.includes(one))))} />
                {name}
              </label>
            ))}
          </fieldset>
          <Label htmlFor="ask" className="mt-1">What should the AI change?</Label>
          <Textarea id="ask" value={instruction} maxLength={longestAsk} readOnly={!!busy || !started} className="max-h-40 min-h-20" onChange={(e) => setInstruction(e.target.value)} />
          <div className="flex items-center justify-between gap-2">
            <Button disabled={!ready || !!busy || !started || !instruction.trim()} onClick={() => void send(way)}>Ask the AI</Button>
            {way === 'house AI' && <p className="text-sm text-muted-foreground">{left} of {houseAsks} left</p>}
          </div>
          {prepared && way === 'house AI' && <p className="text-sm text-muted-foreground">Our AI is switched off here, so its answers are prepared ones.</p>}
        </div>
      )}
    </div>
  );
}

function Asked({ ask: { instruction, files, waiting: thinking, problem, edits, putIn }, waiting, put }: { ask: Ask; waiting: boolean; put: () => void }) {
  return (
    <li>
      <p className="rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap wrap-break-word">{instruction}</p>
      {files.length > 0 && <p className="mt-1 text-muted-foreground">With: {files.join(', ')}</p>}
      {problem ? <p className="mt-2 font-medium">{problem}</p> : !edits.length && !thinking && <p className="mt-2">The AI suggested no changes. It can only edit the contract, so ask for a change to the wording.</p>}
      <ul className="mt-2 grid gap-2">
        {edits.map(({ target_text, new_text, refused }, i) => (
          <li key={i} className="border-l-2 pl-3 wrap-break-word">
            <del>{target_text}</del> <ins className="font-medium">{new_text}</ins>
            {refused && <p className="mt-1 font-medium">This one didn’t go in, because the AI’s words aren’t in the contract or appear more than once.</p>}
          </li>
        ))}
      </ul>
      {edits.length > 0 && !putIn && !waiting && (
        <div className="mt-2 grid justify-items-start gap-2">
          <p className="font-medium">These edits aren’t in the contract yet. The AI wrote them for the contract as it was when you asked, so check that they still fit.</p>
          <Button variant="outline" onClick={put}>Put them in</Button>
        </div>
      )}
    </li>
  );
}
