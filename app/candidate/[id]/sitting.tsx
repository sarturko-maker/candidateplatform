'use client';

// The main part of a test: the email, the files, the contract and the reply.
import { useCallback, useMemo, useRef, useState } from 'react';
import { useStarted } from '@/components/action-form';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { emailName, Workspace, type Paper } from '@/components/workspace';
import { longest, showMinutes } from '@/lib/forms';
import { countWords, replyWords } from '@/lib/words';
import { ContractPanel, type ReadContract } from './contract-panel';
import { TestFrame, WordCount } from './test-frame';
import { useTestClock } from './use-test-clock';

type Props = {
  id: string; title: string; author: string; saves: number; msLeft: number;
  papers: Paper[]; actsFor: string; reply: string; twistMinutes: number;
};

export function Sitting({ id, title, author, saves, msLeft, papers, actsFor, reply, twistMinutes }: Props) {
  const [words, setWords] = useState(reply);
  const read = useRef<ReadContract>(null);
  const contractChanged = useRef(false);
  const started = useStarted();

  const clock = useTestClock({ id, part: 'main', saves, msLeft, gather: async (wordsOnly) => {
    const form = new FormData();
    form.set('words', words);
    if (!contractChanged.current || !read.current || wordsOnly) return { form };
    contractChanged.current = false; // Anything typed from here on goes in the next save.
    const contract = await read.current();
    if (!contract) return { form };
    form.set('contract', new Blob([contract.file]));
    form.set('revisions', JSON.stringify(contract.revisions));
    form.set('comments', JSON.stringify(contract.comments));
    return { form, putBack: () => { contractChanged.current = true; } };
  } });
  const { changed, opened } = clock;

  const typed = useCallback(() => { contractChanged.current = true; changed('contract'); }, [changed]);
  const editor = useCallback((now: ReadContract | null) => {
    read.current = now;
    if (!now) contractChanged.current = false;
  }, []);
  // Kept as it is while other things on the page change, because the editor is slow to draw again.
  const contract = useMemo(() => <ContractPanel id={id} author={author} onOpened={opened} onChange={typed} onEditor={editor} />, [id, author, opened, typed, editor]);

  const count = countWords(words);
  const about = [
    !count && 'You haven’t written a reply yet.', count > replyWords && `Your reply is ${count} words, and the limit is ${replyWords}.`,
    `You can’t change the contract or the reply afterwards. You then hear something new, and have ${showMinutes(twistMinutes)} to say what it changes.`,
  ].filter(Boolean).join(' ');
  return (
    <TestFrame title={title} clock={clock} msLeft={msLeft} warnings={[5, 1]} button="Hand in" ask="Hand in the contract and your reply?" about={about}>
      <Workspace papers={papers} start={emailName} contract={contract} top={<p className="mb-5 text-sm">You act for: {actsFor}</p>}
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
