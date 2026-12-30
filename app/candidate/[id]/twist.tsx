'use client';

// The second part: something new, and what it changes. The contract and the reply
// can be read but not changed.
import { useMemo, useState } from 'react';
import { useStarted } from '@/components/action-form';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Workspace, type Paper } from '@/components/workspace';
import { longest } from '@/lib/forms';
import { countWords, twistWords } from '@/lib/words';
import { ContractPanel } from './contract-panel';
import { TestFrame, WordCount } from './test-frame';
import { useOpened } from './use-opened';
import { useTestClock } from './use-test-clock';

type Props = { id: string; title: string; author: string; saves: number; msLeft: number; papers: Paper[]; twist: string; answer: string };

export function Twist({ id, title, author, saves, msLeft, papers, twist, answer }: Props) {
  const [words, setWords] = useState(answer);
  const onOpen = useOpened(id);
  const started = useStarted();
  const clock = useTestClock({ id, part: 'twist', saves, msLeft, gather: async () => {
    const form = new FormData();
    form.set('words', words);
    return { form };
  } });
  const { opened, changed } = clock;
  const contract = useMemo(() => <ContractPanel id={id} author={author} onOpened={opened} locked />, [id, author, opened]);
  const count = countWords(words);
  const about = `${!count ? 'You haven’t written an answer yet. ' : count > twistWords ? `Your answer is ${count} words, and the limit is ${twistWords}. ` : ''}This finishes the test, and you can’t change anything afterwards.`;
  return (
    <TestFrame title={title} clock={clock} msLeft={msLeft} warnings={[1]} button="Hand in" ask="Hand in your answer?" about={about}>
      <div className="grid max-h-[45%] shrink-0 grid-cols-2 gap-8 overflow-y-auto border-b px-5 py-4">
        <section>
          <h2 className="font-semibold">Something new</h2>
          <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-wrap wrap-break-word">{twist}</p>
          <p className="mt-3 text-sm text-muted-foreground">The contract and your reply are handed in. You can still read them below.</p>
        </section>
        <div className="grid content-start gap-2">
          <Label htmlFor="answer">What does this change?</Label>
          <Textarea id="answer" value={words} maxLength={longest} readOnly={!started} autoFocus aria-describedby="answer-count" className="max-h-60 min-h-28"
            onChange={(e) => { setWords(e.target.value); changed('words'); }} />
          <WordCount id="answer-count" words={words} most={twistWords} />
        </div>
      </div>
      <Workspace papers={papers} onOpen={onOpen} contract={contract} />
    </TestFrame>
  );
}
