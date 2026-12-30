'use client';

// Saving, and the deadline, while a part of the test is open. Both parts use this.
// The database has the last word on the time: each answer from it sets this clock
// right, and it refuses what comes too late (db/006-sitting-a-test.sql).
import type { Ask } from '@/lib/ai-chat';
import { useCallback, useEffect, useRef, useState } from 'react';

const wait = 5_000; // From a change to its save.
const again = 2_000; // From a save that failed to the next try.
const patience = { before: 20_000, after: 4_000 }; // For one answer, before the deadline and after it.

// What to send. `putBack` is called if it doesn't arrive, so that the next save has it too.
export type Work = { form: FormData; putBack?: () => void };
type Result = 'saved' | 'old' | 'elsewhere' | 'late';
type Answer = { result: Result; msLeft: number; handedIn: boolean; ask?: Ask; lost?: string[] };
type Props = {
  id: string;
  part: 'main' | 'twist';
  saves: number; // How many there had been when this page opened.
  msLeft: number;
  gather: (wordsOnly: boolean) => Promise<Work>; // Called for each save, one at a time.
};
export type TestClock = ReturnType<typeof useTestClock>;

export function useTestClock({ id, part, saves, msLeft, gather }: Props) {
  // "ending" while the last save is on its way, and "elsewhere" once another window has saved since.
  const [stage, setStage] = useState<'open' | 'ending' | 'elsewhere'>('open');
  // "failing" if the site can't be reached, and "refused" if it won't take the contract as it is.
  const [saving, setSaving] = useState<'saved' | 'waiting' | 'failing' | 'refused'>('saved');
  const [missed, setMissed] = useState(false); // A hand-in had no answer, so it may or may not have arrived.
  const state = useRef({
    ends: Infinity, due: Infinity, turn: 0, page: '', over: false,
    refused: false, // The contract, until it changes again. The words go by themselves meanwhile.
    sending: null as Promise<Answer | null> | null, stop: new AbortController(),
  });
  const work = useRef(gather);
  useEffect(() => { work.current = gather; });

  const timeLeft = useCallback(() => Math.max(0, state.current.ends - Date.now()), []);
  const setClock = useCallback((ms: number) => { state.current.ends = Date.now() + ms; }, []);
  // The contract has opened. If a save has landed since the page was drawn, the page is out of date.
  const opened = useCallback((ms: number, now: number) => {
    setClock(ms);
    if (now === saves || state.current.turn || state.current.due < Infinity) return;
    state.current.over = true;
    location.reload();
  }, [saves, setClock]);

  // One save. Gives back null if it didn't arrive.
  const send = useCallback((last: '' | 'pressed' | 'at zero') => {
    const now = state.current;
    now.due = Infinity;
    const run = async (): Promise<Answer | null> => {
      let putBack: Work['putBack'];
      const asked = Date.now();
      now.stop = new AbortController();
      try {
        const sent = await work.current(now.refused);
        putBack = sent.putBack;
        now.page ||= crypto.randomUUID();
        now.turn++;
        for (const [name, value] of Object.entries({ part, page: now.page, base: saves, turn: now.turn, last })) sent.form.set(name, String(value));
        const response = await fetch(`/candidate/${id}/save`, { method: 'POST', body: sent.form, redirect: 'error', 
          signal: AbortSignal.any([now.stop.signal, AbortSignal.timeout(timeLeft() ? patience.before : patience.after)]) });
        if (response.status === 400 || response.status === 413) now.refused = true; // Vercel says 413 itself.
        if (!response.ok) throw new Error(`Saving failed (${response.status})`);
        const answer: Answer = await response.json();
        const { result, msLeft, handedIn } = answer;
        if (result === 'elsewhere') {
          now.over = true;
          setStage('elsewhere');
        } else if (result === 'late' || handedIn) { // This part is over, so the page is out of date.
          now.over = true;
          location.reload();
        } else setClock(msLeft - (Date.now() - asked)); // Never later than the database's.
        setMissed(false);
        setSaving(now.refused ? 'refused' : now.due === Infinity ? 'saved' : 'waiting');
        return answer;
      } catch (e) {
        console.error(e);
        putBack?.();
        now.due = Date.now() + again;
        if (last) setMissed(true);
        setSaving(now.refused ? 'refused' : 'failing');
        return null;
      } finally {
        now.sending = null;
      }
    };
    return (now.sending = run());
  }, [id, part, saves, setClock, timeLeft]);

  // One save now, after any that is on its way, such as before an AI is asked. Null if it didn't arrive.
  const save = useCallback(async () => {
    const now = state.current;
    while (now.sending) await now.sending;
    if (now.over) return null;
    now.refused = false;
    return send('');
  }, [send]);

  // Something was typed. It is saved a few seconds later, with whatever else is typed by then.
  const changed = useCallback((what: 'words' | 'contract') => {
    if (what === 'contract') state.current.refused = false;
    if (state.current.due === Infinity) state.current.due = Date.now() + wait;
    setSaving((was) => (was === 'saved' || (was === 'refused' && what === 'contract') ? 'waiting' : was));
  }, []);

  // Hands in: locks the page and sends the last save. The page then opens again at the next
  // part. If that didn't arrive and there is time left, this part is open again. At zero the
  // database says whether the time is really up, because this computer's clock can be wrong.
  const finish = useCallback(async () => {
    const now = state.current;
    if (now.over) return;
    now.over = true;
    setStage('ending');
    if (timeLeft()) {
      await now.sending;
      now.refused = false; // Leaves no change behind without saying so.
    } else now.stop.abort(); // One that hangs mustn't use up the last seconds. A newer one replaces it.
    await now.sending;
    for (;;) {
      const answer = await send(timeLeft() ? 'pressed' : 'at zero');
      if (answer?.handedIn || answer?.result === 'late' || answer?.result === 'elsewhere') return;
      if (timeLeft()) break;
      if (!answer) await new Promise((resolve) => setTimeout(resolve, again / 2));
    }
    now.over = false;
    setStage('open');
  }, [send, timeLeft]);

  useEffect(() => {
    const now = state.current;
    setClock(msLeft);
    let late = false;
    const tick = () => {
      if (now.over && !late && !timeLeft()) now.stop.abort(); // The same for a hand-in that hangs.
      late = !timeLeft();
      if (now.over) return;
      if (!timeLeft()) void finish();
      else if (now.due <= Date.now() && !now.sending) void send('');
    };
    const saveNow = () => {
      if (now.due < Infinity) now.due = 0;
      tick();
    };
    const leaving = (e: BeforeUnloadEvent) => { if (!now.over && (now.due < Infinity || now.sending || now.refused)) e.preventDefault(); };
    const timer = setInterval(tick, 250);
    document.addEventListener('visibilitychange', saveNow);
    addEventListener('online', saveNow);
    addEventListener('beforeunload', leaving);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', saveNow);
      removeEventListener('online', saveNow);
      removeEventListener('beforeunload', leaving);
    };
  }, [msLeft, finish, send, setClock, timeLeft]);

  return { stage, saving, missed, changed, finish, opened, save, timeLeft };
}
