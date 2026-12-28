'use client';

import { useEffect, useState } from 'react';
import { LazyContractEditor, openContract } from '@/components/lazy-contract-editor';

export function ContractPreview({ address, author }: { address: string; author: string }) {
  const [file, setFile] = useState<ArrayBuffer>();
  const [message, setMessage] = useState('Opening the contract…');

  useEffect(() => {
    let left = false;
    openContract(address).then((opened) => { if (!left) setFile(opened.file); })
      .catch((e) => { console.error(e); if (!left) setMessage('The contract didn’t open. Reload the page to try again.'); });
    return () => { left = true; };
  }, [address]);

  return (
    <div className="flex h-full flex-col">
      <p role="status" className="border-b px-6 py-2 text-sm">{message}</p>
      <div className="min-h-0 flex-1">
        {file && (
          <LazyContractEditor
            file={file}
            author={author}
            onReady={(api) => {
              const pages = api.getTotalPages();
              setMessage(pages === 1 ? 'The contract fits on one page.' : `The contract runs to ${pages} pages. It should fit on one.`);
            }}
            onFailure={() => setMessage('The editor stopped working. Reload the page.')}
          />
        )}
      </div>
    </div>
  );
}
