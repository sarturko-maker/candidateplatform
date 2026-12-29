'use client';

// The contract on the page. Every screen that shows one uses this, so that the
// editor's settings live in one place.
import { DocxEditor, type DocxEditorRef } from '@betteroffice/docx-react';
import '@betteroffice/docx-react/styles.css';
import './contract-editor.css';
import { Minus, Plus, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';

export type ContractEditorApi = Pick<DocxEditorRef, 'save' | 'loadDocumentBuffer' | 'readReview' | 'getTotalPages'>;

type Props = {
  file: ArrayBuffer;
  author: string; // The candidate's number, never their name.
  onReady: (api: ContractEditorApi) => void; // Also called each time another file is loaded.
  onFailure: (e: Error) => void;
  onChange?: () => void; // Each time the candidate changes something.
  locked?: boolean; // Shows the contract and its changes, and nothing can be typed.
};

const sizes = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
// To start with, the page is as large as its room allows, up to 125%. It is 794 pixels wide at 100%.
const sizeFor = (width: number) => Math.min(1.25, Math.max(0.5, Math.floor(((width - 50) / 794) * 20) / 20));

export function ContractEditor({ file, author, onReady, onFailure, onChange, locked }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState<number>(); // The size that fits the window now.
  const [picked, setPicked] = useState(1.5); // The size someone chose last, or the first one they get.
  const [large, setLarge] = useState(false); // Whether it shows at that size, or fits the window.
  const size = large ? picked : fitted;
  const [editor, setEditor] = useState<DocxEditorRef | null>(null);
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

  const smaller = sizes.findLast((s) => s < (size ?? 0));
  const larger = sizes.find((s) => s > (size ?? 9));
  const pick = (to?: number) => { if (to) { setPicked(to); setLarge(true); } };
  const Zoom = large ? ZoomOut : ZoomIn;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center justify-end gap-1 border-b bg-background px-3">
        {!locked && <UndoChange editor={editor} />}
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
            onDocumentChange={onChange}
            onReady={(api) => { setEditor(api); onReady(api); }}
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
function UndoChange({ editor }: { editor: DocxEditorRef | null }) {
  const watch = useCallback((changed: () => void) => editor?.commands.subscribe(changed) ?? (() => {}), [editor]);
  const inChange = useSyncExternalStore(watch, () => editor?.commands.getState('reviewReject').enabled ?? false, () => false);
  return (
    <Button variant="ghost" className="mr-2" disabled={!inChange} title="Click a change in the contract first"
      onMouseDown={(e) => e.preventDefault()} // Or the cursor would leave the contract.
      onClick={async () => { await editor?.commands.execute('reviewReject', null); editor?.focus(); }}>
      <Undo2 aria-hidden />Undo this change
    </Button>
  );
}
