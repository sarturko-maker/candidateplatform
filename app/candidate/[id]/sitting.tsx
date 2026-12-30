'use client';

// The main part of a test: the email, the files, the contract and the reply.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStarted } from '@/components/action-form';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { emailName, Workspace, type Paper } from '@/components/workspace';
import { longest, showMinutes } from '@/lib/forms';
import { cn } from '@/lib/utils';
import { countWords, replyWords } from '@/lib/words';
import type { Ask } from '@/lib/ai-chat';
import type { Route } from '@/lib/attempt';
import { Chat, type ChatStart } from './chat';
import { ContractPanel, type Editor } from './contract-panel';
import { forgetKey } from './own-key';
import { TestFrame, WordCount } from './test-frame';
import { useOpened } from './use-opened';
import { useTestClock } from './use-test-clock';

type Props = {
  id: string; title: string; author: string; saves: number; msLeft: number;
  papers: Paper[]; actsFor: string; reply: string; twistMinutes: number;
  route: Route | null; chat: ChatStart;
};

const tookIn = ({ edits }: Ask) => edits.flatMap(({ stamp, took }) => (stamp && took ? [[stamp, took] as const] : []));

export function Sitting({ id, title, author, saves, msLeft, papers, actsFor, reply, twistMinutes, route, chat }: Props) {
  const [words, setWords] = useState(reply);
  const editing = useRef<Editor>(null);
  const bringing = useRef<number>(null); // The AI's answer whose edits go in with the next save.
  // Answers whose edits may be in the last save but aren't on this page, because its answer was lost.
  const without = useRef(new Set<number>());
  // What each of the AI's edits took out that had been added before it, by the edit's time.
  const took = useRef(new Map(chat.asks.flatMap(tookIn)));
  const undone = useRef(''); // The one that was just thrown out, by its time.
  const [held, setHeld] = useState(false); // Nothing can be typed in the contract while they do.
  const [thinking, setThinking] = useState(false); // The contract can only be read while an AI works on it.
  const contractChanged = useRef(false);
  const swapping = useRef(false); // While the editor opens the last save, it has no contract to give.
  const onOpen = useOpened(id);
  const started = useStarted();

  const clock = useTestClock({ id, part: 'main', saves, msLeft, gather: async (wordsOnly) => {
    const form = new FormData();
    form.set('words', words);
    const ask = bringing.current;
    if ((!contractChanged.current && !ask) || !editing.current || swapping.current || wordsOnly) return { form };
    contractChanged.current = false; // Anything typed from here on goes in the next save.
    const contract = await editing.current.read();
    if (!contract) return { form };
    form.set('contract', new Blob([contract.file]));
    form.set('revisions', JSON.stringify(contract.revisions));
    form.set('comments', JSON.stringify(contract.comments));
    if (ask) form.set('ask', String(ask));
    form.set('undone', undone.current);
    form.set('without', JSON.stringify([...without.current].filter((one) => one !== ask)));
    return { form, putBack: () => { contractChanged.current = true; } };
  } });
  const { changed, opened, save, stage } = clock;
  useEffect(() => { if (stage === 'ending') forgetKey(); }, [stage]);

  const typed = useCallback(() => { contractChanged.current = true; changed('contract'); }, [changed]);
  const editor = useCallback((now: Editor | null) => {
    editing.current = now;
    if (!now) contractChanged.current = false;
  }, []);
  // Opens what our server has just saved. Nothing can be typed in the contract meanwhile.
  const swap = useCallback(async () => {
    swapping.current = true;
    const opened = await editing.current?.reload();
    swapping.current = false;
    if (opened) typed(); // One more save, for the list of changes as the editor sees them.
  }, [typed]);
  // An edit by the AI has been thrown out. If it had taken out earlier additions, our server puts
  // them back, because the editor no longer has them. Gives back any that it couldn't.
  const onUndone = useCallback((stamp: string) => {
    const words = took.current.get(stamp);
    if (!words) return null;
    return (async () => {
      setHeld(true);
      try {
        [undone.current, contractChanged.current] = [stamp, true];
        const answer = await save();
        undone.current = '';
        if (answer?.result !== 'saved' || !answer.lost) return words;
        await swap();
        return answer.lost;
      } finally {
        undone.current = '';
        setHeld(false);
      }
    })();
  }, [save, swap]);
  // Kept as it is while other things on the page change, because the editor is slow to draw again.
  const contract = useMemo(() => <ContractPanel id={id} author={author} locked={thinking && 'Locked while the AI is thinking'} onOpened={opened} onChange={typed} onUndone={onUndone} onEditor={editor} />,
    [id, author, thinking, opened, typed, onUndone, editor]);

  // Saves the contract as it stands with the AI's edits in it, and opens the result. Anything
  // typed so far is in that save, and nothing more can be typed until it is open.
  const putIn = async (ask: number): Promise<Ask | null> => {
    if (!editing.current) return null;
    setHeld(true);
    try {
      bringing.current = ask;
      const answer = await save();
      bringing.current = null;
      if (answer?.result !== 'saved' || !answer.ask) {
        without.current.add(ask);
        return null;
      }
      without.current.delete(ask);
      for (const [stamp, words] of tookIn(answer.ask)) took.current.set(stamp, words);
      await swap();
      return answer.ask;
    } finally {
      bringing.current = null;
      setHeld(false);
    }
  };
  const asWords = async (): Promise<string[] | null> => {
    try {
      const response = await fetch(`/candidate/${id}/contract?as=words`, { cache: 'no-store', redirect: 'error' });
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  };

  const count = countWords(words);
  const about = [
    !count && 'You haven’t written a reply yet.', count > replyWords && `Your reply is ${count} words, and the limit is ${replyWords}.`,
    `You can’t change the contract or the reply afterwards. You then hear something new, and have ${showMinutes(twistMinutes)} to say what it changes.`,
  ].filter(Boolean).join(' ');
  return (
    <TestFrame title={title} clock={clock} msLeft={msLeft} warnings={[5, 1]} button="Hand in" ask="Hand in the contract and your reply?" about={about}>
      <Workspace papers={papers} onOpen={onOpen} start={emailName} contract={<div inert={held} className={cn('h-full', held && 'opacity-60')}>{contract}</div>} top={<p className="mb-5 text-sm">You act for: {actsFor}</p>}
        chat={{ open: route !== 'by hand', box: (
          <Chat id={id} {...chat} way={route === 'by hand' ? null : route} email={papers[0].text} files={papers.slice(1)}
            save={async () => (await save())?.result === 'saved'} read={asWords} putIn={putIn} lock={setThinking} />
        ) }}
        writing={{ name: 'Your reply', box: (
          <div className="mt-6 grid gap-2">
            <Label htmlFor="reply">Your reply to the sales manager</Label>
            <Textarea id="reply" value={words} maxLength={longest} readOnly={!started} aria-describedby="reply-count" className="min-h-56"
              onChange={(e) => { setWords(e.target.value); changed('words'); }} />
            <WordCount id="reply-count" words={words} most={replyWords} />
          </div>
        ) }} />
    </TestFrame>
  );
}
