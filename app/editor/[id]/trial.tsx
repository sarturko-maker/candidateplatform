'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import type { ContractEditorApi } from '@/components/contract-editor';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// The editor needs a browser, so the server doesn't try to draw it.
const ContractEditor = dynamic(
  () => import('@/components/contract-editor').then((m) => m.ContractEditor),
  { ssr: false },
);

export function Trial({ id, author }: { id: string; author: string }) {
  const address = `/editor/${id}/contract`;
  const [file, setFile] = useState<ArrayBuffer>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Opening the contract…');
  const [problem, setProblem] = useState('');
  const editor = useRef<ContractEditorApi>(null);

  async function lastSave() {
    const response = await fetch(address, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Opening failed (${response.status})`);
    return response.arrayBuffer();
  }

  async function save() {
    const body = await editor.current!.save();
    if (!body) throw new Error('The editor gave no file');
    const response = await fetch(address, { method: 'PUT', body });
    if (!response.ok) throw new Error(`Saving failed (${response.status})`);
  }

  // Blocks typing while it works, so that nothing typed is lost.
  async function run(work: () => Promise<string>, ifItFails: string) {
    setBusy(true);
    setProblem('');
    try {
      setMessage(await work());
    } catch (e) {
      console.error(e);
      setMessage('');
      setProblem(ifItFails);
      // The editor lost its place. Start it again from the last save.
      if ((e as { code?: string }).code === 'editor-not-ready') {
        setReady(false);
        setProblem('The editor had to start again from your last save. Anything newer is gone.');
        setFile(await lastSave().catch(() => undefined));
      }
    } finally {
      setBusy(false);
    }
  }

  const putInEdit = () => run(async () => {
    await save();
    const response = await fetch(`/editor/${id}/ai-edit`, { method: 'POST' });
    if (!response.ok) throw new Error(`The AI edit failed (${response.status})`);
    if (!(await response.json()).applied) {
      return 'The AI edit was not made, because the words it looks for are no longer there.';
    }
    await editor.current!.loadDocumentBuffer(await lastSave());
    return 'The AI edit is in clause 5, and saved.';
  }, 'The AI edit didn’t go in. Reload the page to see the last save.');

  useEffect(() => {
    let left = false;
    lastSave().then((opened) => { if (!left) setFile(opened); }, () => {
      if (!left) setProblem('The contract didn’t open. Reload the page to try again.');
    });
    return () => { left = true; };
  }, [address]);

  const off = !ready || busy;
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b px-6 py-3">
        <h1 className="mr-auto text-lg font-semibold">Try the editor</h1>
        <p role="status" className="text-sm">{!problem && message}</p>
        {problem && (
          <p role="alert" className="flex items-center gap-2 text-sm font-medium">
            <CircleAlert aria-hidden className="size-4" />{problem}
          </p>
        )}
        <a className={cn(buttonVariants({ variant: 'outline' }))} href={`/editor/${id}/download`}>Download last save</a>
        <Button variant="outline" disabled={off} onClick={putInEdit}>Put in the AI edit</Button>
        <Button disabled={off} onClick={() => run(async () => { await save(); return 'Saved.'; },
          'That didn’t save. Your changes are still on this page, so try again.')}>Save</Button>
      </header>
      <div className="min-h-0 flex-1" inert={busy}>
        {file && (
          <ContractEditor
            file={file}
            author={author}
            onReady={(api) => {
              editor.current = api;
              if (ready) return; // The AI's version has loaded, which has its own message.
              setReady(true);
              setMessage('Ready. Type in the contract to change it.');
            }}
            onFailure={() => setProblem('The editor stopped working. Reload the page to see the last save.')}
          />
        )}
      </div>
    </main>
  );
}
