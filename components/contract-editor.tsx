'use client';

// The contract on the page. Every screen that shows one uses this, so that the
// editor's settings live in one place.
import { DocxEditor, type DocxEditorRef } from '@betteroffice/docx-react';
import '@betteroffice/docx-react/styles.css';
import './contract-editor.css';
import { Lock, Minus, Plus, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { LineMoves } from '@/components/workspace';

export type ContractEditorApi = Pick<DocxEditorRef, 'save' | 'loadDocumentBuffer' | 'readReview' | 'getTotalPages'>;

type Props = {
  file: ArrayBuffer;
  author: string; // The candidate's number, never their name.
  onReady: (api: ContractEditorApi) => void; // Also called each time another file is loaded.
  onFailure: (e: Error) => void;
  onChange?: () => void; // Each time the candidate changes something.
  locked?: boolean | string; // Shows the contract and its changes, and nothing can be typed. Words say why, above it.
  // An AI's edit has been undone. Null if that was all, or else any words that couldn't go back where it had been.
  onUndone?: (stamp: string) => Promise<string[]> | null;
};

const sizes = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
// To start with, the page is as large as its room allows, up to 125%. It is 794 pixels wide at 100%,
// and the space around it and the scroll bar take 71 at any size.
const roomFor = (width: number) => (width - 72) / 794;
const sizeFor = (width: number) => Math.min(1.25, Math.max(0.5, Math.floor(roomFor(width) * 20) / 20));

export function ContractEditor({ file, author, onReady, onFailure, onChange, locked, onUndone }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState<number>(); // The size that fits the window now.
  const [picked, setPicked] = useState(1.5); // The size someone chose last, or the first one they get.
  const [large, setLarge] = useState(false); // Whether it shows at that size, or fits the window.
  const size = large ? picked : fitted;
  const [editor, setEditor] = useState<DocxEditorRef | null>(null);
  const [loads, setLoads] = useState(0);
  const [lost, setLost] = useState<string[]>([]);
  useLayoutEffect(() => {
    const fit = () => {
      const width = box.current?.clientWidth;
      if (width) setFitted(sizeFor(width));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => { if (size) editor?.setZoom(size); }, [editor, size]);
  // A size that someone chose stays when the window changes. When they move the line beside
  // the contract, it stays only if the whole page still fits, or else the page shrinks to fit.
  const moves = useContext(LineMoves);
  const [seen, setSeen] = useState(moves);
  useLayoutEffect(() => {
    if (moves === seen) return;
    setSeen(moves);
    if (picked > roomFor(box.current!.clientWidth)) setLarge(false);
  }, [moves, seen, picked]);

  const smaller = sizes.findLast((s) => s < (size ?? 0));
  const larger = sizes.find((s) => s > (size ?? 9));
  const pick = (to?: number) => { if (to) { setPicked(to); setLarge(true); } };
  const Zoom = large ? ZoomOut : ZoomIn;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center justify-end gap-1 border-b bg-background px-3">
        {lost.length > 0 && <p role="alert" className="mr-auto truncate px-2 text-sm font-medium" title={lost.join(', ')}>We couldn’t put back “{lost.join('”, “')}”, so type it again.</p>}
        {typeof locked === 'string' && <p className="mr-2 flex items-center gap-1.5 px-2 text-sm font-medium"><Lock aria-hidden className="size-4" />{locked}</p>}
        {!locked && <UndoChange key={loads} editor={editor} onUndone={onUndone} onLost={setLost} /> /* Another file brings new commands, so the button starts afresh. */}
        <Button variant="ghost" size="icon" title="Smaller" disabled={!smaller} onClick={() => pick(smaller)}><Minus aria-hidden /><span className="sr-only">Smaller</span></Button>
        <Button variant="ghost" className="w-20 tabular-nums" aria-pressed={large} title={large ? 'Fit the contract to the window' : 'Zoom in'}
          onClick={() => { if (!large && picked === fitted) setPicked(1.5); setLarge(!large); }}>
          <Zoom aria-hidden /><span className="sr-only">Zoom </span><span aria-live="polite">{size ? `${Math.round(size * 100)}%` : ''}</span>
        </Button>
        <Button variant="ghost" size="icon" title="Larger" disabled={!larger} onClick={() => pick(larger)}><Plus aria-hidden /><span className="sr-only">Larger</span></Button>
      </div>
      <div ref={box} className="contract-editor min-h-0 flex-1">
        {size && (
          <DocxEditor
            documentBuffer={file}
            mode={locked ? 'viewing' : 'suggesting'}
            author={author}
            initialZoom={size}
            colorMode="light"
            showToolbar={false}
            showZoomControl={false}
            showOutlineButton={false}
            showFileOpen={false}
            commentsSidebarOpen={false} // Changes show in the contract alone, with no cards beside it.
            downloadOnSave={false}
            onSaveRequest={() => false} // Ctrl+S. The page has its own Save button.
            onDocumentChange={() => { setLost((was) => (was.length ? [] : was)); onChange?.(); }}
            onReady={(api) => { setEditor(api); setLoads((n) => n + 1); onReady(api); }}
            onError={(e, info) => {
              console.error(e);
              if (!info?.recoverable) onFailure(e);
            }}
          />
        )}
      </div>
    </div>
  );
}

// Puts back the original words where the cursor is. Ctrl+Z only takes back the latest change.
// One edit by an AI can be several changes in the text, because only the words that differ are
// marked. They share a time in whole seconds, and all go together. Typing has milliseconds.
async function undoChange(editor: DocxEditorRef): Promise<string | null> { // The edit's time, if it was an AI's.
  const read = async () => (await editor.readRevisions()).revisions;
  const before = await read();
  await editor.commands.execute('reviewReject', null);
  let after = await read();
  const stamp = before.find((r) => !after.some(({ id }) => id === r.id))?.date;
  if (!stamp || !/:\d\dZ$/.test(stamp)) return null;
  for (let rest = after.find((r) => r.date === stamp), tries = 50; rest && tries; tries--) {
    await editor.commands.execute('reviewReject', { revisionId: rest.id });
    after = await read();
    rest = after.find((r) => r.date === stamp);
  }
  return stamp;
}
function UndoChange({ editor, onUndone, onLost }: Pick<Props, 'onUndone'> & { editor: DocxEditorRef | null; onLost: (words: string[]) => void }) {
  const watch = useCallback((changed: () => void) => editor?.commands.subscribe(changed) ?? (() => {}), [editor]);
  const inChange = useSyncExternalStore(watch, () => editor?.commands.getState('reviewReject').enabled ?? false, () => false);
  const undo = async () => {
    if (!editor) return;
    const stamp = await undoChange(editor);
    const more = stamp && onUndone?.(stamp);
    if (more) onLost(await more); // The contract has been opened again, at the same place.
    else editor.focus();
  };
  return (
    <Button variant="ghost" className="mr-2" disabled={!inChange} title="Click a change in the contract first"
      onMouseDown={(e) => e.preventDefault()} // Or the cursor would leave the contract.
      onClick={() => void undo()}>
      <Undo2 aria-hidden />Undo this change
    </Button>
  );
}
