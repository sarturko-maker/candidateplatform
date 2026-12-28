'use client';

// The contract on the page. Every screen that shows one uses this, so that the
// editor's settings live in one place.
import { DocxEditor, type DocxEditorRef } from '@betteroffice/docx-react';
import '@betteroffice/docx-react/styles.css';
import './contract-editor.css';
import { useLayoutEffect, useRef, useState } from 'react';

export type ContractEditorApi = Pick<DocxEditorRef, 'save' | 'loadDocumentBuffer' | 'readReview' | 'getTotalPages'>;

type Props = {
  file: ArrayBuffer;
  author: string; // The candidate's number, never their name.
  onReady: (api: ContractEditorApi) => void; // Also called each time another file is loaded.
  onFailure: (e: Error) => void;
  onChange?: () => void; // Each time the candidate changes something.
  locked?: boolean; // Shows the contract and its changes, and nothing can be typed.
};

// The largest size at which the page and its cards both fit.
const sizeFor = (width: number) => (width >= 1250 ? 1 : width >= 1020 ? 0.8 : 0.75);

export function ContractEditor({ file, author, onReady, onFailure, onChange, locked }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>();
  const editor = useRef<DocxEditorRef>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const width = box.current?.clientWidth;
      if (!width) return;
      setZoom((now) => now ?? sizeFor(width));
      editor.current?.setZoom(sizeFor(width));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={box} className="contract-editor h-full" data-locked={locked || undefined}>
      {zoom && (
        <DocxEditor
          documentBuffer={file}
          mode={locked ? 'viewing' : 'suggesting'}
          author={author}
          initialZoom={zoom}
          colorMode="light"
          showToolbar={false}
          showZoomControl={false}
          showOutlineButton={false}
          showFileOpen={false}
          downloadOnSave={false}
          onSaveRequest={() => false} // Ctrl+S. The page has its own Save button.
          onDocumentChange={onChange}
          onCommentAdd={onChange}
          onCommentReply={onChange}
          onCommentResolve={onChange}
          onCommentDelete={onChange}
          onReady={(api) => { editor.current = api; onReady(api); }}
          onError={(e, info) => {
            console.error(e);
            if (!info?.recoverable) onFailure(e);
          }}
        />
      )}
    </div>
  );
}
