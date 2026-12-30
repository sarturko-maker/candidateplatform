'use client';

// The candidate's contract in the editor, opened from its last save.
import { useCallback, useEffect, useRef, useState } from 'react';
import { LazyContractEditor, openContract } from '@/components/lazy-contract-editor';
import { Button } from '@/components/ui/button';

// What the contract holds now, for a save. Null if the editor has lost its place: what it
// shows then can't be trusted, so it starts again from the last save.
export type ReadContract = () => Promise<{ file: ArrayBuffer; revisions: unknown[]; comments: unknown[] } | null>;
// Opens the last save in the same editor, once an AI's edits are in it. False if it couldn't.
export type Editor = { read: ReadContract; reload: () => Promise<boolean> };
type Props = {
  id: string;
  author: string;
  locked?: boolean | string;
  onOpened: (msLeft: number, saves: number) => void;
  onChange?: () => void;
  onUndone?: (stamp: string) => Promise<string[]> | null; // An AI's edit, by its time.
  onEditor?: (editor: Editor | null) => void; // Null once it has stopped working.
};

export function ContractPanel({ id, author, locked, onOpened, onChange, onUndone, onEditor }: Props) {
  const [file, setFile] = useState<ArrayBuffer>();
  const [failed, setFailed] = useState(false);
  const here = useRef(true);
  const open = useCallback(async () => {
    try {
      const asked = Date.now();
      const opened = await openContract(`/candidate/${id}/contract`);
      if (!here.current) return;
      if (opened.at) onOpened(opened.at.msLeft - (Date.now() - asked), opened.at.saves);
      setFile(opened.file);
    } catch (e) {
      console.error(e);
      if (here.current) setFailed(true);
    }
  }, [id, onOpened]);
  useEffect(() => {
    here.current = true;
    void open();
    return () => { here.current = false; };
  }, [open]);

  const fail = () => { onEditor?.(null); setFailed(true); };
  if (failed) return (
    <div role="alert" className="grid justify-items-start gap-4 p-8">
      <p className="max-w-md font-medium">{file ? 'The editor stopped working. It can start again from your last save, a few seconds ago.' : 'The contract didn’t open.'} The clock is still running.</p>
      <Button size="lg" onClick={() => { setFailed(false); setFile(undefined); void open(); }}>Open the contract again</Button>
    </div>
  );
  return file
    ? <LazyContractEditor file={file} author={author} locked={locked} onChange={onChange} onUndone={onUndone} onFailure={fail}
        onReady={(api) => onEditor?.({ reload: async () => {
          try {
            const { file: next } = await openContract(`/candidate/${id}/contract`);
            const place = document.querySelector('.docx-editor__scroll-container');
            const top = place?.scrollTop ?? 0;
            await api.loadDocumentBuffer(next);
            requestAnimationFrame(() => document.querySelector('.docx-editor__scroll-container')?.scrollTo({ top }));
            return true;
          } catch (e) {
            console.error(e);
            fail(); // What it shows is older than the last save now, so it mustn't be saved.
            return false;
          }
        }, read: async () => {
          try {
            const now = await api.save();
            if (!now) throw new Error('The editor gave no file');
            const { revisions, comments } = await api.readReview();
            return { file: now, revisions, comments };
          } catch (e) {
            console.error(e);
            fail();
            return null;
          }
        } })} />
    : <p role="status" className="p-8">Opening the contract…</p>;
}
